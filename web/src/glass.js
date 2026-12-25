/* Finance Tracker — v6.2 Liquid Glass controls, adapted from bilalgursen/liquid-glass (MIT).
   GlassActionButton behaviour (pending/success/error labels swap out of a blur, re-entry
   locked while pending; plain tap button with no arrow/droplet decoration) and GlassDateReel behaviour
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
    btn.dataset.state = "idle";
    btn.setAttribute("aria-label", origLabel);
    const labelEl = document.createElement("span");
    labelEl.className = "ga-label";
    labelEl.setAttribute("aria-hidden", "true");
    while (btn.firstChild) labelEl.appendChild(btn.firstChild);
    // v7.5: plain centred text only — no arrow droplet, divider or reserved space.
    btn.append(labelEl);
    let state = "idle";
    const setLabelText = (el, text) => {
      const svg = el.querySelector(":scope > svg");
      el.textContent = "";
      if (svg) el.appendChild(svg);
      el.appendChild(document.createTextNode(text));
    };
    const setLabel = (text) => {
      setLabelText(labelEl, text);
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
    };
    const api = { btn, getState: () => state, setLabel, setState };
    // Capture phase on document: runs before the button's own onclick, so re-entry is
    // locked before the existing handler runs, and a second press while pending never
    // reaches the handler (no accidental double submit).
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
              setLabelText(lab, errorLabel);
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

  /* ---------- GlassButton icon-at-start (v7.0.56) ----------
     Upstream GlassButton puts its icon at iconPosition (start for finance actions).
     This app's buttons are authored as .btn in templates, so at enhance time a
     leading icon is added to buttons that have none yet, choosing by id / data-act /
     label. Handlers are untouched (one native click stays); buttons that already
     carry an svg, and cancel-like buttons, are left exactly as authored. */
  const GLASS_BTN_SAVE_IDS = new Set(["qa-save", "ac-save", "ab-s", "be-save", "gl-save", "bl-save", "re-save", "ad-save", "bp-ok", "st-eodhd-save"]);
  const GLASS_BTN_SKIP = /^(cancel|close|back|got it|ok|skip|continue|next|later|clear|reset|manage|replace|keep exploring)\b/;
  function glassBtnIconName(btn) {
    if (!btn || btn.querySelector(":scope > svg") || btn.dataset.glassBtnIcon) return null;
    const label = (btn.textContent || "").trim().replace(/\s+/g, " ");
    const low = label.toLowerCase();
    if (!label || GLASS_BTN_SKIP.test(low)) return null;
    const id = btn.id || "";
    const act = (btn.getAttribute("data-act") || "").toLowerCase();
    if (GLASS_BTN_SAVE_IDS.has(id)) return "check";
    if (id === "ga-save") return "plus";
    if (/(^|-)del($|-)|delete/.test(id) || /(delete|del)$/.test(act) || low === "delete" || low === "remove" || low.startsWith("delete ") || low.startsWith("remove ")) return "trash";
    if (id === "ex-csv" || id === "ex-json" || low.startsWith("download ") || low.startsWith("back up")) return "download";
    if (id === "ex-copy" || low.startsWith("copy ")) return "copy";
    if (id === "imp-confirm" || id === "pb-file" || id === "wl-file" || act === "importpick" || act === "importstatement" || low.startsWith("import ") || low.startsWith("restore ") || low === "restore" || low.includes("choose csv")) return "upload";
    if (low.includes("transfer")) return "transfer";
    if (low.startsWith("save") || low === "mark as paid" || low === "paid" || low.startsWith("record ") || low.startsWith("create goal")) return "check";
    if (low.startsWith("+") || low.startsWith("add ") || low.startsWith("new ") || low === "add" || low === "add money" || low === "add contribution") return "plus";
    if (low.startsWith("edit") || act.endsWith("edit")) return "edit";
    if (low.includes("budget")) return "wallet";
    if (low === "income" || low.startsWith("add income")) return "arrowdown";
    if (low === "expense" || low.startsWith("add expense")) return "arrowup";
    if (low.includes("settings")) return "gear";
    return null;
  }
  function enhanceButtons(root) {
    root = root || document;
    const list = [];
    const each = (btn) => {
      const name = glassBtnIconName(btn);
      if (!name || !GF.icon) return;
      btn.dataset.glassBtnIcon = name;
      btn.insertAdjacentHTML("afterbegin", GF.icon(name));
      list.push(btn);
    };
    try {
      $$("button.btn, a.btn", root).forEach(each);
      if (root !== document && root.matches && root.matches("button.btn, a.btn")) each(root);
    } catch (e) {}
    return list;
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

  /* ---------- Glass Menu + Glass Switch (v6.5, adapted from bilalgursen/liquid-glass MIT) ----------
     GlassMenu: the trigger's glass pours into the menu (direction-aware FLIP from the trigger
     rect, above/below/beside) and flows back into the trigger on close; submenus beside their
     row, checkbox/radio/group items, full keyboard (arrows/Home/End/Escape/typeahead/Enter/
     Space), outside-tap dismissal. Switch: source-derived track/knob scaled to a 28px track,
     pointer drag with the upstream flick rule (0.11 px/ms over 80ms) and lensScale 1.55 swell
     while pressed/dragging/travelling; existing handlers keep saving exactly as before. */
  const GM = { SIDE_OFFSET: 8, SUB_SIDE_OFFSET: 8, SUB_ALIGN_OFFSET: -6, RADIUS: 24, MIN_WIDTH: 176, OPEN_MS: 450, CLOSE_MS: 300 };
  const GM_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const GM_CHEV = svgIcon('<path d="M9 6l6 6-6 6"/>', "gm-chev-ic");
  let activeGlassMenu = null;

  function glassMenu(trigger, items, opts) {
    opts = opts || {};
    if (!trigger || !trigger.isConnected) return null;
    if (activeGlassMenu && activeGlassMenu.trigger === trigger) {
      const api0 = activeGlassMenu;
      if (api0._closing) { api0._cancelClose(); return api0; }
      api0.close(); return null;
    }
    if (activeGlassMenu) activeGlassMenu.close({ instant: true, focusTrigger: false });

    const root = document.createElement("div");
    root.className = "glass-menu";
    root.setAttribute("role", "menu");
    root.setAttribute("aria-label", opts.label || "Menu");
    const itemsWrap = document.createElement("div");
    itemsWrap.className = "gm-items";
    root.appendChild(itemsWrap);
    const mainLevel = { root, rows: [], isSub: false };
    let sub = null; // {row, level, root}
    let subHoverTimer = null; // hover-intent delay before a submenu closes
    let closing = false, closeTimer = null, openTimer = null, placed = false, cleaned = false;

    const enabledRows = (level) => level.rows.filter((r) => !r.item.disabled);
    function highlight(row) {
      [mainLevel, sub && sub.level].forEach((lv) => { if (lv) lv.rows.forEach((r) => { r.el.classList.remove("gm-highlight"); r.el.removeAttribute("data-highlighted"); }); });
      if (row) { row.el.classList.add("gm-highlight"); row.el.setAttribute("data-highlighted", "true"); }
    }
    function focusRow(row, o) {
      if (!row) return;
      o = o || {};
      if (o.suppressSub) row.el._gmSuppressSub = true;
      try { row.el.focus({ preventScroll: true }); } catch (e) { try { row.el.focus(); } catch (e2) {} }
      highlight(row);
    }
    function firstRow(level) { const r = enabledRows(level); return r[0] || null; }
    function cancelSubHover() { if (subHoverTimer) { clearTimeout(subHoverTimer); subHoverTimer = null; } }
    function scheduleSubClose() {
      cancelSubHover();
      subHoverTimer = setTimeout(() => { subHoverTimer = null; closeSubmenu(false); }, 300);
    }
    function closeSubmenu(focusParent) {
      cancelSubHover();
      if (!sub) return;
      const s = sub; sub = null;
      s.row.el.setAttribute("aria-expanded", "false");
      s.row.el.classList.remove("gm-highlight");
      const sroot = s.root;
      if (reducedMotion()) sroot.remove();
      else { sroot.dataset.state = "closing"; sroot.style.pointerEvents = "none"; setTimeout(() => sroot.remove(), 100); }
      if (focusParent) focusRow(s.row, { suppressSub: true });
    }
    function positionSubmenu(row, sroot, level) {
      const w = sroot.offsetWidth || 200, h = sroot.offsetHeight || (level.rows.length * 44 + 12);
      const vw = window.innerWidth || 412, vh = window.innerHeight || 915;
      const rr = row.el.getBoundingClientRect();
      let left = rr.right + GM.SUB_SIDE_OFFSET, side = "right";
      if (left + w > vw - 8) { left = rr.left - w - GM.SUB_SIDE_OFFSET; side = "left"; }
      let top = rr.top + GM.SUB_ALIGN_OFFSET;
      left = clamp(left, 8, Math.max(8, vw - w - 8));
      top = clamp(top, 8, Math.max(8, vh - h - 8));
      sroot.style.left = left + "px"; sroot.style.top = top + "px";
      sroot.dataset.side = side;
    }
    function openSubmenu(row, o) {
      o = o || {};
      if (sub && sub.row === row) { if (o.focus) focusRow(firstRow(sub.level)); return sub; }
      closeSubmenu(false);
      if (!row.item.items || !row.item.items.length) return null;
      const sroot = document.createElement("div");
      sroot.className = "glass-menu glass-submenu";
      sroot.setAttribute("role", "menu");
      sroot.setAttribute("aria-label", row.item.label || "Submenu");
      const swrap = document.createElement("div"); swrap.className = "gm-items"; sroot.appendChild(swrap);
      const level = { root: sroot, rows: [], isSub: true, parentRow: row };
      buildItems(swrap, row.item.items, level);
      document.body.appendChild(sroot);
      positionSubmenu(row, sroot, level);
      row.el.setAttribute("aria-expanded", "true");
      sub = { row, level, root: sroot };
      if (o.focus) focusRow(firstRow(level));
      return sub;
    }
    function activateRow(row) {
      const item = row.item;
      if (!item || item.disabled) return;
      focusRow(row);
      GF.haptic && GF.haptic(6);
      if (item.type === "sub") { openSubmenu(row, { focus: true }); return; }
      if (item.type === "checkbox") {
        item.checked = !item.checked;
        row.el.setAttribute("aria-checked", String(!!item.checked));
        const ind = row.el.querySelector(".gm-ind"); if (ind) ind.style.visibility = item.checked ? "visible" : "hidden";
        if (item.onCheckedChange) item.onCheckedChange(!!item.checked, item);
        if (item.onSelect) item.onSelect(!!item.checked, item);
        if (item.closeOnSelect) closeMenu();
        return;
      }
      if (item.type === "radio") {
        row.level.rows.forEach((r) => {
          if (r.item.type === "radio" && r.item.group === item.group) {
            const on = r === row;
            r.item.checked = on;
            r.el.setAttribute("aria-checked", String(on));
            const ind = r.el.querySelector(".gm-ind"); if (ind) ind.style.visibility = on ? "visible" : "hidden";
          }
        });
        if (item.onValueChange) item.onValueChange(item.value, item);
        if (item.onSelect) item.onSelect(item);
        closeMenu();
        return;
      }
      if (item.onSelect) item.onSelect(item);
      if (!item.keepOpen) closeMenu();
    }
    function buildItems(parent, list, level) {
      (list || []).forEach((item) => {
        if (!item) return;
        if (item.type === "separator" || item.separator) {
          const sep = document.createElement("div"); sep.className = "gm-sep"; sep.setAttribute("role", "separator"); parent.appendChild(sep); return;
        }
        if (item.type === "label") {
          const lab = document.createElement("div"); lab.className = "gm-label"; lab.textContent = item.label || ""; parent.appendChild(lab); return;
        }
        if (item.type === "group") {
          const g = document.createElement("div"); g.setAttribute("role", "group"); if (item.label) g.setAttribute("aria-label", item.label);
          if (item.label) { const lab = document.createElement("div"); lab.className = "gm-label"; lab.textContent = item.label; g.appendChild(lab); }
          parent.appendChild(g); buildItems(g, item.items, level); return;
        }
        const b = document.createElement("button");
        b.type = "button"; b.tabIndex = -1;
        b.className = "gm-row" + (item.danger ? " gm-danger" : "");
        if (item.type === "checkbox") { b.setAttribute("role", "menuitemcheckbox"); b.setAttribute("aria-checked", String(!!item.checked)); }
        else if (item.type === "radio") { b.setAttribute("role", "menuitemradio"); b.setAttribute("aria-checked", String(!!item.checked)); }
        else b.setAttribute("role", "menuitem");
        if (item.type === "sub") { b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false"); }
        if (item.disabled) b.setAttribute("aria-disabled", "true");
        if (item.icon && typeof item.icon === "string" && item.icon.indexOf("<") >= 0) { const s = document.createElement("span"); s.innerHTML = item.icon; s.setAttribute("aria-hidden", "true"); b.appendChild(s); }
        else if (item.icon && GF.icon) { const s = document.createElement("span"); s.innerHTML = GF.icon(item.icon); s.setAttribute("aria-hidden", "true"); b.appendChild(s); }
        const lab = document.createElement("span"); lab.textContent = item.label || ""; b.appendChild(lab);
        if (item.type === "checkbox") { const ind = document.createElement("span"); ind.className = "gm-ind"; ind.setAttribute("aria-hidden", "true"); ind.innerHTML = GM_CHECK; ind.style.visibility = item.checked ? "visible" : "hidden"; b.appendChild(ind); }
        if (item.type === "radio") { const ind = document.createElement("span"); ind.className = "gm-ind"; ind.setAttribute("aria-hidden", "true"); ind.innerHTML = '<span class="gm-dot"></span>'; ind.style.visibility = item.checked ? "visible" : "hidden"; b.appendChild(ind); }
        if (item.shortcut) { const sc = document.createElement("span"); sc.className = "gm-shortcut"; sc.textContent = item.shortcut; b.appendChild(sc); }
        if (item.type === "sub") { const ch = document.createElement("span"); ch.className = "gm-chev"; ch.setAttribute("aria-hidden", "true"); ch.innerHTML = GM_CHEV; b.appendChild(ch); }
        parent.appendChild(b);
        const row = { el: b, item, level };
        level.rows.push(row);
        b.addEventListener("click", () => activateRow(row));
        b.addEventListener("pointerenter", (e) => {
          highlight(row);
          if (item.type === "sub") openSubmenu(row, { focus: false }); // cancels any pending close
          else if (level.isSub) cancelSubHover(); // pointer reached the submenu: keep it open
          else if (sub) scheduleSubClose(); // crossing other rows on the way: give the pointer 300ms
        });
        b.addEventListener("focus", () => { highlight(row); if (item.type === "sub" && !b._gmSuppressSub) openSubmenu(row, { focus: false }); b._gmSuppressSub = false; });
        b.addEventListener("blur", () => { b.classList.remove("gm-highlight"); b.removeAttribute("data-highlighted"); });
      });
    }
    function place() {
      const tr = trigger.getBoundingClientRect();
      const w = root.offsetWidth || GM.MIN_WIDTH;
      const h = root.offsetHeight || (mainLevel.rows.length * 44 + 12);
      const vw = window.innerWidth || document.documentElement.clientWidth || 412;
      const vh = window.innerHeight || document.documentElement.clientHeight || 915;
      let above = opts.side === "top";
      let top;
      if (above) { top = tr.top - GM.SIDE_OFFSET - h; if (top < 8) { above = false; top = tr.bottom + GM.SIDE_OFFSET; } }
      else { top = tr.bottom + GM.SIDE_OFFSET; if (top + h > vh - 8 && tr.top - GM.SIDE_OFFSET - h >= 8) { above = true; top = tr.top - GM.SIDE_OFFSET - h; } }
      const align = opts.align || "start";
      let left = align === "end" ? tr.right - w : align === "center" ? tr.left + (tr.width - w) / 2 : tr.left;
      left = clamp(left, 8, Math.max(8, vw - w - 8));
      top = clamp(top, 8, Math.max(8, vh - h - 8));
      root.style.left = left + "px"; root.style.top = top + "px";
      if (h > vh - 16) root.style.maxHeight = (vh - 16) + "px";
      root.dataset.side = above ? "above" : "below"; root.dataset.align = align;
      if (!placed && !reducedMotion()) {
        const tw = tr.width || 44, th = tr.height || 44;
        const cxT = tr.left + tw / 2, cyT = tr.top + th / 2;
        const sx = clamp(tw / Math.max(1, w), 0.08, 1), sy = clamp(th / Math.max(1, h), 0.08, 1);
        root.style.setProperty("--gm-ox", (cxT - left) + "px");
        root.style.setProperty("--gm-oy", (cyT - top) + "px");
        root.style.setProperty("--gm-dx", (-sx * ((left + w / 2) - cxT)) + "px");
        root.style.setProperty("--gm-dy", (-sy * ((top + h / 2) - cyT)) + "px");
        root.style.setProperty("--gm-sx", String(sx));
        root.style.setProperty("--gm-sy", String(sy));
        let rad = 24; try { rad = parseFloat(getComputedStyle(trigger).borderTopLeftRadius) || 24; } catch (e) {}
        root.style.setProperty("--gm-r0", Math.min(Math.max(rad, GM.RADIUS), 64) + "px");
      }
      placed = true;
    }
    function cleanup(focusTrigger) {
      if (cleaned) return; cleaned = true;
      clearTimeout(closeTimer); clearTimeout(openTimer);
      closeSubmenu(false);
      if (sub) { sub.root.remove(); sub = null; }
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScrollResize, true);
      window.removeEventListener("resize", onScrollResize);
      window.removeEventListener("hashchange", onHash);
      root.remove();
      trigger.removeAttribute("aria-expanded");
      trigger.removeAttribute("aria-haspopup");
      trigger.classList.remove("gm-open");
      if (activeGlassMenu === api) activeGlassMenu = null;
      if (opts.onClose) try { opts.onClose(); } catch (e) {}
      if (focusTrigger && trigger.isConnected) { try { trigger.focus({ preventScroll: true }); } catch (e) { try { trigger.focus(); } catch (e2) {} } }
    }
    function closeMenu(o) {
      if (cleaned || closing) return;
      o = o || {};
      const focusTrigger = o.focusTrigger !== false;
      if (o.instant || reducedMotion() || !trigger.isConnected) { cleanup(focusTrigger); return; }
      closing = true; api._closing = true;
      closeSubmenu(false);
      root.dataset.state = "closing";
      root.style.pointerEvents = "none";
      closeTimer = setTimeout(() => cleanup(focusTrigger), GM.CLOSE_MS);
    }
    function onPointerDown(e) {
      if (cleaned || closing) return;
      const t = e.target;
      if (t === trigger || (trigger.contains && trigger.contains(t)) || root.contains(t) || (sub && sub.root.contains(t))) return;
      closeMenu({ focusTrigger: true });
    }
    function onScrollResize() {
      if (cleaned || closing) return;
      place();
      if (sub) positionSubmenu(sub.row, sub.root, sub.level);
    }
    function onHash() { closeMenu({ instant: true, focusTrigger: false }); }
    function onKeyDown(e) {
      if (cleaned) return;
      const inMenu = root.contains(e.target) || (sub && sub.root.contains(e.target));
      if (e.key === "Escape") {
        if (!inMenu && document.activeElement !== trigger && !(document.activeElement && root.contains(document.activeElement))) return;
        e.preventDefault();
        if (sub) closeSubmenu(true); else closeMenu({ focusTrigger: true });
        return;
      }
      if (closing || !inMenu) return;
      const rowEl = e.target.closest ? e.target.closest(".gm-row") : null;
      const row = rowEl ? [...mainLevel.rows, ...(sub ? sub.level.rows : [])].find((r) => r.el === rowEl) : null;
      if (!row) return;
      const level = row.level, rows = enabledRows(level), idx = rows.indexOf(row);
      const move = (n) => { if (rows.length) focusRow(rows[((n % rows.length) + rows.length) % rows.length]); };
      if (e.key === "ArrowDown") { e.preventDefault(); move(idx + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(idx - 1); }
      else if (e.key === "Home") { e.preventDefault(); move(0); }
      else if (e.key === "End") { e.preventDefault(); move(rows.length - 1); }
      else if (e.key === "ArrowRight") { if (row.item.type === "sub") { e.preventDefault(); openSubmenu(row, { focus: true }); } }
      else if (e.key === "ArrowLeft") { if (level.isSub) { e.preventDefault(); closeSubmenu(true); } }
      else if (e.key === "Tab") { closeMenu({ focusTrigger: false }); }
      else if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toLowerCase();
        for (let i = 1; i <= rows.length; i++) { const cand = rows[(idx + i) % rows.length]; if ((cand.item.label || "").toLowerCase().startsWith(ch)) { e.preventDefault(); focusRow(cand); break; } }
      }
      // Enter/Space activate the focused row button natively (click handler above).
    }
    buildItems(itemsWrap, items, mainLevel);
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "true");
    trigger.classList.add("gm-open");
    const api = {
      trigger, root, close: closeMenu,
      _closing: false,
      _cancelClose() {
        clearTimeout(closeTimer); closing = false; api._closing = false;
        root.dataset.state = "open"; root.style.pointerEvents = "";
        const cur = [...mainLevel.rows].find((r) => r.el === document.activeElement) || firstRow(mainLevel);
        if (cur) focusRow(cur);
      },
      rows: () => mainLevel.rows,
      subRoot: () => (sub ? sub.root : null),
    };
    activeGlassMenu = api;
    root.style.visibility = "hidden";
    document.body.appendChild(root);
    place();
    root.style.visibility = "";
    if (reducedMotion()) root.dataset.state = "open";
    else {
      root.dataset.state = "opening";
      openTimer = setTimeout(() => { if (!cleaned && !closing) root.dataset.state = "open"; }, GM.OPEN_MS + 30);
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScrollResize, true);
    window.addEventListener("resize", onScrollResize);
    window.addEventListener("hashchange", onHash);
    focusRow(firstRow(mainLevel));
    // A programmatic .click() can apply trigger focus AFTER handlers run (JSDOM);
    // real taps focus on pointerdown before click. Re-assert row focus if so.
    try { queueMicrotask(() => { if (!cleaned && !closing && document.activeElement === trigger) focusRow(firstRow(mainLevel)); }); } catch (e) {}
    return api;
  }

  /* ---------- Glass Switch enhancement (drag/flick + aria sync; handlers unchanged) ---------- */
  const SW = { TRACK_W: 137, TRACK_H: 60, KNOB_W: 81, KNOB_H: 51, PAD: 4.5, LENS_SCALE: 1.55, FLICK_SPEED: 0.11, FLICK_WINDOW: 80, DRAG_PX: 3 };
  SW.TRAVEL_UNITS = SW.TRACK_W - SW.KNOB_W - SW.PAD * 2; // 47 design units
  function syncSwitches() {
    try {
      const s = (GF.store && GF.store.data && GF.store.data.settings) || {};
      const idMap = { "st-hap": !!s.haptics, "st-hide": !!s.hideBalances, "st-billrem": !!s.billReminders, "st-budal": s.budgetAlerts !== false };
      Object.keys(idMap).forEach((id) => { const el = document.getElementById(id); if (el && el.classList.contains("toggle")) el.setAttribute("aria-checked", String(idMap[id])); });
      $$(".toggle[data-k]").forEach((el) => { const k = el.dataset.k; if (k) el.setAttribute("aria-checked", String(s[k] !== false)); });
    } catch (e) {}
  }
  function wrapStoreSaveForSwitches() {
    try {
      if (!GF.store || GF.store._swSaveWrapped) return;
      GF.store._swSaveWrapped = true;
      const orig = GF.store.save.bind(GF.store);
      GF.store.save = function () { const r = orig.apply(null, arguments); syncSwitches(); return r; };
    } catch (e) {}
  }
  let swDrag = null, swBound = false;
  function swTravelPx(el) { let w = 64; try { const r = el.getBoundingClientRect(); if (r.width >= 40) w = r.width; } catch (e) {} return w * SW.TRAVEL_UNITS / SW.TRACK_W; }
  function swCleanupDrag(el) {
    if (!el) return;
    el.classList.remove("sw-dragging"); el.classList.remove("sw-pressed");
    el.style.removeProperty("--sw-pos"); el.style.removeProperty("--sw-lens");
  }
  function swSwallowNextClick(el) {
    el._swSwallow = true;
    clearTimeout(el._swSwallowTimer);
    el._swSwallowTimer = setTimeout(() => { delete el._swSwallow; }, 600);
  }
  function bindSwitchDrag() {
    if (swBound) return; swBound = true;
    document.addEventListener("click", (e) => {
      const el = e.target.closest ? e.target.closest(".toggle") : null;
      if (el && el._swSwallow && !el._swFiring) { delete el._swSwallow; clearTimeout(el._swSwallowTimer); e.preventDefault(); e.stopPropagation(); return; }
      if (el && el.isConnected) {
        el.classList.add("sw-travelling");
        setTimeout(() => { try { el.classList.remove("sw-travelling"); } catch (err) {} }, 280);
      }
    }, true);
    document.addEventListener("pointerdown", (e) => {
      const el = e.target.closest ? e.target.closest(".toggle") : null;
      if (!el || el.disabled || swDrag) return;
      if (e.button != null && e.button !== 0) return;
      swDrag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, startPos: el.getAttribute("aria-checked") === "true" ? 1 : 0, moved: false, pos: el.getAttribute("aria-checked") === "true" ? 1 : 0, trail: [{ x: e.clientX, t: Date.now() }] };
      el.classList.add("sw-pressed");
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    document.addEventListener("pointermove", (e) => {
      if (!swDrag || (swDrag.id != null && e.pointerId != null && e.pointerId !== swDrag.id)) return;
      const d = swDrag, el = d.el;
      const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      d.trail.push({ x: e.clientX, t: Date.now() });
      if (d.trail.length > 12) d.trail.shift();
      if (!d.moved && Math.hypot(dx, dy) <= SW.DRAG_PX) return;
      d.moved = true;
      el.classList.add("sw-dragging");
      d.pos = clamp(d.startPos + dx / Math.max(1, swTravelPx(el)), 0, 1);
      el.style.setProperty("--sw-pos", String(d.pos));
      el.style.setProperty("--sw-lens", String(SW.LENS_SCALE));
    });
    document.addEventListener("pointerup", (e) => {
      if (!swDrag || (swDrag.id != null && e.pointerId != null && e.pointerId !== swDrag.id)) return;
      const d = swDrag; swDrag = null;
      const el = d.el;
      swCleanupDrag(el);
      if (!d.moved) return;
      d.trail.push({ x: e.clientX, t: Date.now() });
      const now = Date.now();
      let win = d.trail.filter((s) => now - s.t <= SW.FLICK_WINDOW);
      if (win.length < 2) win = d.trail;
      let vel = 0;
      if (win.length > 1) { const a = win[0], b = win[win.length - 1]; if (b.t > a.t) vel = (b.x - a.x) / (b.t - a.t); }
      const pos = clamp(d.startPos + (e.clientX - d.x0) / Math.max(1, swTravelPx(el)), 0, 1);
      let target;
      if (Math.abs(vel) >= SW.FLICK_SPEED) target = vel > 0 ? 1 : 0;
      else target = pos > 0.5 ? 1 : 0;
      const intended = target === 1, current = el.getAttribute("aria-checked") === "true";
      swSwallowNextClick(el);
      if (intended !== current) {
        el.setAttribute("aria-checked", String(intended));
        el._swFiring = true;
        try { el.click(); } catch (err) {}
        el._swFiring = false;
      }
    });
    document.addEventListener("pointercancel", (e) => {
      if (!swDrag || (swDrag.id != null && e.pointerId != null && e.pointerId !== swDrag.id)) return;
      const d = swDrag; swDrag = null;
      swCleanupDrag(d.el);
      if (d.moved) swSwallowNextClick(d.el);
    });
  }
  try { bindSwitchDrag(); wrapStoreSaveForSwitches(); syncSwitches(); } catch (e) {}

  GF.glassMenu = glassMenu;
  GF.syncSwitches = syncSwitches;
  GF.glassSwitch = { TRACK_W: SW.TRACK_W, TRACK_H: SW.TRACK_H, KNOB_W: SW.KNOB_W, KNOB_H: SW.KNOB_H, TRAVEL_UNITS: SW.TRAVEL_UNITS, LENS_SCALE: SW.LENS_SCALE, FLICK_SPEED: SW.FLICK_SPEED, FLICK_WINDOW: SW.FLICK_WINDOW };
  GF.glassMenuConsts = GM;


  function enhance(root) { try { enhanceButtons(root || document); } catch (e) {} mountDateReels(root || document); try { syncSwitches(); } catch (e) {} try { enhanceTabs(root || document); } catch (e) {} try { animateCounters(root || document); } catch (e) {} }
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


  /* ---------- GlassTabs sliding lens + GlassCounter (v7.0.57) ---------- */
  // Ported from upstream bilalgursen/liquid-glass glass-tabs.tsx + glass-lens.tsx:
  // SPRINGS.slide {omega:14,zeta:0.75} travels the lens, SPRINGS.drag {omega:40,zeta:0.999}
  // follows a finger, SPRINGS.press {omega:16,zeta:0.6} opens the glass, swell TRAVEL_W
  // 0.12 / TRAVEL_H 0.35, HOLD 100ms before glass appears under a press on another option.
  // The upstream React/WebGL2 label-refraction engine cannot run verbatim in this
  // Capacitor WebView; the closest sound equivalent is this frosted DOM lens driven by
  // the same springs and drag laws (never claimed as the WebGL2 effect).
  const GT = { SLIDE: { omega: 14, zeta: 0.75 }, DRAG: { omega: 40, zeta: 0.999 }, PRESS: { omega: 16, zeta: 0.6 }, TRAVEL_W: 0.12, TRAVEL_H: 0.35, HOLD: 100, NARROW: "(max-width: 359px)" };
  const gtStates = new WeakMap();
  const gtClamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function gtStep(sp, target, pr, dt) {
    const d = sp.x - target, omega = pr.omega, zeta = pr.zeta;
    if (zeta > 0.9995) {
      const b = sp.v + omega * d, e = Math.exp(-omega * dt);
      sp.x = target + (d + b * dt) * e;
      sp.v = (sp.v - omega * b * dt) * e;
    } else {
      const wd = omega * Math.sqrt(Math.max(0, 1 - zeta * zeta));
      const b = (sp.v + zeta * omega * d) / wd;
      const e = Math.exp(-zeta * omega * dt);
      const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
      const x = d * cs + b * sn;
      sp.x = target + x * e;
      sp.v = e * wd * (b * cs - d * sn) - zeta * omega * x * e;
    }
    const scale = Math.max(1, Math.abs(target));
    const settled = Math.abs(sp.x - target) < 5e-4 * scale && Math.abs(sp.v) < 0.005 * scale;
    if (settled) { sp.x = target; sp.v = 0; }
    return !settled;
  }
  const gtButtons = (root) => [...root.querySelectorAll(":scope > button")];
  const gtBox = (b) => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
  const gtSelected = (root) => gtButtons(root).find((b) => b.getAttribute("aria-pressed") === "true") || null;
  const gtNearest = (root, px) => {
    let best = null, bd = Infinity;
    gtButtons(root).forEach((b) => { const bx = gtBox(b), c = bx.x + bx.w / 2, d = Math.abs(c - px); if (d < bd) { bd = d; best = b; } });
    return best;
  };
  function gtState(root) {
    let s = gtStates.get(root);
    if (!s) { s = { root, lens: null, sx: { x: 0, v: 0 }, sw: { x: 0, v: 0 }, press: { x: 0, v: 0 }, goal: null, placed: false, apart: false, dragging: false, drag: null, raf: 0, last: 0, suppressUntil: 0 }; gtStates.set(root, s); }
    return s;
  }
  function gtRender(s) {
    if (!s.lens || !s.goal) return;
    const baseW = Math.max(0, s.sw.x), baseH = Math.max(0, s.goal.h);
    const w = baseW * (1 + GT.TRAVEL_W * s.press.x), h = baseH * (1 + GT.TRAVEL_H * s.press.x);
    const x = s.sx.x - (w - baseW) / 2, y = s.goal.y - (h - baseH) / 2;
    s.lens.style.width = w.toFixed(2) + "px";
    s.lens.style.height = h.toFixed(2) + "px";
    s.lens.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    s.lens.style.opacity = s.placed ? "1" : "0";
  }
  function gtFrame(s) {
    const now = performance.now();
    let dt = s.last ? (now - s.last) / 1000 : 0.016;
    s.last = now; dt = gtClamp(dt, 0.001, 0.05);
    const pr = s.dragging ? GT.DRAG : GT.SLIDE;
    let moving = false;
    if (s.goal) moving = gtStep(s.sx, s.goal.x, pr, dt) || gtStep(s.sw, s.goal.w, pr, dt) || moving;
    let pressTarget = (s.apart || s.dragging) ? 1 : 0;
    if (!pressTarget && s.goal && Math.abs(s.sx.x - s.goal.x) > 6) pressTarget = 0.7;
    moving = gtStep(s.press, pressTarget, GT.PRESS, dt) || moving;
    gtRender(s);
    if (moving || s.apart || s.dragging) { s.root.classList.add("gtabs-moving"); s.raf = requestAnimationFrame(() => gtFrame(s)); }
    else { s.raf = 0; s.last = 0; s.root.classList.remove("gtabs-moving"); }
  }
  function gtKick(s) { if (!s.raf) { s.last = 0; s.raf = requestAnimationFrame(() => gtFrame(s)); } }
  function gtSync(root, instant) {
    const s = gtState(root), btn = gtSelected(root);
    if (!btn) { s.placed = false; if (s.lens) s.lens.style.opacity = "0"; return; }
    const box = gtBox(btn);
    if (!box.w) return;
    if (instant || !s.placed || reducedMotion()) {
      if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
      s.goal = box; s.sx.x = box.x; s.sw.x = box.w; s.sx.v = s.sw.v = 0; s.press.x = s.press.v = 0; s.apart = false; s.dragging = false; s.placed = true;
      root.classList.remove("gtabs-moving"); gtRender(s);
      return;
    }
    s.goal = box; gtKick(s);
  }
  const gtNarrow = (typeof window !== "undefined" && window.matchMedia) ? window.matchMedia(GT.NARROW) : { matches: false, addEventListener: () => {} };
  function gtApplySize(root) { root.dataset.size = gtNarrow.matches ? "sm" : "md"; }
  function gtBind(root, s) {
    const pxOf = (e) => { const r = root.getBoundingClientRect(); return e.clientX - r.left + root.scrollLeft; };
    const cleanup = () => {
      if (s.drag && s.drag.timer) clearTimeout(s.drag.timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    const onMove = (e) => {
      const d = s.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x0;
      if (!d.apart && Math.abs(dx) > 6) { d.apart = true; s.apart = true; }
      if (!d.apart) return;
      d.dragged = Math.abs(dx) > 6;
      s.dragging = true;
      const btns = gtButtons(root); if (!btns.length) return;
      const centers = btns.map((b) => { const bx = gtBox(b); return bx.x + bx.w / 2; });
      const near = gtNearest(root, pxOf(e)) || btns[0], nb = gtBox(near);
      const cx = gtClamp(pxOf(e), centers[0], centers[centers.length - 1]);
      s.goal = { x: cx - nb.w / 2, y: nb.y, w: nb.w, h: nb.h };
      gtKick(s);
    };
    const onUp = (e) => {
      const d = s.drag; if (!d || e.pointerId !== d.id) return;
      const wasDragged = d.dragged, pressBtn = d.btn;
      cleanup(); s.drag = null; s.apart = false; s.dragging = false;
      if (wasDragged) {
        const near = gtNearest(root, pxOf(e));
        if (near && near !== pressBtn) { near.click(); s.suppressUntil = Date.now() + 300; }
      }
      gtSync(root, false);
    };
    const onCancel = (e) => {
      const d = s.drag; if (!d || e.pointerId !== d.id) return;
      cleanup(); s.drag = null; s.apart = false; s.dragging = false; gtSync(root, false);
    };
    root.addEventListener("pointerdown", (e) => {
      if (reducedMotion() || s.drag) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const btn = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!btn || !root.contains(btn) || btn.disabled) return;
      const d = { id: e.pointerId, btn, x0: e.clientX, apart: false, dragged: false, timer: 0 };
      s.drag = d;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      d.timer = setTimeout(() => {
        if (s.drag !== d) return;
        d.apart = true; s.apart = true; s.goal = gtBox(d.btn); gtKick(s);
      }, GT.HOLD);
    });
    root.addEventListener("click", (e) => {
      if (s.suppressUntil && Date.now() < s.suppressUntil) { e.stopPropagation(); e.preventDefault(); s.suppressUntil = 0; }
    }, true);
  }
  function enhanceTabs(scope) {
    if (!scope || !scope.querySelectorAll) return;
    const roots = [];
    if (scope.classList && scope.classList.contains("seg")) roots.push(scope);
    scope.querySelectorAll(".seg").forEach((el) => roots.push(el));
    roots.forEach((root) => {
      if (!gtButtons(root).length) return;
      root.classList.add("gtabs");
      let lens = root.querySelector(":scope > .gtab-lens");
      if (!lens) { lens = document.createElement("span"); lens.className = "gtab-lens"; lens.setAttribute("aria-hidden", "true"); root.insertBefore(lens, root.firstChild); }
      const s = gtState(root); s.lens = lens;
      gtApplySize(root);
      if (!root._gtBound) { root._gtBound = true; gtBind(root, s); }
      requestAnimationFrame(() => gtSync(root, !s.placed));
    });
  }
  /* GlassCounter: upstream REEL laws (stepDur 130ms, stagger 90ms, ease [0.35,-0.02,0.43,1]),
     direction follows the value change; ends on the exact formatted value. Real data only. */
  const REEL = { stepDur: 130, stagger: 90, ease: "cubic-bezier(0.35,-0.02,0.43,1)" };
  const gcPrev = new Map();
  const gcFormat = (kind, v) => { const f = GF.fmt ? GF.fmt(v) : String(v); return kind === "inc" ? "+" + f : kind === "exp" ? "\u2212" + f : f; };
  function animateCounters(scope) {
    if (!scope || !scope.querySelectorAll) return;
    const els = [];
    if (scope.matches && scope.matches("[data-gv]")) els.push(scope);
    scope.querySelectorAll("[data-gv]").forEach((el) => els.push(el));
    els.forEach((el) => {
      const key = el.getAttribute("data-gk") || "", val = Number(el.getAttribute("data-gv")), kind = el.getAttribute("data-gfmt") || "";
      if (!isFinite(val)) return;
      const target = gcFormat(kind, val);
      const prev = gcPrev.get(key); gcPrev.set(key, val);
      if (prev == null || prev === val || reducedMotion()) { if (el.textContent !== target) el.textContent = target; return; }
      const fromS = gcFormat(kind, prev);
      const len = Math.max(fromS.length, target.length);
      const a = fromS.padStart(len, " "), b = target.padStart(len, " ");
      const dir = val > prev ? 1 : -1;
      el.setAttribute("aria-label", target);
      el.replaceChildren();
      let col = 0, maxMs = 0;
      for (let i = 0; i < len; i++) {
        const ca = a[i], cb = b[i];
        if (!/\d/.test(cb)) { const sp = document.createElement("span"); sp.textContent = cb; el.appendChild(sp); continue; }
        const pd = /\d/.test(ca) ? +ca : 0, td = +cb;
        let steps = ((td - pd) * dir % 10 + 10) % 10;
        const c = document.createElement("span"); c.className = "gcol";
        const strip = document.createElement("span"); strip.className = "gstrip";
        for (let k = 0; k <= steps; k++) { const dg = document.createElement("span"); dg.textContent = String(((pd + dir * k) % 10 + 10) % 10); strip.appendChild(dg); }
        c.appendChild(strip); el.appendChild(c);
        const dur = Math.max(1, steps) * REEL.stepDur, delay = col * REEL.stagger;
        strip.dataset.dur = String(dur); strip.dataset.delay = String(delay);
        col++; maxMs = Math.max(maxMs, dur + delay);
      }
      void el.offsetHeight;
      el.querySelectorAll(".gstrip").forEach((strip) => {
        const steps = strip.children.length - 1;
        strip.style.transition = `transform ${strip.dataset.dur}ms ${REEL.ease} ${strip.dataset.delay}ms`;
        strip.style.transform = `translateY(${(-steps * 1.2).toFixed(2)}em)`;
      });
      setTimeout(() => { if (el.isConnected) el.textContent = target; }, maxMs + 60);
    });
  }
  try {
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => document.querySelectorAll(".seg.gtabs").forEach((r) => { gtApplySize(r); gtSync(r, true); }));
      if (gtNarrow.addEventListener) gtNarrow.addEventListener("change", () => document.querySelectorAll(".seg.gtabs").forEach((r) => { gtApplySize(r); gtSync(r, true); }));
      if (typeof MutationObserver !== "undefined" && document.body) {
        new MutationObserver((muts) => {
          for (const m of muts) {
            if (m.type !== "attributes") continue;
            const t = m.target, root = t && t.closest ? t.closest(".seg") : null;
            if (root && root.classList.contains("gtabs")) gtSync(root, false);
          }
        }).observe(document.body, { attributes: true, attributeFilter: ["aria-pressed"], subtree: true });
      }
    }
  } catch (e) {}

  GF.glassAction = glassAction;
  GF.enhanceButtons = enhanceButtons;
  GF.glassBtnIconName = glassBtnIconName;
  GF.enhanceTabs = enhanceTabs;
  GF.animateCounters = animateCounters;
  GF.glassTabsConsts = GT;
  GF.reelConsts = REEL;
  GF.openDateReel = openDateReel;
  GF.mountDateReels = mountDateReels;
  GF.dateReel = {
    ROW: DR.ROW, DRAG_PX: DR.DRAG_PX, FRICTION: DR.FRICTION, SPRING: DR.SPRING,
    daysInMonth, parseParts, clampParts, formatParts, boundsFor, rubberBand, openDateReel,
  };
})();
