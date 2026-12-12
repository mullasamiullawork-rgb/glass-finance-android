/* Finance Tracker — boot. Hooks for later phases:
   GF.hooks.preload (fns run before the ledger loads, e.g. reading the native durable copy),
   GF.hooks.boot (fns run before first render, e.g. PIN lock; return a Promise to wait),
   GF.screen(name, def) to replace a More placeholder (goals, savings, bills, recurring, insights, assistant, search),
   GF.hooks.settingsSections, GF.hooks.moreItems, GF.hooks.afterSave, GF.hooks.afterTxSave, GF.migrations[n]. */
(function () {
  const GF = window.GF;
  GF.hooks.boot = GF.hooks.boot || [];
  GF.hooks.preload = GF.hooks.preload || []; // async fns run BEFORE the ledger is loaded (e.g. read the native copy)
  GF.hooks.afterTxSave = GF.hooks.afterTxSave || [];
  const TABS = [["home", "#/home", "home", "Home"], ["tx", "#/tx", "list", "Transactions"], ["budget", "#/budget", "pie", "Budget"], ["analytics", "#/analytics", "chart", "Analytics"], ["more", "#/more", "more", "More"]];

  async function boot() {
    for (const f of GF.hooks.preload) { try { await f(); } catch (e) {} }
    GF.store.load();
    GF.hidden = !!GF.store.data.settings.hideBalances;
    GF.applyTheme();
    document.getElementById("tabbar").innerHTML = `<span class="tab-pill" aria-hidden="true"></span>` + TABS.map(([k, h, ic, l]) => `<a href="${h}" data-tab="${k}" role="tab" aria-selected="false" tabindex="-1">${GF.icon(ic)}<span>${l}</span></a>`).join("");
    // v6.3 Glass Tabs lens, adapted from the upstream liquid-glass kit (MIT): selection is
    // a glass lens on damped springs (slide omega 14/zeta .75, press 16/.6, drag 40/.999,
    // same stepSpring form upstream). Travelling swells it (+12% w, +35% h) while the old
    // label reads unselected; the tab under the lens takes the selected colour. Press-hold
    // grows glass at the press point; drag-release picks a tab; quick tap travels. Keyboard
    // picks snap in place (upstream byKey), as does reduced motion. rAF only while moving.
    GF.hooks.afterRender = GF.hooks.afterRender || [];
    (function glassTabsLens() {
      const bar = document.getElementById("tabbar");
      const pill = bar.querySelector(".tab-pill");
      bar.setAttribute("role", "tablist");
      bar.setAttribute("aria-label", "Main navigation");
      bar.dataset.glassHost = "";
      bar.querySelectorAll("a").forEach((a) => { a.draggable = false; });
      bar.addEventListener("dragstart", (e) => e.preventDefault());
      const tabReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const SPRINGS = { slide: { omega: 14, zeta: 0.75 }, press: { omega: 16, zeta: 0.6 }, drag: { omega: 40, zeta: 0.999 } };
      const TRAVEL_W = 0.12, TRAVEL_H = 0.35, HOLD_MS = 100, GRACE_MS = 80;
      const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      const stepSpring = (s, target, spr, dt) => {
        const d = s.x - target;
        if (spr.zeta > 0.9995) {
          const b = s.v + spr.omega * d, e = Math.exp(-spr.omega * dt);
          s.x = target + (d + b * dt) * e;
          s.v = (s.v - spr.omega * b * dt) * e;
        } else {
          const wd = spr.omega * Math.sqrt(1 - spr.zeta * spr.zeta);
          const b = (s.v + spr.zeta * spr.omega * d) / wd;
          const e = Math.exp(-spr.zeta * spr.omega * dt);
          const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
          const x = (d * cs + b * sn) * e;
          s.x = target + x;
          s.v = e * wd * (b * cs - d * sn) - spr.zeta * spr.omega * x;
        }
        const scale = Math.max(1, Math.abs(target));
        const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale;
        if (settled) { s.x = target; s.v = 0; }
        return !settled;
      };
      const links = () => [...bar.querySelectorAll("a[data-tab]")];
      const boxOf = (el) => (el ? { cx: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth, h: el.offsetHeight, el } : null);
      const nearestTab = (x) => {
        let best = null, bd = Infinity;
        for (const el of links()) { const b = boxOf(el); if (b && Math.abs(b.cx - x) < bd) { bd = Math.abs(b.cx - x); best = b; } }
        return best;
      };
      const mx = { x: 0, v: 0 }, mw = { x: 0, v: 0 }, press = { x: 0, v: 0 }, bud = { x: 1, v: 0 };
      let target = null, active = false, raf = 0, lastTs = 0, byKey = false;
      let pressed = false, apart = false, leaving = false, finger = -1, moved = false;
      let downX = 0, dragX = null, holdTimer = 0, graceTimer = 0;
      const renderLens = () => {
        if (!target) return;
        const p = clampN(press.x, -0.12, 1.15);
        const s = clampN(bud.x, 0, 1.15);
        const baseW = Math.max(mw.x, 0.01);
        const rw = baseW * (1 + TRAVEL_W * p) * s;
        pill.style.width = baseW.toFixed(2) + "px";
        pill.style.transform = `translateX(${(mx.x - rw / 2).toFixed(2)}px) scale(${(rw / baseW).toFixed(4)},${((1 + TRAVEL_H * p) * s).toFixed(4)})`;
        pill.style.opacity = s < 0.02 ? "0" : "";
      };
      const paintUnderLens = () => {
        const near = active ? nearestTab(mx.x) : null;
        links().forEach((el) => el.classList.toggle("tab-under-lens", !!near && el === near.el));
      };
      const placeAt = (b) => { mx.x = b.cx; mx.v = 0; mw.x = b.w; mw.v = 0; press.x = 0; press.v = 0; bud.x = 1; bud.v = 0; renderLens(); };
      const stopLens = () => {
        active = false; apart = false; leaving = false; dragX = null;
        if (raf) cancelAnimationFrame(raf); raf = 0;
        delete bar.dataset.glassMoving; delete bar.dataset.glassTraveling;
        links().forEach((el) => el.classList.remove("tab-under-lens"));
        if (target) placeAt(target);
      };
      const frame = (ts) => {
        raf = 0;
        if (!target) return;
        const dt = clampN(lastTs ? (ts - lastTs) / 1000 : 0.016, 0.001, 0.05);
        lastTs = ts;
        const dragging = dragX !== null;
        let goal = target;
        if (dragging) {
          const all = links().map(boxOf).filter(Boolean);
          const near = nearestTab(dragX);
          if (all.length && near) goal = { cx: clampN(dragX, all[0].cx, all[all.length - 1].cx), w: near.w, h: near.h, el: near.el };
        } else if (apart) goal = { cx: mx.x, w: mw.x, h: target.h, el: target.el };
        const spr = dragging ? SPRINGS.drag : SPRINGS.slide;
        const mX = stepSpring(mx, goal.cx, spr, dt);
        const mW = stepSpring(mw, goal.w, spr, dt);
        const traveling = !dragging && !apart && Math.abs(mx.x - goal.cx) > goal.w * 0.06;
        const open = pressed || traveling || apart;
        if (active) bar.dataset.glassMoving = "";
        if (open && !leaving) bar.dataset.glassTraveling = ""; else delete bar.dataset.glassTraveling;
        const mP = stepSpring(press, open ? 1 : 0, SPRINGS.press, dt);
        const mB = stepSpring(bud, leaving ? 0 : 1, SPRINGS.press, dt);
        renderLens();
        paintUnderLens();
        if (leaving && bud.x < 0.02) { stopLens(); return; }
        if (mX || mW || mP || mB || pressed || apart) { raf = requestAnimationFrame(frame); return; }
        stopLens();
      };
      const wake = () => { if (!raf && target) { lastTs = 0; raf = requestAnimationFrame(frame); } };
      const syncTabs = (slide) => {
        const cur = bar.querySelector('a[aria-current="page"]');
        links().forEach((el) => { const on = el === cur; el.setAttribute("aria-selected", on ? "true" : "false"); el.tabIndex = on ? 0 : -1; });
        const next = boxOf(cur);
        if (!next || next.w < 2) return;
        const same = target && Math.abs(next.cx - target.cx) < 0.5 && Math.abs(next.w - target.w) < 0.5 && Math.abs(next.h - target.h) < 0.5;
        if (same && !apart) return;
        const wasApart = apart;
        if (wasApart) { apart = leaving = false; clearTimeout(graceTimer); graceTimer = 0; }
        const snap = tabReduced.matches || byKey || !slide || !target;
        byKey = false;
        target = next;
        if (snap && !active && !wasApart && !pressed) { stopLens(); return; }
        active = true; wake();
      };
      GF.hooks.afterRender.push(() => syncTabs(true));
      window.addEventListener("resize", () => syncTabs(false));
      const localX = (e) => e.clientX - bar.getBoundingClientRect().left - bar.clientLeft;
      const holdApart = () => {
        holdTimer = 0;
        if (!pressed || apart || !target || tabReduced.matches) return;
        const all = links().map(boxOf).filter(Boolean);
        const near = nearestTab(dragX !== null ? dragX : downX);
        const cur = bar.querySelector('a[aria-current="page"]');
        if (!near || !all.length || near.el === cur) { if (near) { active = true; wake(); } return; }
        mx.x = clampN(dragX !== null ? dragX : downX, all[0].cx, all[all.length - 1].cx); mx.v = 0;
        mw.x = near.w; mw.v = 0;
        press.x = 1; press.v = 0; bud.x = 0; bud.v = 0;
        apart = true; active = true;
        renderLens(); wake();
      };
      const leaveApart = () => {
        graceTimer = 0;
        if (!apart || pressed) return;
        leaving = true; wake();
      };
      bar.addEventListener("pointerdown", (e) => {
        if (tabReduced.matches || finger !== -1 || (e.button !== undefined && e.button !== 0)) return;
        const a = e.target && e.target.closest ? e.target.closest("a[data-tab]") : null;
        if (!a || !target) return;
        clearTimeout(graceTimer); graceTimer = 0;
        if (leaving) stopLens();
        pressed = true; finger = e.pointerId; moved = false; dragX = null;
        downX = localX(e);
        if (a === bar.querySelector('a[aria-current="page"]')) active = true;
        holdTimer = setTimeout(holdApart, HOLD_MS);
        wake();
      }, { passive: true });
      bar.addEventListener("pointermove", (e) => {
        if (!pressed || e.pointerId !== finger) return;
        const x = localX(e);
        if (!moved && Math.abs(x - downX) < 4) return;
        moved = true; dragX = x;
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; holdApart(); }
        wake();
      }, { passive: true });
      const endPress = (e) => {
        if (!pressed || e.pointerId !== finger) return;
        finger = -1;
        const wasMoved = moved; moved = false; pressed = false;
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; }
        if (wasMoved && dragX !== null && e.type === "pointerup") {
          const near = nearestTab(dragX);
          const cur = bar.querySelector('a[aria-current="page"]');
          if (near && near.el !== cur) { apart = false; near.el.click(); }
          else if (apart) { apart = false; active = true; }
          dragX = null;
        } else {
          dragX = null;
          if (apart) {
            if (e.type === "pointercancel") leaveApart();
            else graceTimer = setTimeout(leaveApart, GRACE_MS);
          }
        }
        wake();
      };
      bar.addEventListener("pointerup", endPress, { passive: true });
      bar.addEventListener("pointercancel", endPress, { passive: true });
      bar.addEventListener("keydown", (e) => {
        const a = e.target && e.target.closest ? e.target.closest("a[data-tab]") : null;
        if (!a) return;
        const all = links(); const i = all.indexOf(a);
        let j = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = all.length - 1;
        if (j === null) return;
        e.preventDefault();
        byKey = true;
        all[j].focus();
        all[j].click();
        setTimeout(() => { byKey = false; }, 350);
      });
    })();

    // v6 glass specular: light follows a mouse/pen over glass surfaces. Touch scrolling is
    // untouched (pointerType filter), work is rAF-throttled, and reduced-motion disables it.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, pending = null;
    document.addEventListener("pointermove", (e) => {
      if (reduced.matches || (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen")) return;
      pending = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ev = pending; pending = null;
        if (!ev) return;
        const el = ev.target && ev.target.closest ? ev.target.closest(".glass,.hero,.tabbar,.sheet,.btn,.chip,.iconbtn,.fab,.catgrid button,.seg button") : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        el.style.setProperty("--mx", (((ev.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((ev.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
      });
    }, { passive: true });
    // v6.1 GlassButton pull: a held .btn/.fab follows the pointer a little way,
    // stretches along the pull, then swings back on release (glass-layer's pull, gel-like).
    // Travel is clamped to 10px so taps and scrolling are never hijacked; pointercancel
    // (scroll takeover) releases it. Reduced-motion turns it off entirely.
    let heldBtn = null;
    const releaseBtn = () => {
      if (!heldBtn) return;
      const el = heldBtn.el; heldBtn = null;
      el.classList.remove("glass-pulling");
      void el.offsetWidth; // reflow so the release transition runs from the pulled transform
      el.style.transform = "";
    };
    document.addEventListener("pointerdown", (e) => {
      if (reduced.matches) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.catgrid button,.seg button") : null;
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
      // v6.6: chips/catgrid/seg get the press glow at the touch point only; hold-and-pull
      // below stays .btn/.fab so selector rows never hijack horizontal/vertical scrolling.
      const pullable = el.closest(".btn,.fab");
      const r = el.getBoundingClientRect();
      if (r.width && r.height) {
        el.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
      }
      if (!pullable) return; // chip/catgrid/seg: glow vars set above, :active CSS does the rest
      el.classList.add("glass-pressed");
      heldBtn = { el, id: e.pointerId, x: e.clientX, y: e.clientY };
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      if (!heldBtn || e.pointerId !== heldBtn.id || reduced.matches) return;
      const el = heldBtn.el;
      const dx = e.clientX - heldBtn.x, dy = e.clientY - heldBtn.y;
      const tx = Math.max(-10, Math.min(10, dx * 0.35));
      const ty = Math.max(-10, Math.min(10, dy * 0.35));
      const stretch = 1 + (Math.min(Math.hypot(dx, dy), 48) / 48) * 0.06;
      const thin = 1 - (stretch - 1) * 0.5;
      const sx = Math.abs(dx) >= Math.abs(dy) ? stretch : thin;
      const sy = Math.abs(dx) >= Math.abs(dy) ? thin : stretch;
      el.classList.add("glass-pulling");
      el.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${(1.08 * sx).toFixed(3)},${(1.08 * sy).toFixed(3)})`;
    }, { passive: true });
    const endBtn = (e) => {
      if (!heldBtn || e.pointerId !== heldBtn.id) return;
      heldBtn.el.classList.remove("glass-pressed");
      releaseBtn();
    };
    document.addEventListener("pointerup", endBtn, { passive: true });
    document.addEventListener("pointercancel", endBtn, { passive: true });
    // v6.6: arrow keys move focus within a selector group (chips/catgrid/seg);
    // activation stays native Space/Enter button click, so values/semantics are unchanged.
    document.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const b = e.target && e.target.closest ? e.target.closest(".chips .chip,.catgrid button,.seg button") : null;
      if (!b) return;
      const group = b.closest(".chips,.catgrid,.seg");
      if (!group) return;
      const all = [...group.querySelectorAll("button")].filter((x) => x.getAttribute("aria-disabled") !== "true" && !x.disabled);
      const i = all.indexOf(b);
      if (i < 0) return;
      let j = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = all.length - 1;
      if (j === null) return;
      e.preventDefault();
      all[j].focus();
    });
    document.getElementById("fab").innerHTML = GF.icon("plus");
    document.getElementById("fab").onclick = () => GF.openAdd();
    GF.store.subscribe(() => GF.render());
    for (const f of GF.hooks.boot) await f();
    if (!location.hash) history.replaceState(null, "", "#/home");
    GF.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
