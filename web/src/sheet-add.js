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
    const dupSrc = !editing && opts.dupId ? GF.store.get("transactions", opts.dupId) : null;
    const lastAcc = live.find((a) => a.id === d.settings.lastAccountId) || live[0];
    const s = editing
      ? { ...editing, amountStr: GF.fromPaise(editing.amount) }
      : dupSrc
        ? { ...dupSrc, id: undefined, dateTime: D.isoDT(new Date()), amountStr: GF.fromPaise(dupSrc.amount), isSample: false }
        : { type: opts.type || "expense", amountStr: "", categoryId: null, accountId: lastAcc.id, toAccountId: null, dateTime: D.isoDT(new Date()), merchant: "", note: "", paymentMethod: pmFor(lastAcc) };
    let dupOk = false, err = "", warn = "";
    let saving = false;
    const catsFor = (kind) => d.categories.filter((c) => c.kind === "both" || c.kind === kind);
    const cats = () => catsFor(s.type);
    const accChips = (key, exclude) => `<div class="chips scroll" data-acc="${key}">${live.map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${s[key] === a.id}" ${exclude === a.id ? 'aria-disabled="true" style="opacity:.4"' : ""}>${GF.accChipHTML(a)} ${esc(a.name)}</button>`).join("")}</div>`;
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

    // v8.1: GlassSlideToConfirm saves (reverses the 7.5 tap-only rule at Sami's v8 spec).
    // v8.2.5: when slide is on it is the only save control here — no tap button underneath.
    // Settings → Appearance → "Slide to save" off returns to the plain tap button alone.
    // Both paths call the same save(), which runs exactly once.
    const slideText = () => dupOk ? "Slide to save anyway" : editing ? "Slide to save changes" : "Slide to save";
    const tapText = () => dupOk ? "Save anyway" : editing ? "Save changes" : "Save";
    let slideApi = null;
    function submitMarkup() {
      const slide = GF.slideSaveOn && GF.slideSaveOn() && GF.slideMarkup;
      // v8.2.5: with slide-to-save on, the slide is the only save control in this sheet (no tap
      // button underneath it). The plain tap Save remains only when the user has turned
      // "Slide to save" off in Settings — the same fallback the v7.5 tap-only sheet used.
      return slide ? GF.slideMarkup("qa-slide", slideText())
        : `<button class="btn primary block" id="qa-save" style="min-height:52px;font-size:17px">${tapText()}</button>`;
    }
    function syncSaveButton(el) {
      const button = $("#qa-save", el);
      if (slideApi) slideApi.setLabel(slideText());
      if (!button) return;
      const text = tapText();
      const labelEl = button.querySelector(".ga-label");
      if (labelEl) labelEl.textContent = text;
      else button.textContent = text;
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
      if (!amount) return;
      amount.textContent = amountLabel(s.amountStr, sign);
      // v8.2.5: keep the amount colour class in step with the selected type (green / red / blue).
      amount.className = "v amt " + (s.type === "income" ? "inc" : s.type === "expense" ? "exp" : "trf");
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
      syncSaveButton(el);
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
          err = "";
          $$("[data-cat]", el).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cat === s.categoryId)));
          updateFeedback(el);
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
      if (saveButton) saveButton.onclick = () => save(el);
      const slideEl = $("#qa-slide", sb);
      slideApi = slideEl && GF.bindSlide ? GF.bindSlide(slideEl, {
        label: slideText(), pendingLabel: "Saving", successLabel: "Saved", errorLabel: "Check the details above",
        onConfirm: () => (saving ? true : save(el, { delay: GF.reducedMotion() ? 0 : 260 })),
      }) : null;
      syncSaveButton(el);
    }
    function save(el, how) {
      if (saving) return false;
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
      if (err || warn) { updateFeedback(el); GF.haptic(30); const b = $(".errbox,.warnbox", el); b && b.scrollIntoView({ block: "center", behavior: "smooth" }); return false; }
      saving = true;
      GF.store.data.settings.lastAccountId = s.accountId;
      const notice = `${editing ? "Updated" : "Saved"} ${s.type} of ${GF.fmt(amount, { force: true })}`;
      const persist = () => {
        GF.store.upsert("transactions", tx);
        GF.haptic(12);
        GF.toast(notice);
        (GF.hooks.afterTxSave || []).forEach((f) => f(tx));
      };
      const delay = how && how.delay;
      if (delay) setTimeout(() => GF.closeAll(persist), delay); else GF.closeAll(persist);
      return true;
    }
    GF.sheet({
      title: editing ? "Edit transaction" : "Add transaction",
      body: "",
      mount(el) {
        el.classList.add("qa-sheet"); // v8.2.5: scopes the ivory/gold Add-transaction theme to this sheet only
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
