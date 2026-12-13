/* Finance Tracker — Quick Add / Edit transaction sheet. */
(function () {
  const GF = window.GF, D = GF.D, esc = GF.esc, $ = GF.$, $$ = GF.$$;
  const TYPES = [["income", "↑ Income"], ["expense", "↓ Expense"], ["transfer", "⇄ Transfer"]];
  const integerAmount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
  const amountLabel = (value, sign) => {
    if (!value) return sign + "₹0";
    const dot = value.indexOf(".");
    const whole = dot < 0 ? value : value.slice(0, dot);
    return sign + "₹" + integerAmount.format(Number(whole || 0)) + (dot < 0 ? "" : value.slice(dot));
  };
  const pmFor = (a) => (!a ? "UPI" : { cash: "Cash", wallet: "UPI", credit: "Credit Card", bank: "UPI", savings: "Net Banking" }[a.type] || "UPI");

  GF.openAdd = (opts = {}) => {
    const d = GF.store.data;
    const live = d.accounts.filter((a) => !a.archived);
    if (!live.length) {
      return GF.sheet({ title: "Add an account first", body: `<p class="muted">Transactions belong to an account, like Cash or your bank.</p><button class="btn primary block" data-act="accountEdit">Add account</button>` });
    }
    const editing = opts.id ? GF.store.get("transactions", opts.id) : null;
    const lastAcc = live.find((a) => a.id === d.settings.lastAccountId) || live[0];
    const s = editing
      ? { ...editing, amountStr: GF.fromPaise(editing.amount) }
      : { type: opts.type || "expense", amountStr: "", categoryId: null, accountId: lastAcc.id, toAccountId: null, dateTime: D.isoDT(new Date()), merchant: "", note: "", paymentMethod: pmFor(lastAcc) };
    let dupOk = false, err = "", warn = "";
    let saving = false;
    const catsFor = (kind) => d.categories.filter((c) => c.kind === "both" || c.kind === kind);
    const cats = () => catsFor(s.type);
    const accChips = (key, exclude) => `<div class="chips scroll" data-acc="${key}">${live.map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${s[key] === a.id}" ${exclude === a.id ? 'aria-disabled="true" style="opacity:.4"' : ""}>${a.icon} ${esc(a.name)}</button>`).join("")}</div>`;
    const merchantLabel = () => s.type === "income" ? "Source" : s.type === "transfer" ? "Description" : "Merchant";
    const merchantPlaceholder = () => s.type === "income" ? "e.g. Allowance" : s.type === "transfer" ? "e.g. ATM withdrawal" : "e.g. Swiggy";
    const recentMerchants = () => GF.recentMerchants ? GF.recentMerchants(s.type) : [];
    function recentMarkup() {
      return recentMerchants().map((r) => `<button type="button" class="chip" data-m="${esc(r.merchant)}" data-c="${r.categoryId || ""}">${esc(r.merchant)}</button>`).join("");
    }
    // v6.9: one persistent skeleton for every type. Category grids (income/expense),
    // the account row and the transfer "To" row are shown/hidden and re-pressed in
    // place, so a type or account tap never rebuilds this blurred subtree (the
    // blank/ghost flash seen on device came from repainting freshly built nodes).
    function typeFields() {
      const catButtons = (kind) => catsFor(kind).map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${s.categoryId === c.id}">${GF.catIcon(c)}<span>${esc(c.name)}</span></button>`).join("");
      const isTransfer = s.type === "transfer";
      return `<div id="qa-catsec"${isTransfer ? " hidden" : ""}><label class="field"><span>Category</span></label><div class="catgrid" data-cat-for="income"${s.type === "income" ? "" : " hidden"}>${catButtons("income")}</div><div class="catgrid" data-cat-for="expense"${s.type === "expense" ? "" : " hidden"}>${catButtons("expense")}</div></div><label class="field"${isTransfer ? "" : ' style="margin-top:12px"'}><span id="qa-acc-label">${isTransfer ? "From" : "Account"}</span></label>${accChips("accountId")}<div id="qa-tosec"${isTransfer ? "" : " hidden"}><label class="field" style="margin-top:12px"><span>To</span></label>${accChips("toAccountId", s.accountId)}</div>`;
    }
    function feedbackMarkup() {
      return `${err ? `<div class="errbox" role="alert">${err}</div>` : ""}${warn ? `<div class="warnbox" role="alert">${warn}</div>` : ""}`;
    }
    const day = s.dateTime.slice(0, 10);

    const slideLabel = () => dupOk ? "Slide to save anyway" : `Slide to save ${s.type}`;
    function submitMarkup() {
      const showSlide = !editing && s.type !== "transfer";
      return `${!editing ? `<div id="qa-slide" class="slide-confirm" role="slider" tabindex="0" aria-label="${slideLabel()}" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Ready to save ${s.type}" aria-describedby="qa-slide-help" data-state="idle" ${showSlide ? "" : "hidden"}>
        <span class="slide-confirm-track" aria-hidden="true"><span class="slide-confirm-fill"></span></span>
        <span class="slide-confirm-label" id="qa-slide-label">${slideLabel()}</span>
        <span class="slide-confirm-status" id="qa-slide-status" aria-live="polite" aria-atomic="true"></span>
        <span class="slide-confirm-thumb" id="qa-slide-thumb" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></span>
      </div><p class="tiny muted slide-confirm-help" id="qa-slide-help" ${showSlide ? "" : "hidden"}>Drag the handle to save, or focus it and use arrow keys; End confirms.</p>` : ""}
        <button class="btn primary block" id="qa-save" style="min-height:52px;font-size:17px" ${showSlide ? "hidden" : ""}>${dupOk ? "Save anyway" : editing ? "Save changes" : "Save"}</button>`;
    }
    function syncConfirmControl(el) {
      const slide = $("#qa-slide", el), help = $("#qa-slide-help", el), button = $("#qa-save", el);
      const showSlide = !!slide && !editing && s.type !== "transfer";
      if (slide) {
        if (!showSlide && slide._resetSlide) slide._resetSlide(true);
        slide.hidden = !showSlide;
        if (help) help.hidden = !showSlide;
        const label = slideLabel();
        slide.setAttribute("aria-label", label);
        const text = $("#qa-slide-label", el); if (text) text.textContent = label;
        if (button) button.hidden = showSlide;
      } else if (button) button.hidden = false;
      if (button) button.textContent = dupOk ? "Save anyway" : editing ? "Save changes" : "Save";
    }
    function body() {
      const sign = s.type === "income" ? ["inc", "+"] : s.type === "expense" ? ["exp", "−"] : ["trf", "⇄ "];
      const today = D.today(), yest = D.addDays(today, -1), cur = s.dateTime.slice(0, 10);
      return `<div class="seg type" role="group" aria-label="Type">${TYPES.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${s.type === v}">${l}</button>`).join("")}</div>
      <div class="amountbox"><div class="v amt ${sign[0]}" id="qa-amt">${amountLabel(s.amountStr, sign[1])}</div></div>
      ${!editing ? `<div class="chips scroll" id="qa-quick" aria-label="Quick amounts" style="margin:-4px 0 10px">${[20, 50, 100, 200, 500, 1000].map((v) => `<button type="button" class="chip" data-q="${v}">₹${v.toLocaleString("en-IN")}</button>`).join("")}</div>` : ""}
      <div class="keypad" role="group" aria-label="Amount keypad">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => `<button type="button" data-k="${k}" aria-label="${k === "⌫" ? "Delete digit" : k === "." ? "Decimal point" : k}">${k}</button>`).join("")}</div>
      <div id="qa-type-fields">${typeFields()}</div>
      <label class="field" style="margin-top:14px"><span>Date and time</span><input class="input" type="datetime-local" id="qa-dt" value="${s.dateTime}" max="${D.isoDT(new Date(Date.now() + 864e5 * 366))}"></label>
      <div class="chips" id="qa-days" style="margin:-4px 0 12px"><button type="button" class="chip" data-day="${today}" aria-pressed="${cur === today}">Today</button><button type="button" class="chip" data-day="${yest}" aria-pressed="${cur === yest}">Yesterday</button></div>
      <label class="field"><span id="qa-merchant-label">${merchantLabel()}</span><input class="input" id="qa-merchant" value="${esc(s.merchant)}" placeholder="${merchantPlaceholder()}" autocomplete="off" maxlength="60"></label>
      <div class="chips scroll" id="qa-recent" aria-label="Recent" style="margin:-4px 0 12px" ${recentMerchants().length && !editing ? "" : "hidden"}>${!editing ? recentMarkup() : ""}</div>
      <label class="field"><span>Payment method</span></label><div class="chips" style="margin-bottom:12px" id="qa-pm">${GF.PAYMENT_METHODS.map((p) => `<button type="button" class="chip" data-v="${p}" aria-pressed="${s.paymentMethod === p}">${p}</button>`).join("")}</div>
      <label class="field"><span>Note</span><input class="input" id="qa-note" value="${esc(s.note)}" placeholder="Optional" maxlength="200"></label>
      <div id="qa-feedback" aria-live="polite">${feedbackMarkup()}</div>
      <div id="qa-submit-control">${submitMarkup()}</div>`;
    }
    function readInputs(el) {
      s.dateTime = $("#qa-dt", el).value || s.dateTime;
      s.merchant = $("#qa-merchant", el).value.trim();
      s.note = $("#qa-note", el).value.trim();
    }
    function setAmount(el) {
      const sign = s.type === "income" ? "+" : s.type === "expense" ? "−" : "⇄ ";
      const amount = $("#qa-amt", el);
      if (amount) amount.textContent = amountLabel(s.amountStr, sign);
    }
    function key(k, el) {
      let v = s.amountStr;
      if (k === "⌫" || k === "Backspace") v = v.slice(0, -1);
      else if (k === ".") { if (!v.includes(".")) v = (v || "0") + "."; }
      else if (/^\d$/.test(k)) {
        if (v.includes(".") && v.split(".")[1].length >= 2) return;
        if (!v.includes(".") && v.replace(/^0+/, "").length >= 9) return;
        v = v === "0" ? k : v + k;
      }
      // Digit taps stay on the amount node only: no sheet redraw, glass animation or per-key vibration.
      s.amountStr = v; dupOk = false; setAmount(el);
    }
    function updateFeedback(el) {
      const feedback = $("#qa-feedback", el);
      if (feedback) feedback.innerHTML = feedbackMarkup();
      syncConfirmControl(el);
    }
    function bindTypeFields(el) {
      const fields = $("#qa-type-fields", el);
      if (!fields) return;
      $$("[data-cat]", fields).forEach((b) => (b.onclick = () => {
        readInputs(el); s.categoryId = b.dataset.cat; err = "";
        $$("[data-cat]", fields).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        updateFeedback(el); GF.haptic();
      }));
      $$("[data-acc] .chip", fields).forEach((b) => (b.onclick = () => {
        const k = b.parentElement.dataset.acc;
        if (b.getAttribute("aria-disabled") === "true") return;
        readInputs(el); s[k] = b.dataset.v;
        if (k === "accountId" && s.type !== "transfer") s.paymentMethod = pmFor(GF.acc(s.accountId));
        if (k === "accountId" && s.type === "transfer" && s.toAccountId === s.accountId) s.toAccountId = (live.find((a) => a.id !== s.accountId) || {}).id || null;
        err = "";
        syncTypeFields(el);
        $$("#qa-pm .chip", el).forEach((x) => x.setAttribute("aria-pressed", String(s.paymentMethod === x.dataset.v)));
        updateFeedback(el); GF.haptic();
      }));
    }
    function syncTypeFields(el) {
      const fields = $("#qa-type-fields", el);
      if (!fields) return;
      const isTransfer = s.type === "transfer";
      const catsec = $("#qa-catsec", el);
      if (catsec) catsec.hidden = isTransfer;
      $$("[data-cat-for]", fields).forEach((g) => { g.hidden = g.dataset.catFor !== s.type; });
      const accLabel = $("#qa-acc-label", el);
      if (accLabel) {
        accLabel.textContent = isTransfer ? "From" : "Account";
        const lab = accLabel.closest("label");
        if (lab) lab.style.marginTop = isTransfer ? "" : "12px";
      }
      const tosec = $("#qa-tosec", el);
      if (tosec) tosec.hidden = !isTransfer;
      $$("[data-cat]", fields).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === s.categoryId)));
      $$('[data-acc="accountId"] .chip', fields).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === s.accountId)));
      $$('[data-acc="toAccountId"] .chip', fields).forEach((b) => {
        const disabled = b.dataset.v === s.accountId;
        b.setAttribute("aria-pressed", String(b.dataset.v === s.toAccountId && !disabled));
        if (disabled) { b.setAttribute("aria-disabled", "true"); b.style.opacity = ".4"; }
        else { b.removeAttribute("aria-disabled"); b.style.opacity = ""; }
      });
    }
    function syncTypePresentation(el) {
      $$(".seg.type button", el).forEach((b) => b.setAttribute("aria-pressed", String(s.type === b.dataset.v)));
      const label = $("#qa-merchant-label", el), input = $("#qa-merchant", el), recent = $("#qa-recent", el);
      if (label) label.textContent = merchantLabel();
      if (input) input.placeholder = merchantPlaceholder();
      if (recent) { recent.innerHTML = !editing ? recentMarkup() : ""; recent.hidden = !recent.children.length; }
      setAmount(el);
      updateFeedback(el);
    }
    function syncDayButtons(el) {
      const cur = s.dateTime.slice(0, 10);
      $$("[data-day]", el).forEach((b) => b.setAttribute("aria-pressed", String(cur === b.dataset.day)));
    }
    function bindSlideConfirm(el) {
      const root = $("#qa-slide", el);
      if (!root) return;
      const thumb = $("#qa-slide-thumb", root), status = $("#qa-slide-status", root);
      const reduceMotion = () => GF.reducedMotion && GF.reducedMotion();
      let x = 0, progress = 0, travel = 1, pointer = -1, grab = 0, trail = [], holdFrame = 0, holdStart = 0;
      const geometry = () => {
        const r = root.getBoundingClientRect();
        const w = root.clientWidth || r.width || 320;
        const h = thumb.offsetWidth || 48;
        travel = Math.max(1, w - h - 8);
        return { r, h };
      };
      const paint = (v, animate = false) => {
        const p = Math.max(0, Math.min(1, v));
        const { h } = geometry();
        progress = p; x = p * travel;
        root.classList.toggle("is-dragging", !animate && pointer !== -1);
        root.style.setProperty("--slide-x", `${x.toFixed(2)}px`);
        root.style.setProperty("--slide-progress", p.toFixed(4));
        root.setAttribute("aria-valuenow", String(Math.round(p * 100)));
        if (root.dataset.state === "idle") root.setAttribute("aria-valuetext", `${Math.round(p * 100)}% complete; ${slideLabel().toLowerCase()}`);
        if (thumb) thumb.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
        void h;
      };
      const setState = (name, message = "") => {
        root.dataset.state = name;
        root.setAttribute("aria-disabled", name === "pending" || name === "success" ? "true" : "false");
        root.tabIndex = name === "pending" || name === "success" ? -1 : 0;
        if (status) status.textContent = message;
        root.setAttribute("aria-valuetext", message || `${Math.round(progress * 100)}% complete; ${slideLabel().toLowerCase()}`);
      };
      const reset = (animate = true) => {
        if (holdFrame) cancelAnimationFrame(holdFrame);
        holdFrame = 0; holdStart = 0; pointer = -1; trail = [];
        root.classList.remove("is-dragging");
        setState("idle");
        paint(0, animate);
      };
      const complete = () => {
        if (saving || root.dataset.state !== "idle") return;
        if (editing || s.type === "transfer" || root.hidden) { reset(true); return; }
        pointer = -1; root.classList.remove("is-dragging");
        setState("pending", "Saving…");
        const saved = save(el, true);
        if (!saved) reset(true);
      };
      const point = (e) => {
        const { r } = geometry();
        return Math.max(0, Math.min(travel, e.clientX - r.left - grab));
      };
      root.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || pointer !== -1 || saving || root.dataset.state !== "idle" || !e.target.closest(".slide-confirm-thumb")) return;
        const { r } = geometry();
        pointer = e.pointerId == null ? 1 : e.pointerId;
        grab = e.clientX - (r.left + x);
        trail = [{ x, t: e.timeStamp }];
        root.classList.add("is-dragging");
        try { root.setPointerCapture(pointer); } catch (_) {}
        e.preventDefault();
      });
      root.addEventListener("pointermove", (e) => {
        if (pointer === -1 || (e.pointerId != null && e.pointerId !== pointer) || root.dataset.state !== "idle") return;
        const next = point(e); paint(next / travel);
        trail.push({ x: next, t: e.timeStamp });
        while (trail.length > 2 && e.timeStamp - trail[0].t > 80) trail.shift();
        if (next >= travel) complete();
      });
      const pointerEnd = (e) => {
        if (pointer === -1 || (e.pointerId != null && e.pointerId !== pointer)) return;
        const first = trail[0];
        const speed = first && e.timeStamp > first.t && e.timeStamp - first.t <= 160 ? (x - first.x) / (e.timeStamp - first.t) : 0;
        const shouldComplete = e.type === "pointerup" && (progress >= 0.9 || (progress >= 0.5 && speed >= 0.6));
        pointer = -1; root.classList.remove("is-dragging");
        if (shouldComplete) complete(); else reset(true);
      };
      root.addEventListener("pointerup", pointerEnd);
      root.addEventListener("pointercancel", pointerEnd);
      root.addEventListener("keydown", (e) => {
        if (saving || root.dataset.state !== "idle") return;
        if (["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Enter"].includes(e.key)) e.preventDefault();
        if (["ArrowRight", "ArrowUp", "PageUp"].includes(e.key)) { paint(progress + (e.key.startsWith("Page") ? 0.25 : 0.1), true); return; }
        if (["ArrowLeft", "ArrowDown", "PageDown"].includes(e.key)) { paint(progress - (e.key.startsWith("Page") ? 0.25 : 0.1), true); return; }
        if (e.key === "Home") { reset(true); return; }
        if (e.key === "End") { paint(1, true); complete(); return; }
        if ((e.key === " " || e.key === "Enter") && !e.repeat && !holdFrame) {
          holdStart = 0;
          const step = (now) => {
            if (!holdStart) holdStart = now;
            const p = Math.min(1, (now - holdStart) / (reduceMotion() ? 1 : 900));
            paint(p, true);
            if (p >= 1) { holdFrame = 0; complete(); }
            else holdFrame = requestAnimationFrame(step);
          };
          holdFrame = requestAnimationFrame(step);
        }
      });
      root.addEventListener("keyup", (e) => {
        if ((e.key === " " || e.key === "Enter") && holdFrame) {
          cancelAnimationFrame(holdFrame); holdFrame = 0; holdStart = 0;
          if (progress >= 0.9) complete(); else reset(true);
        }
      });
      root.addEventListener("blur", () => {
        if (holdFrame && root.dataset.state === "idle") { cancelAnimationFrame(holdFrame); holdFrame = 0; reset(true); }
      });
      window.addEventListener("resize", () => { if (root.dataset.state === "idle") paint(progress, true); }, { passive: true });
      root._resetSlide = reset;
      root.setAttribute("aria-valuetext", `0% complete; ${slideLabel().toLowerCase()}`);
      paint(0, true);
    }
    function draw(el) {
      const sb = $(".sbody", el), y = sb.scrollTop;
      sb.innerHTML = body();
      sb.scrollTop = y;
      $$(".seg.type button", sb).forEach((b) => (b.onclick = () => {
        readInputs(el); s.type = b.dataset.v; err = warn = ""; dupOk = false;
        if (s.type !== "transfer" && s.categoryId && !cats().some((c) => c.id === s.categoryId)) s.categoryId = null;
        if (s.type === "transfer") { s.categoryId = null; if (!s.toAccountId || s.toAccountId === s.accountId) s.toAccountId = (live.find((a) => a.id !== s.accountId) || {}).id || null; }
        syncTypeFields(el); syncTypePresentation(el); GF.haptic();
      }));
      $$("[data-k]", sb).forEach((b) => (b.onclick = () => key(b.dataset.k, el)));
      $$("#qa-quick [data-q]", sb).forEach((b) => (b.onclick = () => { s.amountStr = b.dataset.q; dupOk = false; setAmount(el); updateFeedback(el); GF.haptic(6); }));
      $$("#qa-recent [data-m]", sb).forEach((b) => (b.onclick = () => {
        readInputs(el); s.merchant = b.dataset.m;
        const input = $("#qa-merchant", el); if (input) input.value = s.merchant;
        if (b.dataset.c && cats().some((c) => c.id === b.dataset.c)) {
          s.categoryId = b.dataset.c;
          $$("[data-cat]", el).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cat === s.categoryId)));
        }
        GF.haptic();
      }));
      bindTypeFields(el);
      syncTypeFields(el);
      $$("[data-day]", sb).forEach((b) => (b.onclick = () => {
        readInputs(el); s.dateTime = b.dataset.day + "T" + (s.dateTime.slice(11, 16) || "12:00");
        const input = $("#qa-dt", el); if (input) input.value = s.dateTime;
        syncDayButtons(el);
      }));
      $$("#qa-pm .chip", sb).forEach((b) => (b.onclick = () => { s.paymentMethod = b.dataset.v; $$("#qa-pm .chip", sb).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
      const saveButton = $("#qa-save", sb);
      if (saveButton) saveButton.onclick = () => save(el, false);
      bindSlideConfirm(el);
      syncConfirmControl(el);
    }
    function save(el, viaSlide = false) {
      if (saving) return false;
      if (viaSlide && (editing || s.type === "transfer")) return false;
      if (!editing && s.type !== "transfer" && !viaSlide) return false;
      readInputs(el);
      const amount = GF.toPaise(s.amountStr);
      err = warn = "";
      if (!amount || amount <= 0) err = "Enter an amount above ₹0.";
      else if (!GF.acc(s.accountId)) err = "Choose an account.";
      else if (s.type !== "transfer" && !s.categoryId) err = "Choose a category.";
      else if (s.type === "transfer" && !s.toAccountId) err = "Choose the account to transfer to.";
      else if (s.type === "transfer" && s.toAccountId === s.accountId) err = "From and To accounts must be different.";
      else if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s.dateTime)) err = "Choose a valid date and time.";
      const tx = {
        id: editing ? editing.id : undefined, type: s.type, amount, accountId: s.accountId,
        toAccountId: s.type === "transfer" ? s.toAccountId : null, categoryId: s.type === "transfer" ? null : s.categoryId,
        dateTime: s.dateTime.slice(0, 16), merchant: s.merchant, note: s.note, paymentMethod: s.paymentMethod,
        isSample: editing ? !!editing.isSample : false, createdAt: editing && editing.createdAt,
        ...(editing ? { source: editing.source, auto: editing.auto, billId: editing.billId, recurringId: editing.recurringId } : {}),
      };
      if (!err && !dupOk) {
        const dup = GF.calc.isDuplicate(GF.store.data, tx);
        if (dup) { warn = `Possible duplicate: a ${GF.fmt(dup.amount, { force: true })} ${dup.type} on the same account and category within 2 minutes (${D.time(dup.dateTime)}).`; dupOk = true; }
      }
      if (err || warn) { updateFeedback(el); if (!viaSlide) GF.haptic(30); const b = $(".errbox,.warnbox", el); b && b.scrollIntoView({ block: "center", behavior: "smooth" }); return false; }
      saving = true;
      GF.store.data.settings.lastAccountId = s.accountId;
      const notice = `${editing ? "Updated" : "Saved"} ${s.type} of ${GF.fmt(amount, { force: true })}`;
      const persist = () => {
        GF.store.upsert("transactions", tx);
        GF.haptic(12);
        GF.toast(notice);
        (GF.hooks.afterTxSave || []).forEach((f) => f(tx));
      };
      if (viaSlide) {
        // The validated completion is the commit point: save exactly once, then show success.
        // Closing is delayed for feedback, but the saved transaction is already durable.
        GF.store.upsert("transactions", tx);
        GF.haptic(12);
        (GF.hooks.afterTxSave || []).forEach((f) => f(tx));
        const slide = $("#qa-slide", el), label = $("#qa-slide-label", el), status = $("#qa-slide-status", el);
        if (slide) { slide.dataset.state = "success"; slide.setAttribute("aria-disabled", "true"); slide.tabIndex = -1; slide.setAttribute("aria-valuenow", "100"); slide.setAttribute("aria-valuetext", "Saved"); }
        if (label) label.textContent = "Saved";
        if (status) status.textContent = "Saved";
        // Do not close a different sheet if the person closes this one and opens another first.
        setTimeout(() => {
          if (slide) { slide.classList.add("is-resetting"); slide.style.setProperty("--slide-x", "0px"); slide.style.setProperty("--slide-progress", "0"); const thumb = $("#qa-slide-thumb", slide); if (thumb) thumb.style.transform = "translate3d(0,0,0)"; }
          const stack = GF.sheetStack || [];
          if (stack.length && stack[stack.length - 1].el === el) GF.closeAll(() => GF.toast(notice));
        }, 520);
        return true;
      }
      GF.closeAll(persist);
      return true;
    }
    GF.sheet({
      title: editing ? "Edit transaction" : "Add transaction",
      body: "",
      mount(el) {
        draw(el);
        el.addEventListener("keydown", (e) => {
          if (e.target.matches("input,textarea")) return;
          if (/^[\d.]$/.test(e.key) || e.key === "Backspace") { e.preventDefault(); key(e.key, el); }
        });
      },
    });
  };
  GF.acts.add = () => GF.openAdd();
})();
