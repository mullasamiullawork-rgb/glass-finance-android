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
    document.getElementById("tabbar").innerHTML = TABS.map(([k, h, ic, l]) => `<a href="${h}" data-tab="${k}" role="tab" aria-selected="false" tabindex="-1">${GF.icon(ic)}<span>${l}</span></a>`).join("");
    // v7.3: a single neutral spring-glass selection lens belongs only to the main bottom nav.
    // In-app segmented controls remain independent, static selections.
    GF.hooks.afterRender = GF.hooks.afterRender || [];
    (function navigationLens() {
      const bar = document.getElementById("tabbar");
      bar.setAttribute("role", "tablist");
      bar.setAttribute("aria-label", "Main navigation");
      const links = () => [...bar.querySelectorAll("a[data-tab]")];
      links().forEach((a) => { a.draggable = false; });
      const lens = document.createElement("span");
      lens.className = "nav-glass-lens";
      lens.setAttribute("aria-hidden", "true");
      bar.insertBefore(lens, bar.firstChild);
      const placeLens = () => {
        const active = links().find((a) => a.getAttribute("aria-current") === "page");
        if (!active) { lens.style.opacity = "0"; return; }
        const br = bar.getBoundingClientRect(), ar = active.getBoundingClientRect();
        if (!br.width || !ar.width || !ar.height) { lens.style.opacity = "0"; return; }
        lens.style.width = Math.max(0, ar.width - 6) + "px";
        lens.style.height = Math.max(0, ar.height - 6) + "px";
        lens.style.transform = `translate3d(${(ar.left - br.left + 3).toFixed(2)}px,${(ar.top - br.top + 3).toFixed(2)}px,0)`;
        lens.style.opacity = "1";
      };
      const sync = () => {
        links().forEach((a) => {
          const on = a.getAttribute("aria-current") === "page";
          a.setAttribute("aria-selected", String(on));
          a.tabIndex = on ? 0 : -1;
        });
        placeLens();
      };
      window.addEventListener("resize", placeLens, { passive: true });
      if (window.visualViewport) window.visualViewport.addEventListener("resize", placeLens, { passive: true });
      GF.hooks.afterRender.push(sync);
      bar.addEventListener("keydown", (e) => {
        const a = e.target && e.target.closest ? e.target.closest("a[data-tab]") : null;
        if (!a) return;
        const all = links(), i = all.indexOf(a);
        let j = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = all.length - 1;
        if (j === null) return;
        e.preventDefault(); all[j].focus(); all[j].click();
      });
    })();

    // v6.11 segmented controls use the selected button's static frosted surface.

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
    // v6.10 GlassButton adaptation: spring-driven press/release (ω=16, ζ=.6),
    // transform-only pull for primary buttons/FAB, exact rest cleanup, one native click.
    const BUTTON_SPRING = { omega: 16, zeta: 0.6 };
    const buttonStep = (s, target, dt) => {
      const d = s.x - target, spr = BUTTON_SPRING;
      const wd = spr.omega * Math.sqrt(1 - spr.zeta * spr.zeta);
      const b = (s.v + spr.zeta * spr.omega * d) / wd;
      const e = Math.exp(-spr.zeta * spr.omega * dt);
      const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
      const x = (d * cs + b * sn) * e;
      s.x = target + x;
      s.v = e * wd * (b * cs - d * sn) - spr.zeta * spr.omega * x;
      const settled = Math.abs(s.x - target) < 0.0005 && Math.abs(s.v) < 0.005;
      if (settled) { s.x = target; s.v = 0; }
      return !settled;
    };
    let buttonMotion = null, heldBtn = null, buttonRaf = 0, buttonLastTs = 0;
    const clearButtonMotion = () => {
      if (!buttonMotion) return;
      buttonMotion.el.style.transform = "";
      buttonMotion.el.classList.remove("glass-pressed", "glass-pulling", "glass-spring-motion");
      buttonMotion = null; heldBtn = null; buttonRaf = 0; buttonLastTs = 0;
    };
    const buttonFrame = (ts) => {
      buttonRaf = 0;
      const m = buttonMotion;
      if (!m) return;
      const dt = Math.max(0.001, Math.min(0.05, buttonLastTs ? (ts - buttonLastTs) / 1000 : 0.016));
      buttonLastTs = ts;
      const tx = buttonStep(m.tx, m.pressed ? m.pullX : 0, dt);
      const ty = buttonStep(m.ty, m.pressed ? m.pullY : 0, dt);
      const sx = buttonStep(m.sx, m.pressed ? m.base * m.stretchX : 1, dt);
      const sy = buttonStep(m.sy, m.pressed ? m.base * m.stretchY : 1, dt);
      m.el.style.transform = `translate3d(${m.tx.x.toFixed(2)}px,${m.ty.x.toFixed(2)}px,0) scale(${m.sx.x.toFixed(4)},${m.sy.x.toFixed(4)})`;
      if (!m.pressed && !tx && !ty && !sx && !sy) { clearButtonMotion(); return; }
      buttonRaf = requestAnimationFrame(buttonFrame);
    };
    const wakeButton = () => { if (!buttonRaf) { buttonLastTs = 0; buttonRaf = requestAnimationFrame(buttonFrame); } };
    const pressButton = (el, id, x, y) => {
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
      if (buttonMotion && buttonMotion.el !== el) clearButtonMotion();
      const r = el.getBoundingClientRect();
      if (r.width && r.height && Number.isFinite(x) && Number.isFinite(y)) {
        el.style.setProperty("--mx", (((x - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((y - r.top) / r.height) * 100).toFixed(1) + "%");
      }
      const pullable = !!el.closest(".btn,.fab");
      if (!buttonMotion) buttonMotion = { el, pressed: true, base: pullable ? 1.08 : 1.04, stretchX: 1, stretchY: 1, pullX: 0, pullY: 0,
        sx: { x: 1, v: 0 }, sy: { x: 1, v: 0 }, tx: { x: 0, v: 0 }, ty: { x: 0, v: 0 }, pullable };
      else { buttonMotion.pressed = true; buttonMotion.base = pullable ? 1.08 : 1.04; buttonMotion.stretchX = 1; buttonMotion.stretchY = 1; buttonMotion.pullable = pullable; }
      heldBtn = { el, id, x, y };
      el.classList.add("glass-pressed", "glass-spring-motion");
      wakeButton();
    };
    const releaseButton = (id) => {
      if (!buttonMotion || !heldBtn || heldBtn.id !== id) return;
      buttonMotion.pressed = false;
      buttonMotion.stretchX = buttonMotion.stretchY = 1;
      heldBtn.el.classList.remove("glass-pressed", "glass-pulling");
      heldBtn = null;
      wakeButton();
    };
    document.addEventListener("pointerdown", (e) => {
      if (reduced.matches || (e.button !== undefined && e.button !== 0)) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.glass-bgroup-item,.catgrid button,.seg button,.toast button") : null;
      pressButton(el, e.pointerId, e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      if (!heldBtn || heldBtn.id !== e.pointerId || !buttonMotion || !buttonMotion.pullable || reduced.matches) return;
      const m = buttonMotion, dx = e.clientX - heldBtn.x, dy = e.clientY - heldBtn.y;
      m.pullX = Math.max(-10, Math.min(10, dx * 0.35));
      m.pullY = Math.max(-10, Math.min(10, dy * 0.35));
      const stretch = 1 + (Math.min(Math.hypot(dx, dy), 48) / 48) * 0.06;
      const thin = 1 - (stretch - 1) * 0.5;
      m.stretchX = Math.abs(dx) >= Math.abs(dy) ? stretch : thin;
      m.stretchY = Math.abs(dx) >= Math.abs(dy) ? thin : stretch;
      m.el.classList.add("glass-pulling");
      wakeButton();
    }, { passive: true });
    document.addEventListener("pointerup", (e) => releaseButton(e.pointerId), { passive: true });
    document.addEventListener("pointercancel", (e) => releaseButton(e.pointerId), { passive: true });
    document.addEventListener("keydown", (e) => {
      if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.glass-bgroup-item,.catgrid button,.seg button,.toast button") : null;
      if (!el) return;
      pressButton(el, -2, NaN, NaN);
    }, true);
    document.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") releaseButton(-2); }, true);
    window.addEventListener("blur", () => { if (heldBtn) releaseButton(heldBtn.id); });
    // v6.6: arrow keys move focus within a selector group (chips/catgrid/seg);
    // activation stays native Space/Enter button click, so values/semantics are unchanged.
    document.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const b = e.target && e.target.closest ? e.target.closest(".chips .chip,.catgrid button,.seg button,.glass-bgroup-item") : null;
      if (!b) return;
      const group = b.closest(".chips,.catgrid,.seg,.glass-bgroup");
      if (!group) return;
      const all = [...group.querySelectorAll("button,a[href]")].filter((x) => x.getAttribute("aria-disabled") !== "true" && !x.disabled);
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
      if (b.closest(".seg-tabs")) all[j].click();
    });
    // v7: the global FAB is gone; the single plus entry point lives in the Home top button group.
    GF.store.subscribe(() => GF.render());
    for (const f of GF.hooks.boot) await f();
    if (!location.hash) history.replaceState(null, "", "#/home");
    GF.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
