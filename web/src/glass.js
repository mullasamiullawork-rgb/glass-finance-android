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
    // v7.0.62: Save buttons are plain centred text only — no leading tick/check
    // icon (Samiulla, 25 Dec Poco photo of Add transaction "✓ Save").
    // This runs before the save-id mapping so every Save-labelled primary
    // (Save, Save changes, Save anyway, Save budgets/corrections/key, and the
    // edit-mode "Save" on asset/liability/investment/loan/recurring sheets)
    // loses the tick, while Add-mode labels keep their existing mapping below.
    if (low.startsWith("save")) return null;
    if (GLASS_BTN_SAVE_IDS.has(id)) return "check";
    if (id === "ga-save") return "plus";
    if (/(^|-)del($|-)|delete/.test(id) || /(delete|del)$/.test(act) || low === "delete" || low === "remove" || low.startsWith("delete ") || low.startsWith("remove ")) return "trash";
    if (id === "ex-csv" || id === "ex-json" || low.startsWith("download ") || low.startsWith("back up")) return "download";
    if (id === "ex-copy" || low.startsWith("copy ")) return "copy";
    if (id === "imp-confirm" || id === "pb-file" || id === "wl-file" || act === "importpick" || act === "importstatement" || low.startsWith("import ") || low.startsWith("restore ") || low === "restore" || low.includes("choose csv")) return "upload";
    if (low.includes("transfer")) return "transfer";
    if (low === "mark as paid" || low === "paid" || low.startsWith("record ") || low.startsWith("create goal")) return "check";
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
    const isWrapped = (col) => col.key === "month" || col.key === "hour" || col.key === "minute";
    function buildItems(col) {
      col.track.innerHTML = "";
      col._centreEl = null;
      // Wrapped columns (month/hour/minute) get three copies of their rows
      // so crossing the end (Dec to Jan) is seamless: the track jump is
      // invisible because the neighbouring copy shows the same rows.
      const copies = isWrapped(col) ? [-1, 0, 1] : [0];
      const n = col.values.length;
      copies.forEach((copy) => {
        col.values.forEach((v, i) => {
          const el = document.createElement("div");
          el.className = "dr-item";
          el.textContent = fmtVal(col.key, v);
          el.dataset.vi = String(i + copy * n);
          el.style.top = (i + copy * n) * DR.ROW + "px";
          el.dataset.value = v;
          col.track.appendChild(el);
        });
      });
    }
    function apply(col) {
      const tr = "translate3d(0," + (CENTER - col.pos * DR.ROW) + "px,0)";
      if (col.track.style.transform !== tr) col.track.style.transform = tr;
      // Only the rows that can be seen this frame are restyled, and only
      // when their angle/opacity actually changed: restyling every row of
      // a long column (121 years) on each frame made the drum repaint the
      // whole picker and stutter/blink on slower phones.
      const items = col.track.children;
      const near = clamp(Math.round(col.pos), 0, col.values.length - 1);
      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        const vi = Number(el.dataset.vi != null ? el.dataset.vi : i);
        const o = vi - col.pos;
        if (Math.abs(o) > DR.RADIUS_ROWS + 1) {
          if (!el._drHidden) { el._drHidden = true; el._drT = ""; el._drO = "0"; el.style.transform = ""; el.style.opacity = "0"; }
          continue;
        }
        el._drHidden = false;
        const a = clamp(o, -DR.RADIUS_ROWS, DR.RADIUS_ROWS) * DR.ANGLE_DEG;
        const t = "rotateX(" + a.toFixed(2) + "deg)";
        if (el._drT !== t) { el._drT = t; el.style.transform = t; }
        const c = Math.cos(clamp(o / DR.RADIUS_ROWS, -1, 1) * Math.PI / 2);
        const op = Math.pow(Math.max(0, c), 1.5).toFixed(3);
        if (el._drO !== op) { el._drO = op; el.style.opacity = op; }
        if (vi === near && col._centreEl !== el) {
          if (col._centreEl) col._centreEl.classList.remove("dr-centre");
          col._centreEl = el;
          el.classList.add("dr-centre");
        }
      }
      if (col._ariaNow !== near) {
        col._ariaNow = near;
        col.el.setAttribute("aria-valuenow", String(col.values[near]));
        col.el.setAttribute("aria-valuetext", fmtVal(col.key, col.values[near]));
      }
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
        // Only the day column moves here (its row count changed); every
        // other column keeps its own motion untouched.
        dayCol.pos = idxOf(dayCol, parts); dayCol.vel = 0;
        if (dayCol.mode !== "drag") dayCol.mode = "idle";
        apply(dayCol);
      }
      // Columns still gliding/springing/wheeling keep their motion: snapping
      // them to the settled parts here caused the visible jump-back after a
      // flick. Idle columns alone align to the (possibly clamped) parts.
      cols.forEach((col) => {
        if (col !== dayCol && col.mode !== "idle") return;
        const np = idxOf(col, parts);
        if (np !== col.pos) { col.pos = np; col.vel = 0; apply(col); }
      });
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
  const GM = { SIDE_OFFSET: 8, SUB_SIDE_OFFSET: 8, SUB_ALIGN_OFFSET: -6, RADIUS: 24, MIN_WIDTH: 176, OPEN_MS: 450, CLOSE_MS: 300, QUICK_OPEN_MS: 250, QUICK_CLOSE_MS: 200 };
  const GM_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const GM_CHEV = svgIcon('<path d="M9 6l6 6-6 6"/>', "gm-chev-ic");
  let activeGlassMenu = null;
  let menuPopSkip = 0, buriedMenuPops = 0;
  GF.__consumeMenuPopSkip = () => { if (menuPopSkip > 0) { menuPopSkip--; return true; } return false; };
  GF.__consumeBuriedMenuPop = () => { if (buriedMenuPops > 0 && !activeGlassMenu && !(GF.sheetStack && GF.sheetStack.length)) { buriedMenuPops--; return true; } return false; };
  GF.__menuEntryTop = () => !!(activeGlassMenu && activeGlassMenu._entryTop && activeGlassMenu._entryTop());
  GF.__closeMenuForPop = () => { const a = activeGlassMenu; if (!a || !a._entryTop || !a._entryTop()) return false; a.close({ instant: true, focusTrigger: false, _fromPop: true }); return true; };

  function glassMenu(trigger, items, opts) {
    opts = opts || {};
    if (!trigger || !trigger.isConnected) return null;
    if (activeGlassMenu && activeGlassMenu.trigger === trigger) {
      const api0 = activeGlassMenu;
      if (api0._closing) { api0._cancelClose(); return api0; }
      api0.close(); return null;
    }
    if (activeGlassMenu) activeGlassMenu.close({ instant: true, focusTrigger: false, _suppressHistBack: true });
    const quick = opts.tempo === "quick";
    const overCenter = opts.over === "center";
    const openMs = quick ? GM.QUICK_OPEN_MS : GM.OPEN_MS;
    const closeMs = quick ? GM.QUICK_CLOSE_MS : GM.CLOSE_MS;
    let activated = false, menuEntry = false, myEpoch = -1;

    const root = document.createElement("div");
    root.className = "glass-menu";
    if (quick) root.classList.add("gm-quick");
    if (overCenter) root.classList.add("gm-over-center");
    root.dataset.tempo = quick ? "quick" : "";
    root.dataset.over = overCenter ? "center" : "";
    root.setAttribute("role", opts.role || "menu");
    if (opts.className) root.classList.add(opts.className);
    if (opts.role === "dialog") root.tabIndex = -1;
    root.setAttribute("aria-label", opts.label || "Menu");
    const itemsWrap = document.createElement("div");
    itemsWrap.className = "gm-items";
    root.appendChild(itemsWrap);
    const mainLevel = { root, rows: [], isSub: false };
    let sub = null; // {row, level, root}
    let subHoverTimer = null; // hover-intent delay before a submenu closes
    let closing = false, closeTimer = null, openTimer = null, placed = false, cleaned = false;

    const enabledRows = (level) => level.rows.filter((r) => !r.item.disabled);
    function menuMargins() {
      /* v7.0.60: viewport margins are 8px plus the real system safe-area insets
         (--sat/--sab/--sal/--sar), measured on a hidden probe so a menu can never
         settle under the status bar or flush past a screen edge. */
      let saw = { top: 0, bottom: 0, left: 0, right: 0 };
      try {
        const probe = document.createElement("span");
        probe.setAttribute("aria-hidden", "true");
        probe.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;padding-top:var(--sat);padding-bottom:var(--sab);padding-left:var(--sal);padding-right:var(--sar)";
        document.body.appendChild(probe);
        const cs = window.getComputedStyle(probe);
        saw = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0, right: parseFloat(cs.paddingRight) || 0 };
        probe.remove();
      } catch (e) {}
      return { top: 8 + saw.top, bottom: 8 + saw.bottom, left: 8 + saw.left, right: 8 + saw.right };
    }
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
      const mg = menuMargins();
      const vw = window.innerWidth || 412, vh = window.innerHeight || 915;
      const availH = Math.max(120, vh - mg.top - mg.bottom);
      let w = sroot.offsetWidth || 200, h = sroot.offsetHeight || (level.rows.length * 44 + 12);
      if (h > availH) { sroot.style.maxHeight = availH + "px"; h = availH; }
      const rr = row.el.getBoundingClientRect();
      let left = rr.right + GM.SUB_SIDE_OFFSET, side = "right";
      if (left + w > vw - mg.right) { left = rr.left - w - GM.SUB_SIDE_OFFSET; side = "left"; }
      let top = rr.top + GM.SUB_ALIGN_OFFSET;
      left = clamp(left, mg.left, Math.max(mg.left, vw - mg.right - w));
      top = clamp(top, mg.top, Math.max(mg.top, vh - mg.bottom - h));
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
      if (!item || item.disabled || cleaned || closing || activated) return;
      focusRow(row);
      GF.haptic && GF.haptic(6);
      if (item.type === "sub") { openSubmenu(row, { focus: true }); return; }
      if (item.type === "checkbox") {
        item.checked = !item.checked;
        row.el.setAttribute("aria-checked", String(!!item.checked));
        const ind = row.el.querySelector(".gm-ind"); if (ind) ind.style.visibility = item.checked ? "visible" : "hidden";
        if (item.onCheckedChange) item.onCheckedChange(!!item.checked, item);
        if (item.onSelect) item.onSelect(!!item.checked, item);
        if (item.closeOnSelect) { activated = true; closeMenu(); }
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
        activated = true;
        if (item.onValueChange) item.onValueChange(item.value, item);
        if (item.onSelect) item.onSelect(item);
        closeMenu();
        return;
      }
      activated = true;
      if (item.onSelect) item.onSelect(item);
      if (!item.keepOpen) closeMenu();
      else setTimeout(() => { activated = false; }, 400);
    }
    function buildItems(parent, list, level) {
      (list || []).forEach((item) => {
        if (!item) return;
        if (item.type === "separator" || item.separator) {
          const sep = document.createElement("div"); sep.className = "gm-sep"; sep.setAttribute("role", "separator"); parent.appendChild(sep); return;
        }
        if (item.type === "content") {
          // v8.1 GlassPopover: free content inside the same pour-glass surface (no menu row).
          const box = document.createElement("div"); box.className = "gm-content"; box.innerHTML = item.html || ""; parent.appendChild(box); return;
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
        b.style.setProperty("--glass-i", String(level.rows.length));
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
      const mg = menuMargins();
      const vw = window.innerWidth || document.documentElement.clientWidth || 412;
      const vh = window.innerHeight || document.documentElement.clientHeight || 915;
      root.style.maxWidth = "";
      root.style.maxHeight = "";
      const availW = Math.max(120, vw - mg.left - mg.right);
      const availH = Math.max(120, vh - mg.top - mg.bottom);
      let w = root.offsetWidth || GM.MIN_WIDTH;
      let h = root.offsetHeight || (mainLevel.rows.length * 44 + 12);
      if (w > availW) { root.style.maxWidth = availW + "px"; w = availW; }
      if (h > availH) { root.style.maxHeight = availH + "px"; h = availH; }
      /* v7.0.60 placement fix: over="center" now centres the menu on the trigger
         horizontally only. Vertically the menu anchors beside the trigger with an
         8px gap (below by default, above when side:"top" asks for it, flipping to
         whichever side fits) and is clamped inside 8px + safe-inset margins on
         every side, so a tall menu under a top-bar trigger can never be pushed up
         under the status bar or flush into a corner. The FLIP vars below still
         point back at the trigger centre, so it unfolds from / folds into the
         trigger exactly as before. */
      const sideOff = overCenter ? 8 : (typeof opts.sideOffset === "number" ? opts.sideOffset : GM.SIDE_OFFSET);
      const preferAbove = opts.side === "top";
      let above = preferAbove;
      const belowTop = tr.bottom + sideOff;
      const aboveTop = tr.top - sideOff - h;
      let top;
      if (preferAbove) {
        if (aboveTop >= mg.top) { top = aboveTop; above = true; }
        else if (belowTop + h <= vh - mg.bottom) { top = belowTop; above = false; }
        else { top = clamp(aboveTop, mg.top, Math.max(mg.top, vh - mg.bottom - h)); above = true; }
      } else {
        if (belowTop + h <= vh - mg.bottom) { top = belowTop; above = false; }
        else if (aboveTop >= mg.top) { top = aboveTop; above = true; }
        else { top = clamp(belowTop, mg.top, Math.max(mg.top, vh - mg.bottom - h)); above = false; }
      }
      const align = overCenter ? "center" : (opts.align || "start");
      let left = align === "end" ? tr.right - w : align === "center" ? tr.left + (tr.width - w) / 2 : tr.left;
      left = clamp(left, mg.left, Math.max(mg.left, vw - mg.right - w));
      top = clamp(top, mg.top, Math.max(mg.top, vh - mg.bottom - h));
      root.style.left = left + "px"; root.style.top = top + "px";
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
    function cleanup(focusTrigger, o) {
      o = o || {};
      if (cleaned) return; cleaned = true;
      clearTimeout(closeTimer); clearTimeout(openTimer);
      if (menuEntry && !o._fromPop) {
        menuEntry = false;
        if (o._suppressHistBack) buriedMenuPops++;
        else if ((GF.__histEpoch || 0) === myEpoch) { menuPopSkip++; try { history.back(); } catch (e) {} }
        else buriedMenuPops++;
      } else if (o._fromPop) menuEntry = false;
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
      if (o.instant || reducedMotion() || !trigger.isConnected) { cleanup(focusTrigger, o); return; }
      closing = true; api._closing = true;
      closeSubmenu(false);
      root.dataset.state = "closing";
      root.style.pointerEvents = "none";
      closeTimer = setTimeout(() => cleanup(focusTrigger, o), closeMs);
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
      _entryTop() { return menuEntry && (GF.__histEpoch || 0) === myEpoch; },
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
    try { GF.__histEpoch = (GF.__histEpoch || 0) + 1; myEpoch = GF.__histEpoch; history.pushState({ gfMenu: 1 }, "", location.href); menuEntry = true; } catch (e) {}
    root.style.visibility = "hidden";
    document.body.appendChild(root);
    place();
    root.style.visibility = "";
    if (reducedMotion()) root.dataset.state = "open";
    else {
      root.dataset.state = "opening";
      openTimer = setTimeout(() => { if (!cleaned && !closing) root.dataset.state = "open"; }, openMs + 30);
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScrollResize, true);
    window.addEventListener("resize", onScrollResize);
    window.addEventListener("hashchange", onHash);
    if (firstRow(mainLevel)) focusRow(firstRow(mainLevel)); else { try { root.focus({ preventScroll: true }); } catch (e) {} }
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


  function enhance(root) { try { enhanceButtons(root || document); } catch (e) {} mountDateReels(root || document); try { syncSwitches(); } catch (e) {} }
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
  GF.enhanceButtons = enhanceButtons;
  GF.glassBtnIconName = glassBtnIconName;
  GF.openDateReel = openDateReel;
  GF.mountDateReels = mountDateReels;
  GF.dateReel = {
    ROW: DR.ROW, DRAG_PX: DR.DRAG_PX, FRICTION: DR.FRICTION, SPRING: DR.SPRING,
    daysInMonth, parseParts, clampParts, formatParts, boundsFor, rubberBand, openDateReel,
  };
})();
