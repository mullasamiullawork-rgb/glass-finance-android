/* Finance Tracker v8.1 — Liquid Glass controls, ported to vanilla JS from bilalgursen/liquid-glass (MIT).
   GlassTabs (gliding lens), GlassSlideToConfirm, GlassPopover, GlassSelect, GlassSlider, GlassAccordion
   and GlassToast. Spring constants are the upstream ones (engine.ts SPRINGS / stepSpring, the
   slide-to-confirm TAIL / FLICK / threshold, the tabs' slide and drag springs). Nothing renders per
   frame at rest: every rAF loop stops once its springs settle. Without motion (Reduced effects or OS
   reduce-motion) everything snaps. The upstream WebGL2 refraction is not used by these controls; their
   material is the app's CSS glass (documented in BUILD_REPORT.md / THIRD_PARTY_NOTICE). */
(function () {
  const GF = window.GF;
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const esc = (s) => (GF.esc ? GF.esc(s) : String(s == null ? "" : s));

  /* engine.ts SPRINGS + stepSpring (verbatim in behaviour). */
  const SPRINGS = { press: { omega: 16, zeta: 0.6 }, slide: { omega: 14, zeta: 0.75 }, drag: { omega: 40, zeta: 0.999 }, hoverX: { omega: 17, zeta: 0.42 }, hoverY: { omega: 12, zeta: 0.34 } };
  function stepSpring(s, target, spr, dt) {
    const omega = spr.omega, zeta = spr.zeta, d = s.x - target;
    if (zeta > 0.9995) {
      const b = s.v + omega * d, e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e; s.v = (s.v - omega * b * dt) * e;
    } else {
      const wd = omega * Math.sqrt(1 - zeta * zeta), b = (s.v + zeta * omega * d) / wd, e = Math.exp(-zeta * omega * dt);
      const cos = Math.cos(wd * dt), sin = Math.sin(wd * dt), x = (d * cos + b * sin) * e;
      s.x = target + x; s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
    }
    const scale = Math.max(1, Math.abs(target));
    const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale;
    if (settled) { s.x = target; s.v = 0; }
    return !settled;
  }
  const still = () => {
    try { if (GF.reducedMotion && GF.reducedMotion()) return true; } catch (e) {}
    try { if (GF.fx && GF.fx.mode === "reduced") return true; } catch (e) {}
    return document.documentElement.dataset.fx === "reduced" || document.documentElement.dataset.effects === "reduced";
  };
  const settings = () => (GF.store && GF.store.data && GF.store.data.settings) || {};
  GF.lgSprings = SPRINGS;
  GF.lgStepSpring = stepSpring;

  /* ================= GlassTabs: segmented control whose selection glides as a lens =================
     Upstream glass-tabs.tsx + glass-lens.tsx behaviour: the lens slides to the newly selected option on
     SPRINGS.slide, follows a dragged finger on SPRINGS.drag, the option under the lens's middle is chosen
     on release, and the option under the lens is magnified (GlassLens magnify; 1.06 at rest). The lens
     is one absolutely positioned span moved by transform + width; nothing runs at rest. Settings →
     Appearance → "Gliding tab lens" off (or Reduced effects) keeps the earlier static selected pill. */
  const TABS = { MAGNIFY: 0.06, DRAG_PX: 6 };
  GF.glassTabsConsts = { ...TABS, SLIDE: SPRINGS.slide, DRAG: SPRINGS.drag };
  GF.tabGlideOn = () => settings().tabGlide !== false;
  function glassTabs(track) {
    if (!track || track.dataset.gtBound) return null;
    if (!GF.tabGlideOn()) return null;
    track.dataset.gtBound = "1";
    track.classList.add("gt-host");
    const lens = document.createElement("span");
    lens.className = "gt-lens";
    lens.setAttribute("aria-hidden", "true");
    track.insertBefore(lens, track.firstChild);
    const x = { x: 0, v: 0 }, w = { x: 0, v: 0 };
    let raf = 0, last = 0, placed = false, drag = null, down = null, swallow = false;
    let geomCache = null;
    const buttons = () => $$(":scope > button", track);
    const selected = () => buttons().find((b) => b.getAttribute("aria-pressed") === "true");
    const geom = (b) => ({ x: b.offsetLeft, w: b.offsetWidth });
    const cacheGeoms = () => { geomCache = buttons().map((b) => ({ b, g: geom(b) })); return geomCache; };
    const target = () => { if (drag) return drag; const b = selected(); return b ? geom(b) : null; };
    function magnify(rest) {
      const cx = x.x + w.x / 2;
      const list = (!rest && geomCache) ? geomCache : buttons().map((b) => ({ b, g: null }));
      list.forEach(({ b, g }) => {
        let s = 1;
        if (rest) s = b.getAttribute("aria-pressed") === "true" ? 1 + TABS.MAGNIFY : 1;
        else {
          const gg = g || geom(b), range = Math.max(1, (w.x + gg.w) / 2);
          s = 1 + TABS.MAGNIFY * clamp(1 - Math.abs(gg.x + gg.w / 2 - cx) / range);
        }
        b.style.setProperty("--gt-s", s.toFixed(3));
      });
    }
    function write(rest) {
      lens.style.transform = "translate3d(" + x.x.toFixed(2) + "px,0,0)";
      lens.style.width = Math.max(0, w.x).toFixed(2) + "px";
      magnify(rest);
    }
    function snap() {
      const g = target();
      if (!g || !g.w) { lens.style.opacity = "0"; placed = false; return; }
      x.x = g.x; w.x = g.w; x.v = w.v = 0; placed = true;
      lens.style.opacity = "";
      write(true);
    }
    function loop(t) {
      raf = 0;
      const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
      last = t;
      const g = target();
      if (!g) { last = 0; geomCache = null; return; }
      const spr = drag ? SPRINGS.drag : SPRINGS.slide;
      const a = stepSpring(x, g.x, spr, dt), b = stepSpring(w, g.w, spr, dt);
      write(false);
      if (a || b || drag) raf = requestAnimationFrame(loop);
      else { last = 0; geomCache = null; delete track.dataset.gtMoving; write(true); }
    }
    function wake() {
      if (!placed || still()) { snap(); return; }
      cacheGeoms();
      track.dataset.gtMoving = "";
      if (!raf) raf = requestAnimationFrame(loop);
    }
    const mo = new MutationObserver(() => { if (!track.isConnected) { mo.disconnect(); return; } wake(); });
    mo.observe(track, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => { if (!track.isConnected) { ro.disconnect(); return; } if (!raf) snap(); });
      ro.observe(track);
    }
    const scrollable = () => track.scrollWidth > track.clientWidth + 1;
    track.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || scrollable() || still()) return;
      down = { x: e.clientX, id: e.pointerId, start: target() };
    });
    track.addEventListener("pointermove", (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      if (!drag && Math.abs(dx) < TABS.DRAG_PX) return;
      if (!drag) { try { track.setPointerCapture(e.pointerId); } catch (err) {} }
      const base = down.start || { x: 0, w: 60 };
      const maxX = Math.max(0, track.clientWidth - base.w - 4);
      drag = { x: clamp(base.x + dx, 4, maxX), w: base.w };
      wake();
    });
    const up = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = drag; down = null;
      if (!wasDrag) return;
      const cx = wasDrag.x + wasDrag.w / 2;
      drag = null;
      const pick = buttons().find((b) => { const g = geom(b); return cx >= g.x && cx < g.x + g.w; });
      swallow = true; setTimeout(() => { swallow = false; }, 350);
      if (pick && pick !== selected() && e.type === "pointerup") pick.click(); else wake();
    };
    track.addEventListener("pointerup", up);
    track.addEventListener("pointercancel", up);
    track.addEventListener("click", (e) => { if (swallow && e.isTrusted) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
    requestAnimationFrame(() => snap());
    snap();
    return { lens, snap, wake };
  }
  GF.glassTabs = glassTabs;

  /* ================= GlassSlideToConfirm (glass-slide-to-confirm.tsx) =================
     Drag the glass thumb to the end to run one action; let go before the threshold (0.9) and it springs
     home. A flick (≥0.6 px/ms over the last 80 ms, past half way) also confirms. The fill trails the
     thumb on the TAIL spring (ω17 ζ.8) and the thumb stretches with speed (+20 % wide, −12 % tall).
     Keyboard: the hidden range input takes focus; arrows move in tenths, End confirms, Home returns,
     holding Space/Enter glides it to the end in 0.9 s. onConfirm runs exactly once per arming: it may
     return false (validation failed) to spring back with the error label, or true to show the check. */
  const STC = { THRESHOLD: 0.9, FLICK: { speed: 0.6, from: 0.5, window: 80 }, TAIL: { omega: 17, zeta: 0.8 }, HOME: { omega: 22, zeta: 0.75 }, STRETCH_W: 0.2, STRETCH_H: 0.12, HOLD_SECONDS: 0.9, ARRIVE: 0.06 };
  GF.slideConsts = STC;
  const CHEVRON = [9.5, 5.5, 16, 12, 9.5, 18.5], CHECK = [4.5, 12.75, 10.5, 18.75, 19.5, 5.25];
  const markPath = (k) => { const p = CHEVRON.map((f, i) => +lerp(f, CHECK[i], k).toFixed(2)); return "M" + p[0] + " " + p[1] + "L" + p[2] + " " + p[3] + "L" + p[4] + " " + p[5]; };
  GF.slideSaveOn = () => settings().saveSlide !== false;
  function slideMarkup(id, label) {
    return '<div class="gsc" id="' + id + '" data-state="idle" data-glass-value="0">'
      + '<input class="gsc-range" type="range" min="0" max="100" step="10" value="0" aria-label="' + esc(label) + '">'
      + '<span class="gsc-bed" aria-hidden="true"></span>'
      + '<span class="gsc-label" aria-hidden="true"><span class="gsc-text">' + esc(label) + '</span></span>'
      + '<span class="gsc-fill" aria-hidden="true"><span class="gsc-copy">' + esc(label) + '</span></span>'
      + '<span class="gsc-thumb" aria-hidden="true"><span class="gsc-disc"></span>'
      + '<svg class="gsc-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="' + markPath(0) + '"/></svg>'
      + '<svg class="gsc-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg></span>'
      + '<span class="sr gsc-status" role="status"></span></div>';
  }
  GF.slideMarkup = slideMarkup;
  function bindSlide(root, opts) {
    if (!root || root.dataset.gscBound) return root && root._gsc;
    root.dataset.gscBound = "1";
    opts = opts || {};
    const range = root.querySelector(".gsc-range"), thumb = root.querySelector(".gsc-thumb"), fill = root.querySelector(".gsc-fill");
    const label = root.querySelector(".gsc-label"), copy = root.querySelector(".gsc-copy"), disc = root.querySelector(".gsc-disc");
    const ink = root.querySelector(".gsc-mark path"), status = root.querySelector(".gsc-status");
    let text = opts.label || (root.querySelector(".gsc-text") || {}).textContent || "Slide to confirm";
    const x = { x: 0, v: 0 }, tail = { x: 0, v: 0 }, morph = { x: 0, v: 0 };
    let W = 0, h = 0, d = 0, pad = 0, travel = 1;
    let input = "none", locked = false, arrived = false, fired = false, state = "idle", homing = false;
    let dragGoal = 0, grab = 0, finger = -1, trail = [], hold = 0, keyValue = 0;
    let raf = 0, last = 0;
    function measure() {
      W = root.offsetWidth || 320; h = root.offsetHeight || 56; d = thumb.offsetWidth || (h - 8);
      pad = (h - d) / 2; travel = Math.max(1, W - h);
      if (copy) copy.style.width = (W - h) + "px";
    }
    function write() {
      const p = clamp(x.x / travel), speed = clamp(Math.abs(x.v) / (22 * Math.max(1, d)));
      const sx = 1 + STC.STRETCH_W * speed, sy = 1 - STC.STRETCH_H * speed;
      const at = Math.max(-pad, x.x);
      thumb.style.transform = "translate3d(" + at.toFixed(2) + "px,0,0)";
      disc.style.transform = Math.abs(sx - 1) > 0.004 ? "scale(" + sx.toFixed(3) + "," + sy.toFixed(3) + ")" : "";
      const head = Math.max(0, at), tl = Math.max(0, Math.min(tail.x, head));
      fill.style.width = (Math.max(head, tail.x) + d).toFixed(2) + "px";
      fill.style.opacity = head > 0.5 || tl > 0.5 ? "1" : "0";
      const fade = String(+(1 - 0.7 * p).toFixed(3));
      label.style.opacity = fade; label.style.transform = "translate3d(" + (12 * p).toFixed(2) + "px,0,0)";
      if (copy) { copy.style.opacity = fade; copy.style.transform = "translate3d(" + (12 * p).toFixed(2) + "px,0,0)"; }
      if (ink) ink.setAttribute("d", markPath(clamp(morph.x)));
      root.dataset.glassValue = String(Math.round(p * 100));
    }
    function setState(s) {
      state = s; root.dataset.state = s;
      range.readOnly = s !== "idle";
      range.setAttribute("aria-busy", String(s === "pending"));
      status.textContent = s === "pending" ? (opts.pendingLabel || "") : s === "success" ? (opts.successLabel || "") : "";
    }
    function commit() { locked = true; input = "none"; range.value = "100"; root.style.cursor = ""; }
    async function run() {
      if (fired) return;
      fired = true;
      setState("pending");
      let ok = false;
      try { ok = await opts.onConfirm(); } catch (e) { ok = false; }
      if (!root.isConnected) return;
      if (ok === false) { unlock(true); return; }
      setState("success");
      wake();
    }
    function unlock(failed) {
      arrived = false; locked = false; fired = false; input = "none"; range.value = "0"; homing = true;
      setState("idle");
      root.classList.toggle("gsc-failed", !!failed);
      setLabel(failed && opts.errorLabel ? opts.errorLabel : text, true);
      wake();
    }
    function step(dt, snapNow) {
      let goal = locked ? travel : 0;
      if (input === "drag") goal = dragGoal < 0 ? (pad * dragGoal) / (d / 2 - dragGoal) : Math.min(dragGoal, travel);
      else if (input === "keys") goal = keyValue * travel;
      else if (input === "hold") { hold = snapNow ? 1 : Math.min(1, hold + dt / STC.HOLD_SECONDS); goal = hold * travel; if (hold >= 1) commit(); }
      let moving = false;
      const mGoal = state === "success" ? 1 : 0;
      if (snapNow) { x.x = tail.x = goal; x.v = tail.v = 0; morph.x = mGoal; morph.v = 0; }
      else {
        const following = input === "drag" || input === "hold";
        if (input !== "none") homing = false;
        const a = stepSpring(x, goal, following ? SPRINGS.drag : homing ? STC.HOME : SPRINGS.slide, dt);
        if (!a) homing = false;
        const b = stepSpring(tail, x.x, STC.TAIL, dt);
        const c = stepSpring(morph, mGoal, { omega: 20, zeta: 1 }, dt);
        moving = a || b || c;
      }
      if (locked && !arrived && Math.abs(x.x - travel) <= d * STC.ARRIVE) { arrived = true; run(); }
      write();
      return moving || input === "hold";
    }
    function loop(t) {
      raf = 0;
      const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
      last = t;
      if (step(dt, still())) raf = requestAnimationFrame(loop); else last = 0;
    }
    function wake() { if (!raf) raf = requestAnimationFrame(loop); }
    const usable = () => !locked && state === "idle" && !root.hasAttribute("data-disabled");
    const localX = (e) => e.clientX - root.getBoundingClientRect().left;
    function setLabel(t, keepText) {
      if (!keepText) text = t;
      const tt = root.querySelector(".gsc-text"); if (tt) tt.textContent = t;
      if (copy) copy.textContent = t;
      range.setAttribute("aria-label", t);
    }
    root.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || input === "drag" || !usable()) return;
      measure();
      const at = localX(e), left = pad + x.x;
      if (at < left - 10 || at > left + d + 10) return;
      e.preventDefault();
      root.classList.remove("gsc-failed");
      try { range.focus({ preventScroll: true }); } catch (err) {}
      input = "drag"; finger = e.pointerId; grab = at - x.x; dragGoal = x.x;
      trail = [{ x: x.x, t: e.timeStamp }];
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
      root.style.cursor = "grabbing"; root.dataset.held = "";
      wake();
    });
    root.addEventListener("pointermove", (e) => {
      if (input !== "drag" || e.pointerId !== finger) return;
      dragGoal = localX(e) - grab;
      const t = e.timeStamp;
      trail.push({ x: dragGoal, t });
      while (trail.length > 2 && t - trail[0].t > STC.FLICK.window) trail.shift();
      if (dragGoal >= travel) commit();
      wake();
    });
    const onUp = (e) => {
      if (input !== "drag" || e.pointerId !== finger) return;
      finger = -1; root.style.cursor = ""; delete root.dataset.held;
      const way = clamp(dragGoal, 0, travel) / travel, first = trail[0];
      const dtm = first ? e.timeStamp - first.t : 0;
      const speed = first && dtm > 0 && dtm <= STC.FLICK.window * 2 ? (dragGoal - first.x) / dtm : 0;
      trail = [];
      if (e.type === "pointerup" && (way >= STC.THRESHOLD || (way >= STC.FLICK.from && speed >= STC.FLICK.speed))) commit();
      else { input = "none"; range.value = "0"; }
      wake();
    };
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    range.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!usable() || input === "drag" || e.repeat) return;
        measure(); input = "hold"; hold = clamp(x.x / travel); wake();
        return;
      }
      if (e.key === "End") { e.preventDefault(); if (!usable()) return; measure(); commit(); wake(); return; }
      if (e.key === "Home") { e.preventDefault(); if (!usable()) return; input = "none"; range.value = "0"; wake(); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) || e.key === "PageUp" || e.key === "PageDown") {
        e.preventDefault(); if (!usable()) return; measure();
        const stepv = e.key.startsWith("Page") ? 0.2 : 0.1, dir = /Right|Up|PageUp/.test(e.key) ? 1 : -1;
        keyValue = clamp((input === "keys" ? keyValue : x.x / travel) + dir * stepv);
        input = keyValue > 0 ? "keys" : "none";
        range.value = String(Math.round(keyValue * 100));
        if (keyValue >= 1) commit();
        wake();
      }
    });
    range.addEventListener("keyup", (e) => { if (input === "hold" && (e.key === " " || e.key === "Enter")) { input = "none"; range.value = "0"; wake(); } });
    range.addEventListener("blur", () => { if (input === "hold" || input === "keys") { input = "none"; range.value = "0"; wake(); } });
    // A screen reader's own gesture changes the value: reaching 100 confirms.
    range.addEventListener("input", () => { const v = Number(range.value) || 0; if (!usable()) return; measure(); keyValue = v / 100; input = v > 0 ? "keys" : "none"; if (v >= 100) commit(); wake(); });
    measure(); write();
    const api = { el: root, setLabel: (t) => setLabel(t), reset: () => unlock(false), get state() { return state; }, get fired() { return fired; }, confirmNow: () => { if (!usable()) return false; measure(); commit(); wake(); return true; } };
    root._gsc = api;
    return api;
  }
  GF.bindSlide = bindSlide;

  /* ================= GlassPopover (glass-popover.tsx via the pour-glass menu surface) ================= */
  GF.glassPopover = (trigger, o) => {
    o = o || {};
    if (!GF.glassMenu) return null;
    const items = [{ type: "content", html: (o.title ? '<p class="gp-title">' + esc(o.title) + "</p>" : "") + (o.html || "") }];
    (o.actions || []).forEach((a) => items.push(a));
    return GF.glassMenu(trigger, items, { label: o.label || o.title || "Details", role: "dialog", align: o.align || "center", tempo: o.tempo || "quick", over: o.over || "center", className: "glass-popover" });
  };

  /* ================= GlassSelect (glass-select.tsx): native <select> behind a glass trigger ================= */
  function glassSelect(sel) {
    if (!sel || sel.dataset.gsBound || sel.multiple) return;
    sel.dataset.gsBound = "1";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "input gselect";
    const sync = () => {
      const opt = sel.options[sel.selectedIndex];
      btn.innerHTML = '<span class="gs-val">' + esc(opt ? opt.textContent : "") + '</span><svg class="gs-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    };
    const lab = sel.closest("label");
    const name = (lab && lab.querySelector("span") && lab.querySelector("span").textContent) || sel.getAttribute("aria-label") || "Choose";
    btn.setAttribute("aria-label", name);
    sync();
    sel.classList.add("gs-native");
    sel.tabIndex = -1;
    sel.setAttribute("aria-hidden", "true");
    sel.after(btn);
    sel.addEventListener("change", sync);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const group = "gs-" + Math.random().toString(36).slice(2);
      GF.glassMenu(btn, Array.from(sel.options).map((op) => ({
        type: "radio", group, value: op.value, label: op.textContent, checked: op.selected, disabled: op.disabled,
        onValueChange: (v) => { sel.value = v; sel.dispatchEvent(new Event("change", { bubbles: true })); sync(); },
      })), { label: name, align: "start", tempo: "quick" });
    });
  }
  GF.glassSelect = glassSelect;

  /* ================= GlassSlider (controls/RangeSlider.tsx) =================
     A native range input stays the value and the keyboard/screen-reader control; the fill follows
     --p and the thumb swells into a clear lens while held (upstream press spring as a CSS curve). */
  function glassSlider(inp) {
    if (!inp || inp.dataset.gslBound) return;
    inp.dataset.gslBound = "1";
    inp.classList.add("gslider");
    const paint = () => {
      const lo = Number(inp.min || 0), hi = Number(inp.max || 100), v = Number(inp.value || 0);
      inp.style.setProperty("--p", ((hi > lo ? (v - lo) / (hi - lo) : 0) * 100).toFixed(2) + "%");
    };
    paint();
    inp.addEventListener("input", paint);
    inp.addEventListener("change", paint);
    inp._gslPaint = paint;
    inp.addEventListener("pointerdown", () => inp.setAttribute("data-held", ""));
    const off = () => inp.removeAttribute("data-held");
    inp.addEventListener("pointerup", off); inp.addEventListener("pointercancel", off); inp.addEventListener("blur", off);
  }
  GF.glassSlider = glassSlider;

  /* ================= GlassAccordion (glass-accordion.tsx, variant "tiles") =================
     Markup: .g-acc > .g-acc-item > button.g-acc-trigger + .g-acc-panel > .g-acc-inner. One open at a
     time unless data-multiple; pressing an open tile closes it. Up/Down/Home/End move between tiles. */
  GF.accordionHTML = (items, o) => {
    o = o || {};
    const uid = "acc" + Math.random().toString(36).slice(2, 8);
    return '<div class="g-acc"' + (o.multiple ? " data-multiple" : "") + ">" + items.map((it, i) => {
      const open = !!it.open;
      return '<div class="g-acc-item"' + (open ? " data-open" : "") + '><button type="button" class="g-acc-trigger" id="' + uid + "t" + i + '" aria-expanded="' + open + '" aria-controls="' + uid + "p" + i + '"><span class="g-acc-label">' + it.label + '</span>' + (it.badge !== undefined ? '<span class="g-acc-badge">' + it.badge + "</span>" : "") + '<svg class="g-acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="g-acc-panel" role="region" id="' + uid + "p" + i + '" aria-labelledby="' + uid + "t" + i + '"' + (open ? "" : " inert") + '><div class="g-acc-inner">' + it.html + "</div></div></div>";
    }).join("") + "</div>";
  };
  function setAcc(item, open) {
    const t = item.querySelector(".g-acc-trigger"), p = item.querySelector(".g-acc-panel");
    if (open) item.setAttribute("data-open", ""); else item.removeAttribute("data-open");
    if (t) t.setAttribute("aria-expanded", String(open));
    if (p) { if (open) p.removeAttribute("inert"); else p.setAttribute("inert", ""); }
  }
  GF.setAccordion = setAcc;
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest(".g-acc-trigger") : null;
    if (!t) return;
    const item = t.closest(".g-acc-item"), acc = t.closest(".g-acc");
    if (!item || !acc) return;
    const open = !item.hasAttribute("data-open");
    if (open && !acc.hasAttribute("data-multiple")) $$(":scope > .g-acc-item[data-open]", acc).forEach((o) => o !== item && setAcc(o, false));
    setAcc(item, open);
    GF.haptic && GF.haptic(6);
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target && e.target.closest ? e.target.closest(".g-acc-trigger") : null;
    if (!t || !/^(ArrowUp|ArrowDown|Home|End)$/.test(e.key)) return;
    const all = $$(".g-acc-trigger", t.closest(".g-acc")), i = all.indexOf(t);
    const j = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
    e.preventDefault(); all[j].focus();
  });

  /* ================= GlassToast (glass-toast.tsx) =================
     One glass toast at a time over the tab bar: type icon (success / error / info), message, optional
     action (Undo) and a close button. It rises in on a spring, swipes away sideways, and leaves by
     itself (2.6 s, 5 s with an action, 4 s for errors). Errors use role=alert. */
  const TOAST_ICONS = {
    success: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
  };
  const guessType = (msg) => /couldn.t|could not|failed|error|invalid|not allowed|wrong|unable/i.test(msg) ? "error" : /\b(saved|updated|added|imported|restored|backed up|deleted|exported|recorded|removed|marked|paid|copied|cleared|done)\b/i.test(msg) ? "success" : "info";
  GF.toastType = guessType;
  let toastTimer = 0, sx = null, sdx = 0;
  GF.toast = (msg, opts = {}) => {
    const el = document.getElementById("toast");
    if (!el) return;
    const type = opts.type || guessType(String(msg));
    clearTimeout(toastTimer);
    el.dataset.type = type;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.innerHTML = '<svg class="t-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TOAST_ICONS[type] + '</svg><span class="t-msg">' + esc(msg) + "</span>"
      + (opts.undo ? '<button type="button" class="t-act">Undo</button>' : "")
      + '<button type="button" class="t-close" aria-label="Dismiss">×</button>';
    el.style.transform = ""; el.style.opacity = "";
    el.classList.remove("on");
    void el.offsetWidth;
    el.classList.add("on");
    const hide = () => { clearTimeout(toastTimer); el.classList.remove("on"); el.style.transform = ""; el.style.opacity = ""; };
    const act = el.querySelector(".t-act");
    if (act) act.onclick = () => { try { opts.undo(); } finally { hide(); GF.haptic && GF.haptic(); } };
    el.querySelector(".t-close").onclick = hide;
    el._hide = hide;
    toastTimer = setTimeout(hide, opts.undo ? 5000 : type === "error" ? 4000 : (opts.ms || 2600));
  };
  (function swipe() {
    const el = document.getElementById("toast");
    if (!el) return;
    el.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; sx = e.clientX; sdx = 0; el.classList.add("t-drag"); });
    el.addEventListener("pointermove", (e) => { if (sx == null) return; sdx = e.clientX - sx; el.style.transform = "translate(calc(-50% + " + sdx + "px),0)"; el.style.opacity = String(clamp(1 - Math.abs(sdx) / 220)); });
    const end = () => { if (sx == null) return; sx = null; el.classList.remove("t-drag"); if (Math.abs(sdx) > 70 && el._hide) el._hide(); else { el.style.transform = ""; el.style.opacity = ""; } };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  })();

  /* ================= mount on render ================= */
  function mount(root) {
    if (!root || !root.querySelectorAll) return;
    const pick = (sel) => (root.matches && root.matches(sel) ? [root] : []).concat($$(sel, root));
    pick(".seg-tabs,.seg.type").forEach(glassTabs);
    pick("select.input").forEach(glassSelect);
    pick('input[type="range"].g-slider').forEach(glassSlider);
  }
  GF.mountGlassControls = mount;
  try {
    mount(document);
    if (document.body && typeof MutationObserver !== "undefined") {
      new MutationObserver((muts) => { for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) mount(n); }).observe(document.body, { childList: true, subtree: true });
    }
  } catch (e) {}
})();
