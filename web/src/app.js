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
      // v6.9: tab boxes are measured once per sync (never per animation frame), and the
      // pill width is written once per target — frames only write transform (compositor).
      let boxCache = [];
      const measureBoxes = () => { boxCache = links().map(boxOf).filter(Boolean); return boxCache; };
      const nearestTab = (x) => {
        let best = null, bd = Infinity;
        for (const b of boxCache) { const dd = Math.abs(b.cx - x); if (dd < bd) { bd = dd; best = b; } }
        return best;
      };
      const setPillWidth = (w) => { const v = Math.max(w, 0.01).toFixed(2) + "px"; if (pill.style.width !== v) pill.style.width = v; };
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
        const pw = Math.max(parseFloat(pill.style.width) || target.w, 0.01);
        pill.style.transform = `translate3d(${(mx.x - rw / 2).toFixed(2)}px,0,0) scale(${(rw / pw).toFixed(4)},${((1 + TRAVEL_H * p) * s).toFixed(4)})`;
        pill.style.opacity = s < 0.02 ? "0" : "";
      };
      const paintUnderLens = () => {
        const near = active ? nearestTab(mx.x) : null;
        links().forEach((el) => el.classList.toggle("tab-under-lens", !!near && el === near.el));
      };
      const placeAt = (b) => { mx.x = b.cx; mx.v = 0; mw.x = b.w; mw.v = 0; press.x = 0; press.v = 0; bud.x = 1; bud.v = 0; setPillWidth(b.w); renderLens(); };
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
          const all = boxCache.length ? boxCache : measureBoxes();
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
        measureBoxes();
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
        setPillWidth(next.w);
        if (snap && !active && !wasApart && !pressed) { stopLens(); return; }
        active = true; wake();
      };
      GF.hooks.afterRender.push(() => syncTabs(true));
      window.addEventListener("resize", () => syncTabs(false));
      const localX = (e) => e.clientX - bar.getBoundingClientRect().left - bar.clientLeft;
      const holdApart = () => {
        holdTimer = 0;
        if (!pressed || apart || !target || tabReduced.matches) return;
        const all = boxCache.length ? boxCache : measureBoxes();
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
        measureBoxes();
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

    // v6.7 Segmented Glass Tabs lens — adapted from upstream glass-tabs.tsx/glass-lens.tsx (MIT):
    // one travelling frosted lens per segmented track (Bills status, Analytics range), on the
    // same damped springs as the main nav (slide 14/.75, press 16/.6, drag 40/.999, travel
    // swell +12%/+35%, 100ms hold apart, 80ms grace, keyboard snaps). These tracks are rebuilt
    // by every GF.render(), so spring state is carried per control key and the pill is
    // re-queried each frame — selection changes therefore travel smoothly across the
    // re-render instead of snapping. Colour is the neutral frosted palette in the v6.7 CSS.
    (function segLens() {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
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
      const states = {};
      const trackOf = (key) => document.querySelector(`[data-seg-lens="${key}"]`);
      const btnsOf = (track) => (track ? [...track.querySelectorAll("button")] : []);
      const boxOf = (el) => (el ? { cx: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth, h: el.offsetHeight, el } : null);
      const selOf = (track) => track.querySelector('button[aria-pressed="true"]');
      const measureBoxes = (st, track) => { st.boxes = btnsOf(track).map(boxOf).filter((b) => b && b.w >= 2); return st.boxes; };
      const nearest = (st, x) => {
        let best = null, bd = Infinity;
        for (const b of st.boxes || []) { const dd = Math.abs(b.cx - x); if (dd < bd) { bd = dd; best = b; } }
        return best;
      };
      const setPillWidth = (pillEl, w) => { const v = Math.max(w, 0.01).toFixed(2) + "px"; if (pillEl.style.width !== v) pillEl.style.width = v; };
      const stateFor = (key) => (states[key] ||= {
        mx: { x: 0, v: 0 }, mw: { x: 0, v: 0 }, press: { x: 0, v: 0 }, bud: { x: 1, v: 0 },
        target: null, seen: false, active: false, apart: false, leaving: false,
        pressed: false, moved: false, finger: -1, downX: 0, dragX: null,
        holdTimer: 0, graceTimer: 0, raf: 0, lastTs: 0, byKey: false, suppressUntil: 0, boxes: [],
      });
      const renderLens = (st, track) => {
        const pill = track && track.querySelector(".seg-lens-pill");
        if (!pill || !st.target) return;
        const p = clampN(st.press.x, -0.12, 1.15);
        const s = clampN(st.bud.x, 0, 1.15);
        const baseW = Math.max(st.mw.x, 0.01);
        const rw = baseW * (1 + TRAVEL_W * p) * s;
        const pw = Math.max(parseFloat(pill.style.width) || st.target.w, 0.01);
        pill.style.transform = `translate3d(${(st.mx.x - rw / 2).toFixed(2)}px,0,0) scale(${(rw / pw).toFixed(4)},${((1 + TRAVEL_H * p) * s).toFixed(4)})`;
        pill.style.opacity = s < 0.02 ? "0" : "";
      };
      const paintUnder = (st, track) => {
        const near = st.active ? nearest(st, st.mx.x) : null;
        btnsOf(track).forEach((el) => el.classList.toggle("seg-under-lens", !!near && el === near.el));
      };
      const placeAt = (st, track, b) => {
        if (!b || b.w < 2) return;
        st.mx.x = b.cx; st.mx.v = 0; st.mw.x = b.w; st.mw.v = 0;
        st.press.x = 0; st.press.v = 0; st.bud.x = 1; st.bud.v = 0;
        const pillEl = track && track.querySelector(".seg-lens-pill");
        if (pillEl) setPillWidth(pillEl, b.w);
        renderLens(st, track);
      };
      const stopLens = (st, track) => {
        st.active = false; st.apart = false; st.leaving = false; st.dragX = null;
        if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0;
        if (track) {
          delete track.dataset.glassMoving; delete track.dataset.glassTraveling;
          btnsOf(track).forEach((el) => el.classList.remove("seg-under-lens"));
        }
        if (st.target) placeAt(st, track, st.target);
      };
      const frame = (key, ts) => {
        const st = stateFor(key);
        st.raf = 0;
        const track = trackOf(key);
        if (!track || !st.target) return;
        const dt = clampN(st.lastTs ? (ts - st.lastTs) / 1000 : 0.016, 0.001, 0.05);
        st.lastTs = ts;
        const dragging = st.dragX !== null;
        let goal = st.target;
        if (dragging) {
          const all = st.boxes && st.boxes.length ? st.boxes : measureBoxes(st, track);
          const near = nearest(st, st.dragX);
          if (all.length && near) goal = { cx: clampN(st.dragX, all[0].cx, all[all.length - 1].cx), w: near.w, h: near.h, el: near.el };
        } else if (st.apart) {
          goal = { cx: st.mx.x, w: st.mw.x, h: st.target.h, el: st.target.el };
        }
        const spr = dragging ? SPRINGS.drag : SPRINGS.slide;
        const mX = stepSpring(st.mx, goal.cx, spr, dt);
        const mW = stepSpring(st.mw, goal.w, spr, dt);
        const traveling = !dragging && !st.apart && Math.abs(st.mx.x - goal.cx) > goal.w * 0.06;
        const open = st.pressed || traveling || st.apart;
        if (st.active) track.dataset.glassMoving = "";
        if (open && !st.leaving) track.dataset.glassTraveling = ""; else delete track.dataset.glassTraveling;
        const mP = stepSpring(st.press, open ? 1 : 0, SPRINGS.press, dt);
        const mB = stepSpring(st.bud, st.leaving ? 0 : 1, SPRINGS.press, dt);
        renderLens(st, track);
        paintUnder(st, track);
        if (st.leaving && st.bud.x < 0.02) { stopLens(st, track); return; }
        if (mX || mW || mP || mB || st.pressed || st.apart) { st.raf = requestAnimationFrame((t) => frame(key, t)); return; }
        stopLens(st, track);
      };
      const wake = (key) => {
        const st = stateFor(key);
        if (!st.raf && st.target && trackOf(key)) { st.lastTs = 0; st.raf = requestAnimationFrame((t) => frame(key, t)); }
      };
      const syncOne = (key, slide) => {
        const track = trackOf(key);
        if (!track) return;
        const st = stateFor(key);
        measureBoxes(st, track);
        const next = boxOf(selOf(track));
        if (!next || next.w < 2) { renderLens(st, track); return; }
        const same = st.target && Math.abs(next.cx - st.target.cx) < 0.5 && Math.abs(next.w - st.target.w) < 0.5 && Math.abs(next.h - st.target.h) < 0.5;
        const wasApart = st.apart;
        const snap = reduced.matches || st.byKey || !slide || !st.seen || !st.target;
        st.byKey = false;
        st.seen = true;
        if (same && !wasApart) {
          if (st.active) { renderLens(st, track); wake(key); } else placeAt(st, track, st.target);
          return;
        }
        if (wasApart) { st.apart = false; st.leaving = false; clearTimeout(st.graceTimer); st.graceTimer = 0; }
        st.target = next;
        { const pillEl = track.querySelector(".seg-lens-pill"); if (pillEl) setPillWidth(pillEl, next.w); }
        if (snap && !st.active && !wasApart && !st.pressed) { stopLens(st, track); return; }
        st.active = true;
        renderLens(st, track);
        wake(key);
      };
      const ensureTracks = () => {
        const route = ((location.hash || "#/home").split("?")[0].replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home").toLowerCase();
        let index = 0;
        document.querySelectorAll(".seg").forEach((track) => {
          const n = index++;
          if (!track.dataset.segLens) {
            const identity = (track.id || track.dataset.group || track.getAttribute("aria-label") || "group").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "group";
            track.dataset.segLens = `auto-${route}-${identity}-${n}`;
            track.classList.add("seg-lens");
          }
          if (!track.querySelector(".seg-lens-pill")) {
            const pill = document.createElement("span");
            pill.className = "seg-lens-pill";
            pill.setAttribute("aria-hidden", "true");
            track.insertBefore(pill, track.firstChild);
          }
        });
      };
      const syncAll = (slide) => { ensureTracks(); document.querySelectorAll("[data-seg-lens]").forEach((t) => syncOne(t.dataset.segLens, slide)); };
      GF.syncGlassTabs = (key = null, slide = true) => {
        ensureTracks();
        if (key) syncOne(key, slide); else syncAll(slide);
      };
      GF.hooks.afterRender.push(() => syncAll(true));
      window.addEventListener("resize", () => syncAll(false));
      let domSyncQueued = false;
      const trackObserver = new MutationObserver(() => {
        if (domSyncQueued) return;
        domSyncQueued = true;
        requestAnimationFrame(() => { domSyncQueued = false; syncAll(true); });
      });
      trackObserver.observe(document.body, { childList: true, subtree: true });
      if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(() => syncAll(false)).catch(() => {});
      const localX = (track, e) => e.clientX - track.getBoundingClientRect().left - track.clientLeft;
      const holdApart = (key) => {
        const st = stateFor(key);
        const track = trackOf(key);
        st.holdTimer = 0;
        if (!track || !st.pressed || st.apart || !st.target || reduced.matches) return;
        const x = st.dragX !== null ? st.dragX : st.downX;
        const all = btnsOf(track).map(boxOf).filter((b) => b && b.w >= 2);
        const near = nearest(track, x);
        if (!near || !all.length) return;
        if (near.el === selOf(track)) { st.active = true; wake(key); return; }
        st.mx.x = clampN(x, all[0].cx, all[all.length - 1].cx); st.mx.v = 0;
        st.mw.x = near.w; st.mw.v = 0;
        st.press.x = 1; st.press.v = 0; st.bud.x = 0; st.bud.v = 0;
        st.apart = true; st.active = true;
        renderLens(st, track);
        wake(key);
      };
      const leaveApart = (key) => {
        const st = stateFor(key);
        st.graceTimer = 0;
        if (!st.apart || st.pressed) return;
        st.leaving = true;
        wake(key);
      };
      const pressedKey = (e) => Object.keys(states).find((k) => states[k].pressed && states[k].finger === e.pointerId);
      document.addEventListener("pointerdown", (e) => {
        if (reduced.matches || (e.button !== undefined && e.button !== 0)) return;
        const b = e.target && e.target.closest ? e.target.closest(".seg-lens button") : null;
        if (!b) return;
        const track = b.closest(".seg-lens");
        const key = track.dataset.segLens;
        const st = stateFor(key);
        if (st.finger !== -1) return;
        st.suppressUntil = 0;
        clearTimeout(st.graceTimer); st.graceTimer = 0;
        if (st.leaving) stopLens(st, track);
        st.pressed = true; st.finger = e.pointerId; st.moved = false; st.dragX = null;
        st.downX = localX(track, e);
        if (b === selOf(track)) st.active = true;
        st.holdTimer = setTimeout(() => holdApart(key), HOLD_MS);
        wake(key);
      }, { passive: true });
      document.addEventListener("pointermove", (e) => {
        const key = pressedKey(e);
        if (!key) return;
        const st = stateFor(key);
        const track = trackOf(key);
        if (!track) return;
        const x = localX(track, e);
        if (!st.moved && Math.abs(x - st.downX) < 4) return;
        st.moved = true;
        st.dragX = x;
        if (st.holdTimer) { clearTimeout(st.holdTimer); holdApart(key); }
        wake(key);
      }, { passive: true });
      const endPress = (e) => {
        const key = pressedKey(e);
        if (!key) return;
        const st = stateFor(key);
        const track = trackOf(key);
        st.finger = -1;
        const wasMoved = st.moved;
        st.moved = false;
        st.pressed = false;
        if (st.holdTimer) { clearTimeout(st.holdTimer); st.holdTimer = 0; }
        if (wasMoved && st.dragX !== null && e.type === "pointerup" && track) {
          const near = nearest(track, st.dragX);
          const sel = selOf(track);
          st.dragX = null;
          if (near && near.el !== sel) {
            st.apart = false;
            near.el.click();
            st.suppressUntil = Date.now() + 400;
          } else if (st.apart) { st.apart = false; st.active = true; }
        } else {
          st.dragX = null;
          if (st.apart) {
            if (e.type === "pointercancel") leaveApart(key);
            else st.graceTimer = setTimeout(() => leaveApart(key), GRACE_MS);
          }
        }
        wake(key);
      };
      document.addEventListener("pointerup", endPress, { passive: true });
      document.addEventListener("pointercancel", endPress, { passive: true });
      // A drag-release already clicked the nearest segment in endPress; swallow the
      // trailing native click so the selection is never applied twice.
      document.addEventListener("click", (e) => {
        const b = e.target && e.target.closest ? e.target.closest(".seg-lens button") : null;
        if (!b) return;
        const st = stateFor(b.closest(".seg-lens").dataset.segLens);
        if (st.suppressUntil && Date.now() <= st.suppressUntil) {
          st.suppressUntil = 0;
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
      // Keyboard: arrows/Home/End move focus AND selection (upstream segmented behaviour);
      // the lens snaps for keyboard picks (byKey). Capture phase + stopImmediatePropagation
      // keep the v6.6 focus-only handler out of these two groups; it also skips them below.
      document.addEventListener("keydown", (e) => {
        if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
        const b = e.target && e.target.closest ? e.target.closest(".seg-lens button") : null;
        if (!b) return;
        const track = b.closest(".seg-lens");
        const key = track.dataset.segLens;
        const st = stateFor(key);
        const all = btnsOf(track);
        const i = all.indexOf(b);
        if (i < 0) return;
        let j = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = all.length - 1;
        if (j === null) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        st.byKey = true;
        all[j].click();
        setTimeout(() => {
          st.byKey = false;
          const t2 = trackOf(key);
          const sel = t2 && selOf(t2);
          if (sel) { try { sel.focus({ preventScroll: true }); } catch (_) { sel.focus(); } }
        }, 0);
      }, true);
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
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest(".seg-lens")) return;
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
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.catgrid button,.seg button,.keypad button,.toast button") : null;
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
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.catgrid button,.seg button,.keypad button,.toast button") : null;
      if (!el || el.closest(".seg-lens")) return;
      pressButton(el, -2, NaN, NaN);
    }, true);
    document.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") releaseButton(-2); }, true);
    window.addEventListener("blur", () => { if (heldBtn) releaseButton(heldBtn.id); });
    // v6.6: arrow keys move focus within a selector group (chips/catgrid/seg);
    // activation stays native Space/Enter button click, so values/semantics are unchanged.
    document.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const b = e.target && e.target.closest ? e.target.closest(".chips .chip,.catgrid button,.seg button") : null;
      if (!b) return;
      if (b.closest(".seg-lens")) return; // v6.7: seg-lens groups select on arrows; focus-only would fight the re-render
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
