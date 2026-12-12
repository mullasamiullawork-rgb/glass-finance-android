/* Finance Tracker — v6.2 Liquid Glass controls, adapted from bilalgursen/liquid-glass (MIT).
   GlassActionButton behaviour (droplet melts into the body while pending/success, splits off
   with an error label until next press, labels swap out of a blur) and GlassDateReel behaviour
   (36px drum rows, 42px per row of drag, e^-3t flick glide, omega 17.5/zeta 1.04 settle,
   rubber-band overscroll, 60px wheel delta per row) in vanilla JS for this Capacitor WebView.
   Upstream React/WebGL2 engine and @ui-sdk date inputs are not ported.
   See THIRD_PARTY_NOTICE-liquid-glass.md. */
(function () {
  const GF = window.GF;
  const $ = GF.$, $$ = GF.$$;
  const pad = (n) => String(n).padStart(2, "0");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const reducedMotion = () => { try { return !!(GF.reducedMotion && GF.reducedMotion()); } catch (e) { return false; } };

  /* ---------- GlassActionButton (vanilla adaptation) ---------- */
  const svgIcon = (inner, cls) => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  const ICONS = {
    arrow: svgIcon('<path d="M4 12h14"/><path d="m11 5 7 7-7 7"/>', "ga-ic"),
    spin: svgIcon('<path d="M21 12a9 9 0 1 1-6.22-8.56"/>', "ga-ic ga-spin"),
    check: svgIcon('<path class="ga-checkpath" d="M4.5 12.75l6 6 9-13.5"/>', "ga-ic"),
  };
  const ACTION_DEFS = {
    "qa-save": { pending: "Saving", success: "Saved", error: "Check details" },
    "ac-save": { pending: "Saving", success: "Account saved", error: "Check the account" },
    "ab-s": { pending: "Saving", success: "Saved", error: "Enter a number" },
    "be-save": { pending: "Saving", success: "Budgets saved", error: "Check budgets" },
    "gl-save": { pending: "Saving", success: "Goal saved", error: "Check the goal" },
    "ga-save": { pending: "Adding", success: "Added", error: "Check amount" },
    "bl-save": { pending: "Saving", success: "Bill saved", error: "Check the bill" },
    "bp-ok": { pending: "Marking paid", success: "Paid", error: "Check details" },
    "re-save": { pending: "Saving", success: "Recurring saved", error: "Check details" },
  };

  function glassAction(btn, opts) {
    opts = opts || {};
    if (!btn || btn.dataset.gaBound) return null;
    const def = ACTION_DEFS[btn.id] || {};
    const pendingLabel = opts.pendingLabel || def.pending || "Working";
    const successLabel = opts.successLabel || def.success || "Saved";
    const errorLabel = opts.errorLabel || def.error || "Check details";
    const resetAfter = opts.resetAfter != null ? opts.resetAfter : 1500;
    const origLabel = btn.textContent.trim();
    if (!origLabel) return null;
    btn.dataset.gaBound = "1";
    btn.classList.add("glass-action");
    btn.dataset.state = "idle";
    btn.setAttribute("aria-label", origLabel);
    const labelEl = document.createElement("span");
    labelEl.className = "ga-label";
    labelEl.setAttribute("aria-hidden", "true");
    while (btn.firstChild) labelEl.appendChild(btn.firstChild);
    const divider = document.createElement("span");
    divider.className = "ga-div";
    divider.setAttribute("aria-hidden", "true");
    const drop = document.createElement("span");
    drop.className = "ga-drop";
    drop.setAttribute("aria-hidden", "true");
    drop.innerHTML = ICONS.arrow;
    btn.append(labelEl, divider, drop);
    let state = "idle";
    const setLabel = (text) => {
      labelEl.textContent = text;
      if (!reducedMotion()) {
        labelEl.classList.remove("ga-swap");
        void labelEl.offsetWidth;
        labelEl.classList.add("ga-swap");
      }
    };
    const setState = (s) => {
      state = s;
      btn.dataset.state = s;
      btn.setAttribute("aria-busy", s === "pending" ? "true" : "false");
      drop.innerHTML = s === "pending" ? ICONS.spin : s === "success" ? ICONS.check : ICONS.arrow;
    };
    const api = { btn, getState: () => state, setLabel, setState };
    // Capture phase on document: runs before the button's own onclick, so the droplet
    // merges and locks re-entry before the existing handler runs, and a second press
    // while pending never reaches the handler (no accidental double submit).
    document.addEventListener("click", (e) => {
      if (!btn.contains(e.target)) return;
      if (state !== "idle") { e.preventDefault(); e.stopPropagation(); return; }
      if (btn.disabled) return;
      const pressSheet = btn.closest(".sheet");
      setState("pending");
      setLabel(pendingLabel);
      GF.haptic && GF.haptic(6);
      setTimeout(() => {
        if (state !== "pending") return;
        const gone = !document.contains(btn);
        const sheet = pressSheet && pressSheet.isConnected ? pressSheet : btn.closest(".sheet");
        const errEl = sheet ? sheet.querySelector(".errbox:not([hidden])") : null;
        const hasErr = !!(errEl && errEl.textContent.trim());
        if (hasErr) {
          setState("idle");
          btn.dataset.failed = "1";
          if (!gone) { setLabel(errorLabel); return; }
          // The handler redrew the sheet (e.g. Quick Add on validation error), replacing
          // this button. Carry the error state onto its replacement button.
          const nb = sheet ? document.getElementById(btn.id) : null;
          if (nb && nb !== btn && sheet.contains(nb)) {
            const lab = nb.querySelector(".ga-label");
            if (lab) {
              lab.textContent = errorLabel;
              if (!reducedMotion()) { lab.classList.remove("ga-swap"); void lab.offsetWidth; lab.classList.add("ga-swap"); }
            }
            nb.dataset.failed = "1";
          }
          return;
        }
        if (gone && sheet && sheet.contains(document.getElementById(btn.id) || document.body)) {
          const warnEl = sheet.querySelector(".warnbox");
          if (warnEl && warnEl.textContent.trim()) { setState("idle"); return; }
        }
        delete btn.dataset.failed;
        setState("success");
        setLabel(successLabel);
        setTimeout(() => {
          if (state === "success" && document.contains(btn)) { setState("idle"); setLabel(origLabel); }
        }, resetAfter);
      }, 70);
    }, true);
    return api;
  }

  function enhanceActions(root) {
    root = root || document;
    const found = [];
    $$("button.btn", root).forEach((b) => { if (ACTION_DEFS[b.id] && !b.dataset.gaBound) { glassAction(b); found.push(b); } });
    if (root !== document && root.matches && root.matches("button.btn") && ACTION_DEFS[root.id] && !root.dataset.gaBound) { glassAction(root); found.push(root); }
    return found;
  }

  /* ---------- Glass Date Reel (vanilla adaptation) ---------- */
  const DR = {
    ROW: 36, ANGLE_DEG: 20, RADIUS_ROWS: 3.36, DRAG_PX: 42, FRICTION: 3,
    SPRING: { omega: 17.5, zeta: 1.04 }, WHEEL_SPRING: { omega: 52.5, zeta: 1.18 },
    WHEEL_PX: 60, STRETCH_LIMIT: 3, STRETCH_RESIST: 0.5, VISIBLE_ROWS: 5,
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
  const cmpParts = (a, b) => {
    const ka = [a.y, a.m, a.d, a.h || 0, a.mi || 0], kb = [b.y, b.m, b.d, b.h || 0, b.mi || 0];
    for (let i = 0; i < 5; i++) { if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1; }
    return 0;
  };
  function parseParts(value) {
    if (!value) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(value));
    if (!m) return null;
    const p = { y: +m[1], m: +m[2], d: +m[3], h: m[4] == null ? 0 : +m[4], mi: m[5] == null ? 0 : +m[5] };
    if (p.m < 1 || p.m > 12 || p.d < 1 || p.d > daysInMonth(p.y, p.m) || p.h > 23 || p.mi > 59) return null;
    return p;
  }
  function clampParts(p, lo, hi) {
    let out = { y: p.y, m: p.m, d: p.d, h: p.h || 0, mi: p.mi || 0 };
    out.m = clamp(out.m, 1, 12);
    out.d = clamp(out.d, 1, daysInMonth(out.y, out.m));
    if (lo && cmpParts(out, lo) < 0) out = { ...lo };
    if (hi && cmpParts(out, hi) > 0) out = { ...hi };
    out.d = clamp(out.d, 1, daysInMonth(out.y, out.m));
    return out;
  }
  function formatParts(p, type) {
    const d = pad(p.d), m = pad(p.m);
    return type === "datetime" ? p.y + "-" + m + "-" + d + "T" + pad(p.h || 0) + ":" + pad(p.mi || 0) : p.y + "-" + m + "-" + d;
  }
  function boundsFor(input, type) {
    const now = new Date();
    let lo = { y: now.getFullYear() - 100, m: 1, d: 1, h: 0, mi: 0 };
    let hi = { y: now.getFullYear() + 20, m: 12, d: 31, h: 23, mi: 59 };
    const minP = parseParts(input.getAttribute("min") || "");
    const maxP = parseParts(input.getAttribute("max") || "");
    if (minP) lo = type === "datetime" && !/T/.test(input.getAttribute("min") || "") ? { ...minP, h: 0, mi: 0 } : minP;
    if (maxP) hi = type === "datetime" && !/T/.test(input.getAttribute("max") || "") ? { ...maxP, h: 23, mi: 59 } : maxP;
    return { lo, hi };
  }
  const rubberBand = (d) => (DR.STRETCH_LIMIT * DR.STRETCH_RESIST * d) / (DR.STRETCH_LIMIT + DR.STRETCH_RESIST * d);
  const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };

  function openDateReel(input, opts) {
    opts = opts || {};
    if (!input || document.querySelector(".dr-picker")) return null;
    const type = input.type === "datetime-local" ? "datetime" : "date";
    const { lo, hi } = boundsFor(input, type);
    const nowD = new Date();
    const nowParts = { y: nowD.getFullYear(), m: nowD.getMonth() + 1, d: nowD.getDate(), h: nowD.getHours(), mi: nowD.getMinutes() };
    let parts = clampParts(parseParts(input.value) || nowParts, lo, hi);
    const CENTER = DR.ROW * Math.floor(DR.VISIBLE_ROWS / 2);
    let cols = [];
    let alive = true;
    let rafId = null, lastT = 0;

    const fmtVal = (key, v) => key === "month" ? MONTHS[v - 1] : key === "hour" || key === "minute" ? pad(v) : String(v);
    const idxOf = (col, p) => {
      const want = col.key === "day" ? p.d : col.key === "month" ? p.m : col.key === "year" ? p.y : col.key === "hour" ? p.h : p.mi;
      const i = col.values.indexOf(want);
      return i >= 0 ? i : clamp(col.values.length - 1, 0, Math.max(0, col.values.length - 1));
    };
    function buildItems(col) {
      col.track.innerHTML = "";
      col.values.forEach((v, i) => {
        const el = document.createElement("div");
        el.className = "dr-item";
        el.textContent = fmtVal(col.key, v);
        el.style.top = i * DR.ROW + "px";
        el.dataset.value = v;
        col.track.appendChild(el);
      });
    }
    function apply(col) {
      col.track.style.transform = "translate3d(0," + (CENTER - col.pos * DR.ROW) + "px,0)";
      const items = col.track.children;
      for (let i = 0; i < items.length; i++) {
        const o = i - col.pos;
        const a = clamp(o, -DR.RADIUS_ROWS, DR.RADIUS_ROWS) * DR.ANGLE_DEG;
        items[i].style.transform = "rotateX(" + a.toFixed(2) + "deg)";
        const c = Math.cos(clamp(o / DR.RADIUS_ROWS, -1, 1) * Math.PI / 2);
        items[i].style.opacity = Math.pow(Math.max(0, c), 1.5).toFixed(3);
      }
      const near = clamp(Math.round(col.pos), 0, col.values.length - 1);
      col.el.setAttribute("aria-valuenow", String(col.values[near]));
      col.el.setAttribute("aria-valuetext", fmtVal(col.key, col.values[near]));
    }
    function collectParts() {
      const p = { ...parts };
      cols.forEach((col) => {
        const v = col.values[clamp(Math.round(col.pos), 0, col.values.length - 1)];
        if (col.key === "day") p.d = v;
        else if (col.key === "month") p.m = v;
        else if (col.key === "year") p.y = v;
        else if (col.key === "hour") p.h = v;
        else if (col.key === "minute") p.mi = v;
      });
      return clampParts(p, lo, hi);
    }
    function updateSummary() {
      const s = $("#dr-summary");
      if (!s) return;
      try {
        const dt = GF.D ? GF.D.parse(formatParts(parts, type)) : null;
        let text = dt ? dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : formatParts(parts, type);
        if (type === "datetime") text += " · " + pad(parts.h) + ":" + pad(parts.mi);
        s.textContent = text;
      } catch (e) { s.textContent = formatParts(parts, type); }
    }
    function syncFromReels(changedKey) {
      parts = collectParts();
      const dayCol = cols.find((c) => c.key === "day");
      if (dayCol && (changedKey === "month" || changedKey === "year")) {
        dayCol.values = range(1, daysInMonth(parts.y, parts.m));
        buildItems(dayCol);
      }
      cols.forEach((col) => { col.pos = idxOf(col, parts); col.vel = 0; if (col.mode !== "drag") col.mode = "idle"; apply(col); });
      updateSummary();
    }
    function schedule() {
      if (rafId != null || !alive) return;
      const loop = (t) => {
        rafId = null;
        const dt = clamp(lastT ? (t - lastT) / 1000 : 0.016, 0.001, 0.033);
        lastT = t;
        let active = false;
        cols.forEach((col) => {
          if (col.mode === "spring" || col.mode === "wheel") {
            const sp = col.mode === "wheel" ? DR.WHEEL_SPRING : DR.SPRING;
            const acc = -sp.omega * sp.omega * (col.pos - col.target) - 2 * sp.zeta * sp.omega * col.vel;
            col.vel += acc * dt;
            col.pos += col.vel * dt;
            if (Math.abs(col.pos - col.target) < 0.01 && Math.abs(col.vel) < 0.08) {
              col.pos = col.target; col.vel = 0;
              const wasWheel = col.mode === "wheel";
              col.mode = "idle";
              if (!wasWheel) syncFromReels(col.key);
            } else active = true;
          } else if (col.mode === "glide") {
            col.vel *= Math.exp(-DR.FRICTION * dt);
            col.pos += col.vel * dt;
            const maxI = col.values.length - 1;
            const wrapped = col.key === "month" || col.key === "hour" || col.key === "minute";
            if (wrapped) {
              const n = col.values.length;
              col.pos = ((col.pos % n) + n) % n;
              if (Math.abs(col.vel) < 0.6) { col.target = clamp(Math.round(col.pos), 0, maxI); col.mode = "spring"; }
            } else if (col.pos < 0 || col.pos > maxI || Math.abs(col.vel) < 0.6) {
              col.target = clamp(Math.round(col.pos), 0, maxI);
              col.mode = "spring";
            }
            active = true;
          }
          apply(col);
        });
        if (active && alive) rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }
    function settle(col, target) {
      target = clamp(Math.round(target), 0, col.values.length - 1);
      if (reducedMotion()) {
        col.pos = target; col.vel = 0; col.mode = "idle";
        apply(col); syncFromReels(col.key);
        return;
      }
      col.target = target; col.mode = "spring";
      schedule();
    }
    function attachWheel(col) {
      const el = col.el;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        col.mode = "drag"; col.vel = 0;
        col.drag = { y0: e.clientY, pos0: col.pos, samples: [{ t: Date.now(), y: e.clientY }], moved: 0, id: e.pointerId };
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        el.classList.add("dr-dragging");
      });
      el.addEventListener("pointermove", (e) => {
        const drag = col.drag;
        if (!drag || (drag.id != null && e.pointerId != null && drag.id !== e.pointerId)) return;
        drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0));
        drag.samples.push({ t: Date.now(), y: e.clientY });
        if (drag.samples.length > 8) drag.samples.shift();
        const raw = drag.pos0 - (e.clientY - drag.y0) / DR.DRAG_PX;
        const last = col.values.length - 1;
        col.pos = col.key === "month" || col.key === "hour" || col.key === "minute" ? raw : raw < 0 ? -rubberBand(-raw) : raw > last ? last + rubberBand(raw - last) : raw;
        const wrapped = col.key === "month" || col.key === "hour" || col.key === "minute";
        if (wrapped) {
          const n = col.values.length;
          col.pos = ((col.pos % n) + n) % n;
          // keep dragging smoothly past the wrap by rebasing the anchor
          drag.pos0 = col.pos; drag.y0 = e.clientY;
        }
        apply(col);
      });
      const endDrag = (e) => {
        const drag = col.drag;
        if (!drag) return;
        col.drag = null;
        el.classList.remove("dr-dragging");
        const last = col.values.length - 1;
        if (drag.moved < 4 && e.type === "pointerup") {
          try {
            const r = el.getBoundingClientRect();
            if (r.height > 0) {
              const rows = (r.top + r.height / 2 - e.clientY) / DR.ROW;
              settle(col, clamp(col.pos + rows, 0, last));
              return;
            }
          } catch (err) {}
          settle(col, col.pos);
          return;
        }
        if (col.pos < 0 || col.pos > last) { settle(col, clamp(col.pos, 0, last)); return; }
        const now = Date.now();
        const recent = drag.samples.filter((s) => now - s.t < 90);
        let v = 0;
        if (recent.length > 1) {
          const a = recent[0], b = recent[recent.length - 1];
          // Ignore sub-frame synthetic bursts: a real flick spans tens of ms.
          if (b.t - a.t >= 30) v = clamp(-(b.y - a.y) / ((b.t - a.t) / 1000) / DR.DRAG_PX, -15, 15);
        }
        if (Math.abs(v) > 0.8 && !reducedMotion()) {
          col.vel = v; col.mode = "glide"; schedule();
        } else settle(col, col.pos);
      };
      el.addEventListener("pointerup", endDrag);
      el.addEventListener("pointercancel", endDrag);
      el.addEventListener("wheel", (e) => {
        e.preventDefault();
        const last = col.values.length - 1;
        if (col.mode !== "wheel") { col.wheelTarget = clamp(col.pos, 0, last); col.mode = "wheel"; col.target = col.wheelTarget; }
        col.wheelTarget = clamp(col.wheelTarget + e.deltaY / DR.WHEEL_PX, 0, last);
        col.target = col.wheelTarget;
        schedule();
        clearTimeout(col.wheelTimer);
        col.wheelTimer = setTimeout(() => { if (col.mode === "wheel") settle(col, col.wheelTarget); }, 160);
      }, { passive: false });
      el.addEventListener("keydown", (e) => {
        const last = col.values.length - 1;
        const cur = clamp(Math.round(col.pos), 0, last);
        let target = null;
        if (e.key === "ArrowUp" || e.key === "ArrowRight") target = cur + 1;
        else if (e.key === "ArrowDown" || e.key === "ArrowLeft") target = cur - 1;
        else if (e.key === "PageUp") target = cur + 10;
        else if (e.key === "PageDown") target = cur - 10;
        else if (e.key === "Home") target = 0;
        else if (e.key === "End") target = last;
        else if (e.key === "Enter") { e.preventDefault(); const c = $("#dr-confirm"); c && c.click(); return; }
        else return;
        e.preventDefault();
        settle(col, target);
      });
    }

    const labelText = opts.title || ((input.closest(".field") || {}).querySelector ? (input.closest(".field").querySelector("span") || {}).textContent : "") || "Choose date";
    const specs = [
      { key: "day", label: "Day", values: range(1, daysInMonth(parts.y, parts.m)), flex: 0.7 },
      { key: "month", label: "Month", values: range(1, 12), flex: 1 },
      { key: "year", label: "Year", values: range(lo.y, hi.y), flex: 1.15 },
    ];
    if (type === "datetime") specs.push({ key: "hour", label: "Hour", values: range(0, 23), flex: 0.8 }, { key: "minute", label: "Minute", values: range(0, 59), flex: 0.8 });

    const sheetEl = GF.sheet({
      title: labelText.trim() || "Choose date",
      body:
        '<div class="dr-picker">' +
        '<div class="dr-summary" id="dr-summary" aria-live="polite"></div>' +
        '<div class="dr-labels" id="dr-labels" aria-hidden="true"></div>' +
        '<div class="dr-reels" id="dr-reels"><div class="dr-band" aria-hidden="true"></div></div>' +
        '<div class="dr-manual" id="dr-manual-wrap" hidden><label class="field"><span>' + (type === "datetime" ? "Date and time" : "Date") + '</span><input class="input dr-manual-input" id="dr-manual" type="' + (type === "datetime" ? "datetime-local" : "date") + '" value="' + GF.esc(input.value || formatParts(parts, type)) + '"></label><p class="tiny muted" id="dr-err" role="alert"></p></div>' +
        '<div class="grid2 dr-actions"><button type="button" class="btn" id="dr-cancel">Cancel</button><button type="button" class="btn primary" id="dr-confirm">Confirm date</button></div>' +
        '<button type="button" class="btn sm dr-toggle" id="dr-toggle">Type exact date instead</button>' +
        '</div>',
      mount(el) {
        const reelsEl = $("#dr-reels", el), labelsEl = $("#dr-labels", el);
        specs.forEach((spec, i) => {
          const lab = document.createElement("span");
          lab.textContent = spec.label;
          lab.style.flex = spec.flex + " 0 0";
          labelsEl.appendChild(lab);
          const wheel = document.createElement("div");
          wheel.className = "dr-wheel";
          wheel.style.flex = spec.flex + " 0 0";
          wheel.setAttribute("role", "spinbutton");
          wheel.setAttribute("tabindex", "0");
          wheel.setAttribute("aria-label", spec.label);
          if (i === 0) wheel.setAttribute("autofocus", "");
          const track = document.createElement("div");
          track.className = "dr-track";
          wheel.appendChild(track);
          reelsEl.appendChild(wheel);
          const col = { key: spec.key, label: spec.label, values: spec.values, el: wheel, track, pos: 0, vel: 0, mode: "idle", target: 0, drag: null, wheelTarget: 0, wheelTimer: null };
          col.pos = idxOf(col, parts);
          cols.push(col);
          buildItems(col);
          apply(col);
          attachWheel(col);
        });
        updateSummary();
        setTimeout(() => { const f = $(".dr-wheel", el); f && f.focus({ preventScroll: true }); }, 90);
        let manualMode = false;
        $("#dr-toggle", el).onclick = (e) => {
          manualMode = !manualMode;
          $("#dr-manual-wrap", el).hidden = !manualMode;
          reelsEl.style.display = manualMode ? "none" : "";
          labelsEl.style.display = manualMode ? "none" : "";
          e.currentTarget.textContent = manualMode ? "Use the reels" : "Type exact date instead";
          if (manualMode) { const mi = $("#dr-manual", el); mi.value = formatParts(parts, type); mi.focus(); }
        };
        $("#dr-cancel", el).onclick = () => GF.closeSheet();
        $("#dr-confirm", el).onclick = () => {
          let finalParts = parts;
          if (manualMode) {
            const mi = $("#dr-manual", el);
            const parsed = parseParts(mi.value);
            if (!parsed) {
              const err = $("#dr-err", el);
              err.textContent = "Enter a valid date" + (type === "datetime" ? " and time" : "") + ".";
              el.classList.remove("dr-shake"); void el.offsetWidth; el.classList.add("dr-shake");
              return;
            }
            finalParts = clampParts(parsed, lo, hi);
          } else {
            syncFromReels(null);
            finalParts = parts;
          }
          input.value = formatParts(finalParts, type);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          GF.haptic && GF.haptic(10);
          GF.closeSheet();
        };
      },
      onClose() {
        alive = false;
        cols.forEach((c) => { c.mode = "idle"; clearTimeout(c.wheelTimer); });
        if (rafId != null) { try { cancelAnimationFrame(rafId); } catch (e) {} rafId = null; }
      },
    });
    return sheetEl;
  }

  function mountDateReels(root) {
    root = root || document;
    const list = [];
    const each = (inp) => {
      if (!inp || inp.id === "dr-manual") return;
      inp.classList.add("dr-input");
      inp.dataset.dr = "1";
      inp.readOnly = true;
      inp.setAttribute("inputmode", "none");
      list.push(inp);
    };
    if (root.matches && root.matches('input[type="date"], input[type="datetime-local"]')) each(root);
    $$('input[type="date"], input[type="datetime-local"]', root).forEach(each);
    enhanceActions(root);
    return list;
  }

  // Tap/click any date field anywhere in the app (transaction, bills, goals,
  // recurring, filters, investments...) opens the reel. Confirm writes back;
  // cancel/close leaves the field untouched. Dragging a wheel never saves anything.
  document.addEventListener("click", (e) => {
    const inp = e.target.closest ? e.target.closest('input[type="date"], input[type="datetime-local"]') : null;
    if (!inp || inp.id === "dr-manual" || inp.disabled) return;
    if (e.target.closest(".dr-picker")) return;
    e.preventDefault();
    openDateReel(inp);
  }, true);
  document.addEventListener("keydown", (e) => {
    const inp = e.target;
    if (inp && inp.matches && inp.matches('input[type="date"], input[type="datetime-local"]') && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openDateReel(inp);
    }
  });

  function enhance(root) { mountDateReels(root || document); }
  try {
    enhance(document);
    if (document.body && typeof MutationObserver !== "undefined") {
      new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
          if (n.nodeType === 1) enhance(n);
        }
      }).observe(document.body, { childList: true, subtree: true });
    }
  } catch (e) {}

  GF.glassAction = glassAction;
  GF.openDateReel = openDateReel;
  GF.mountDateReels = mountDateReels;
  GF.dateReel = {
    ROW: DR.ROW, DRAG_PX: DR.DRAG_PX, FRICTION: DR.FRICTION, SPRING: DR.SPRING,
    daysInMonth, parseParts, clampParts, formatParts, boundsFor, rubberBand, openDateReel,
  };
})();
