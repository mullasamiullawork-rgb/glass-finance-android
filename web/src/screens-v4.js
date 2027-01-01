/* Finance Tracker v4 — Net Worth, Investments (Groww CSV import), Loans & EMI, Financial Calendar,
   dashboard integration and Quick Add chooser. No fake prices: manually entered / imported values are labelled. */
(function () {
  const GF = window.GF, D = GF.D, C = GF.calc, esc = GF.esc, $ = GF.$, $$ = GF.$$;
  const money = (p) => GF.fmt(p);
  const num = (p) => GF.fmt(p, { force: true });
  const P = GF.toPaise;

  /* ================= CALC EXTENSIONS (tested, integer paise) ================= */
  if (!GF.effPrice) {
    C.invCurrent = (inv) => {
      if (inv.currentValue != null && inv.currentValue !== 0) return inv.currentValue;
      if (inv.currentPrice != null && inv.qty != null) return Math.round(inv.qty * inv.currentPrice);
      return inv.invested || 0;
    };
    C.invUnrealized = (inv) => C.invCurrent(inv) - (inv.invested || 0);
  }
  C.investStats = (data) => {
    if (GF.portfolioStats) return GF.portfolioStats(data);
    const invs = data.investments || [];
    let invested = 0, current = 0, realized = 0;
    invs.forEach((i) => { invested += i.invested || 0; current += C.invCurrent(i); realized += i.realizedPL || 0; });
    const unrealized = current - invested;
    const pct = invested > 0 ? (unrealized / invested) * 100 : null;
    const sorted = [...invs].sort((a, b) => C.invUnrealized(b) - C.invUnrealized(a));
    const byCat = {};
    invs.forEach((i) => { const k = i.category || "other"; byCat[k] = (byCat[k] || 0) + C.invCurrent(i); });
    return { invested, current, unrealized, realized, totalPL: unrealized + realized, pct, best: sorted[0] || null, worst: sorted[sorted.length - 1] || null, byCat, count: invs.length };
  };
  C.netWorth = (data) => {
    const bal = C.balances(data);
    const accountsTotal = (data.accounts || []).filter((a) => !a.archived).reduce((s, a) => s + (bal[a.id] || 0), 0);
    const assetsTotal = (data.assets || []).reduce((s, a) => s + (a.amount || 0), 0);
    const invTotal = C.investStats(data).current;
    const assets = accountsTotal + assetsTotal + invTotal;
    const liabManual = (data.liabilities || []).reduce((s, l) => s + (l.amount || 0), 0);
    const loansTotal = (data.loans || []).reduce((s, l) => s + (l.remaining != null ? l.remaining : 0), 0);
    const liabilities = liabManual + loansTotal;
    const breakdownA = { Accounts: accountsTotal, Assets: assetsTotal, Investments: invTotal };
    const breakdownL = { Manual: liabManual, Loans: loansTotal };
    return { accountsTotal, assetsTotal, invTotal, assets, liabManual, loansTotal, liabilities, net: assets - liabilities, breakdownA, breakdownL };
  };
  C.emi = (principalPaise, annualRatePct, months) => {
    if (!principalPaise || !months || months <= 0) return 0;
    const r = (annualRatePct || 0) / 100 / 12;
    if (r <= 0) return Math.round(principalPaise / months);
    const p = (principalPaise / 100), f = Math.pow(1 + r, months);
    const e = p * r * f / (f - 1);
    return Math.round(e * 100);
  };
  /** Amortisation schedule. extraMonthly = recurring extra principal added to each EMI (paise).
      oneTime = one extra payment applied at oneTimeAt month index (1-based), paise. Pure math, labelled estimate. */
  C.loanSchedule = (loan, opts = {}) => {
    const principal = loan.principal || 0;
    const rate = loan.rate || 0;
    const months = loan.tenureMonths || 0;
    const emi = loan.emi || C.emi(principal, rate, months);
    const extraMonthly = opts.extraMonthly || 0;
    const oneTime = opts.oneTime || 0;
    const oneTimeAt = opts.oneTimeAt || 0;
    let bal = principal, totalInt = 0, totalPay = 0;
    let date = loan.startDate ? D.parse(loan.startDate) : new Date();
    const rows = [];
    const r = rate / 100 / 12;
    for (let i = 1; i <= Math.max(months || 600, 600) && bal > 0; i++) {
      date = new Date(date.getFullYear(), date.getMonth() + 1, date.getDate());
      const interest = Math.round(bal * r);
      let princ = Math.min(bal, Math.max(0, emi - interest));
      let extra = extraMonthly;
      if (oneTime && i === oneTimeAt) extra += oneTime;
      extra = Math.min(extra, Math.max(0, bal - princ));
      const payInterest = Math.min(interest, Math.max(0, emi - princ + extra));
      const payment = princ + extra + interest;
      bal -= (princ + extra);
      totalInt += interest; totalPay += payment;
      rows.push({ n: i, date: D.iso(date), emi, extra, interest, principal: princ + extra, payment, balance: Math.max(0, bal) });
      if (i >= (months || 600) && bal > 0 && extraMonthly === 0 && !oneTime) break;
      if (rows.length > 1200) break;
    }
    return { rows, emi, totalInterest: totalInt, totalPayment: totalPay };
  };
  /** Early-repayment comparison: original vs revised. Returns savings and new end date. */
  C.prepayCompare = (loan, extraMonthly, oneTime, oneTimeAt) => {
    const orig = C.loanSchedule(loan);
    const rev = C.loanSchedule(loan, { extraMonthly, oneTime, oneTimeAt });
    const last = (s) => s.rows.length ? s.rows[s.rows.length - 1].date : null;
    return {
      orig, rev,
      interestSaved: orig.totalInterest - rev.totalInterest,
      origEnd: last(orig), revEnd: last(rev),
      origCount: orig.rows.length, revCount: rev.rows.length,
    };
  };

  /* Net worth snapshots for history (stored in meta so they survive in every backup). */
  GF.recordNetworthSnapshot = () => {
    const d = GF.store.data; if (!d || !d.meta) return;
    const nw = C.netWorth(d).net;
    const today = D.today();
    d.meta.networthSnapshots = d.meta.networthSnapshots || [];
    const i = d.meta.networthSnapshots.findIndex((s) => s.date === today);
    const entry = { date: today, net: nw };
    if (i >= 0) d.meta.networthSnapshots[i] = entry; else d.meta.networthSnapshots.push(entry);
    d.meta.networthSnapshots.sort((a, b) => (a.date < b.date ? -1 : 1));
    if (d.meta.networthSnapshots.length > 400) d.meta.networthSnapshots = d.meta.networthSnapshots.slice(-400);
  };
  GF.hooks.beforeSave = GF.hooks.beforeSave || [];
  GF.hooks.beforeSave.push(() => { try { GF.recordNetworthSnapshot(); } catch (e) {} });

  /* ================= NAV / MORE / HOME INTEGRATION ================= */
  GF.MORE.unshift(
    ["networth", "💎", "Net Worth", "Assets minus liabilities"],
    ["investments", "📈", "Investments", "Stocks, funds, gold · Groww import"],
    ["loans", "🏠", "Loans & EMIs", "Track and prepay loans"],
    ["calendar", "📅", "Calendar", "Bills, EMIs and deadlines"]
  );
  const prevHomeExtras = GF.homeExtras;
  GF.homeExtras = () => {
    const d = GF.store.data, nw = C.netWorth(d), st = C.investStats(d);
    const loans = (d.loans || []).filter((l) => (l.remaining || 0) > 0);
    const nextEmi = loans.map((l) => ({ l, next: l.nextPaymentDate || l.startDate })).sort((a, b) => (a.next < b.next ? -1 : 1))[0];
    let h = prevHomeExtras ? prevHomeExtras() : "";
    const v4 = `<h2 class="h2">Net worth <a href="#/networth">Details</a></h2>
      <section class="hero glass" style="margin-bottom:4px">
        <div class="lbl">Net worth · assets ${num(nw.assets)} − liabilities ${num(nw.liabilities)}</div>
        <div class="big amt ${nw.net < 0 ? "exp" : ""}">${money(nw.net)}</div>
        <div class="kpis">
          <div class="kpi"><span>Assets</span><b class="amt">${money(nw.assets)}</b></div>
          <div class="kpi"><span>Liabilities</span><b class="amt">${money(nw.liabilities)}</b></div>
          <div class="kpi"><span>Invested</span><b class="amt">${money(st.invested)}</b></div>
        </div>
      </section>
      <h2 class="h2">Portfolio <a href="#/investments">Details</a></h2>
      <a class="card glass row" href="#/investments" style="text-decoration:none;color:inherit">
        <div><div class="small muted">Current value</div><div class="amt" style="font-size:20px;font-weight:700">${money(st.current)}</div></div>
        <div style="text-align:right"><div class="small muted">Profit / loss</div><b class="amt ${st.totalPL < 0 ? "exp" : "inc"}">${st.totalPL < 0 ? "−" : "+"}${money(Math.abs(st.totalPL))}</b><div class="small muted">${st.pct == null ? "" : GF.pct(st.pct)}</div></div>
      </a>
      <h2 class="h2">Loans <a href="#/loans">Manage</a></h2>
      ${loans.length ? `<div class="list glass">${loans.map((l) => `<a class="item" href="#/loan/${l.id}" style="text-decoration:none;color:inherit"><span class="meta"><span class="t">${esc(l.name)}</span><span class="s">EMI ${money(l.emi || 0)} · ${l.nextPaymentDate ? "next " + D.short(l.nextPaymentDate) : ""} · ${l.provider ? esc(l.provider) : ""}</span></span><span class="r amt">${money(l.remaining || 0)}</span></a>`).join("")}</div>` : `<div class="card glass"><p class="muted">No outstanding loans.</p></div>`}
      ${nextEmi ? `<p class="tiny muted">Next EMI: ${esc(nextEmi.l.name)} on ${D.short(nextEmi.next || "")}.</p>` : ""}`;
    return v4 + h;
  };

  /* Quick Add chooser: FAB with no explicit type shows all six kinds (spec §6). Explicit type still opens the original sheet. */
  const origOpenAdd = GF.openAdd;
  GF.openAdd = (opts = {}) => {
    if (opts && (opts.type || opts.id || opts.dupId)) return origOpenAdd(opts); // id/dupId: Edit/Duplicate must reach the form, not the chooser
    GF.sheet({
      title: "Quick add",
      body: `<div class="tiles" style="margin-top:6px">
        <button class="tile glass" data-q="expense"><span class="ti exp">↓</span><span class="tt">Expense</span></button>
        <button class="tile glass" data-q="income"><span class="ti inc">↑</span><span class="tt">Income</span></button>
        <button class="tile glass" data-q="transfer"><span class="ti trf">⇄</span><span class="tt">Transfer</span></button>
        <button class="tile glass" data-q="asset"><span class="ti">💎</span><span class="tt">Asset</span></button>
        <button class="tile glass" data-q="liability"><span class="ti">💳</span><span class="tt">Liability</span></button>
        <button class="tile glass" data-q="investment"><span class="ti">📈</span><span class="tt">Investment</span></button>
        <button class="tile glass" data-q="loan"><span class="ti">🏠</span><span class="tt">Loan</span></button>
      </div>`,
      mount(sh) {
        $$("[data-q]", sh).forEach((b) => (b.onclick = () => {
          const q = b.dataset.q; GF.haptic(10);
          GF.closeAll(() => {
            if (q === "asset") GF.acts.assetEdit({ dataset: {} });
            else if (q === "liability") GF.acts.liabEdit({ dataset: {} });
            else if (q === "investment") GF.acts.invEdit({ dataset: {} });
            else if (q === "loan") GF.acts.loanEdit({ dataset: {} });
            else origOpenAdd({ type: q });
          });
        }));
      }
    });
  };

  /* ================= NET WORTH SCREEN ================= */
  const ASSET_KINDS = [["bank", "🏦 Bank"], ["cash", "💵 Cash"], ["savings", "🐷 Savings"], ["investments", "📈 Investments"], ["gold", "🪙 Gold"], ["other", "💎 Other"]];
  const LIAB_KINDS = [["card", "💳 Credit card"], ["emi", "🏠 EMI"], ["loan", "💸 Loan"], ["other", "🧾 Other"]];
  const hbars = (obj) => {
    const vals = Object.entries(obj); const max = Math.max(1, ...vals.map(([, v]) => v));
    return vals.map(([k, v]) => `<div style="margin:6px 0"><div class="between small"><span>${esc(k)}</span><b class="amt">${num(v)}</b></div><div class="bar" role="progressbar" aria-valuenow="${Math.round((v / max) * 100)}"><i style="width:${Math.max(2, Math.round((v / max) * 100))}%"></i></div></div>`).join("");
  };
  const lineChart = (snaps) => {
    if (!snaps.length) return `<p class="muted small">History builds up as you open the app and change values. Only real totals are shown.</p>`;
    const w = 320, h = 110, pad = 8;
    const vals = snaps.map((s) => s.net);
    const min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
    const pts = snaps.map((s, i) => {
      const x = snaps.length === 1 ? w / 2 : pad + (i / (snaps.length - 1)) * (w - pad * 2);
      const y = h - pad - ((s.net - min) / span) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1), s];
    });
    const path = pts.map((p, i) => (i === 0 ? "M" + p[0] + "," + p[1] : "L" + p[0] + "," + p[1])).join(" ");
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Net worth history"><path d="${path}" fill="none" stroke="var(--income, #16a34a)" stroke-width="3" stroke-linecap="round"/>${pts.filter((_, i) => i % Math.ceil(pts.length / 5) === 0).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--income, #16a34a)"/><text x="${p[0]}" y="${p[1] - 8}" text-anchor="middle" font-size="9" fill="currentColor" opacity=".65">${D.short(p[2].date)}</text>`).join("")}</svg>
      <div class="between tiny muted"><span>Low ${num(min)}</span><span>High ${num(max)}</span><span>${snaps.length} day${snaps.length === 1 ? "" : "s"}</span></div>`;
  };

  GF.screen("networth", {
    tab: "more", title: () => "Net Worth",
    render() {
      const d = GF.store.data, nw = C.netWorth(d);
      const snaps = (d.meta && d.meta.networthSnapshots) || [];
      const assetRows = (d.assets || []).map((a) => `
        <div class="item" style="flex-wrap:wrap;row-gap:8px"><span class="meta"><span class="t">${esc(a.name)}${a.isSample ? '<span class="demo">Demo</span>' : ""}</span><span class="s">${esc((ASSET_KINDS.find((k) => k[0] === a.kind) || [null, "Asset"])[1])}${a.note ? " · " + esc(a.note) : ""}</span></span><span class="r amt">${num(a.amount)}</span>
        <span class="row" style="flex-basis:100%;gap:8px;justify-content:flex-end"><button class="btn sm" data-act="assetEdit" data-id="${a.id}">${GF.icon("edit")} Edit</button><button class="btn sm" data-act="assetDel" data-id="${a.id}">Delete</button></span></div>`).join("");
      const liabRows = (d.liabilities || []).map((l) => `
        <div class="item" style="flex-wrap:wrap;row-gap:8px"><span class="meta"><span class="t">${esc(l.name)}</span><span class="s">${esc((LIAB_KINDS.find((k) => k[0] === l.kind) || [null, "Liability"])[1])}${l.note ? " · " + esc(l.note) : ""}</span></span><span class="r amt exp">${num(l.amount)}</span>
        <span class="row" style="flex-basis:100%;gap:8px;justify-content:flex-end"><button class="btn sm" data-act="liabEdit" data-id="${l.id}">${GF.icon("edit")} Edit</button><button class="btn sm" data-act="liabDel" data-id="${l.id}">Delete</button></span></div>`).join("");
      const accounts = d.accounts.filter((a) => !a.archived);
      const bal = C.balances(d);
      return `${GF.topbar("Net Worth", { back: true })}
        <section class="hero glass"><div class="lbl">Net worth</div><div class="big amt ${nw.net < 0 ? "exp" : ""}">${money(nw.net)}</div>
          <div class="kpis"><div class="kpi"><span>Assets</span><b class="amt">${money(nw.assets)}</b></div><div class="kpi"><span>Liabilities</span><b class="amt">${money(nw.liabilities)}</b></div><div class="kpi"><span>Accounts</span><b class="amt">${money(nw.accountsTotal)}</b></div></div>
          <p class="tiny muted" style="margin-top:8px">Net worth = assets − liabilities. Assets include account balances, assets below and investment values. No estimated market prices are invented.</p></section>
        <h2 class="h2">History</h2><div class="card glass chartbox">${lineChart(snaps)}</div>
        <h2 class="h2">Allocation</h2><div class="card glass"><div class="small muted">Assets</div>${hbars(nw.breakdownA)}<div class="small muted" style="margin-top:10px">Liabilities</div>${hbars(nw.breakdownL)}</div>
        <h2 class="h2">Accounts <a href="#/accounts">Manage</a></h2>
        <div class="list glass">${accounts.map((a) => `<a class="item" href="#/account/${a.id}" style="text-decoration:none;color:inherit">${GF.accTile(a)}<span class="meta"><span class="t">${esc(a.name)}</span>${GF.bankNameForAccount(a) ? `<span class="s">${esc(GF.bankNameForAccount(a))}</span>` : ""}</span><span class="r amt ${bal[a.id] < 0 ? "exp" : ""}">${num(bal[a.id])}</span></a>`).join("")}</div>
        <h2 class="h2">Assets <button class="btn sm primary" data-act="assetEdit" style="float:right">+ Add</button></h2>
        ${d.assets.length ? `<div class="list glass">${assetRows}</div>` : `<div class="empty glass card"><div class="e">💎</div><p>No extra assets yet.</p><p class="small">Add gold, cash held elsewhere, or any other asset.</p><button class="btn primary" data-act="assetEdit">Add asset</button></div>`}
        <h2 class="h2">Liabilities <button class="btn sm primary" data-act="liabEdit" style="float:right">+ Add</button></h2>
        ${d.liabilities.length ? `<div class="list glass">${liabRows}</div>` : `<div class="empty glass card"><div class="e">💳</div><p>No manual liabilities. Loans are tracked in Loans &amp; EMIs.</p><button class="btn primary" data-act="liabEdit">Add liability</button></div>`}`;
    }
  });
  GF.acts.assetEdit = (el) => {
    const ex = el.dataset.id ? GF.store.get("assets", el.dataset.id) : null;
    const s = ex ? { ...ex } : { name: "", kind: "other", amount: 0, note: "" };
    const draw = () => `<label class="field" style="margin-top:4px"><span>Name</span><input class="input" id="a-name" value="${esc(s.name)}" placeholder="e.g. Gold coins" maxlength="40"></label>
      <label class="field"><span>Type</span></label><div class="chips scroll" id="a-kind" style="margin-bottom:10px">${ASSET_KINDS.map(([k, l]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${s.kind === k}">${l}</button>`).join("")}</div>
      <label class="field"><span>Current value (₹)</span><input class="input amt" id="a-amt" inputmode="decimal" value="${s.amount ? GF.fromPaise(s.amount) : ""}"></label>
      <label class="field"><span>Note (optional)</span><input class="input" id="a-note" value="${esc(s.note || "")}" maxlength="60"></label>
      <div class="errbox" id="a-err" hidden></div><button class="btn primary block" id="a-save">${ex ? "Save" : "Add asset"}</button>${ex ? `<button class="btn danger block" id="a-del" style="margin-top:8px">Delete</button>` : ""}`;
    GF.closeAll(() => GF.sheet({ title: ex ? "Edit asset" : "Add asset", body: draw(), mount(sh) {
      $$("[data-v]", sh).forEach((b) => (b.onclick = () => { s.kind = b.dataset.v; $$("[data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
      $("#a-save", sh).onclick = () => {
        s.name = $("#a-name", sh).value.trim(); s.amount = P($("#a-amt", sh).value.replace(/,/g, "")); s.note = $("#a-note", sh).value.trim();
        const e = $("#a-err", sh);
        const err = !s.name ? "Give it a name." : !(s.amount >= 0) || $("#a-amt", sh).value.trim() === "" ? "Enter a value (0 is allowed)." : "";
        if (err) { e.hidden = false; e.textContent = err; return; }
        if (ex) { s.history = s.history || []; s.history.push({ date: D.today(), amount: s.amount }); }
        else s.history = [{ date: D.today(), amount: s.amount }];
        GF.store.upsert("assets", s); GF.closeAll(() => GF.toast("Saved"));
      };
      const dl = $("#a-del", sh); if (dl) dl.onclick = async () => { if (await GF.confirm({ title: "Delete asset?", msg: "This removes the asset and its history.", ok: "Delete", danger: true })) GF.closeAll(() => { GF.store.remove("assets", s.id); GF.toast("Deleted"); }); };
    } }));
  };
  GF.acts.assetDel = async (el) => { if (await GF.confirm({ title: "Delete asset?", msg: "Removes it from net worth.", ok: "Delete", danger: true })) { GF.store.remove("assets", el.dataset.id); GF.toast("Deleted"); } };
  GF.acts.liabEdit = (el) => {
    const ex = el.dataset.id ? GF.store.get("liabilities", el.dataset.id) : null;
    const s = ex ? { ...ex } : { name: "", kind: "card", amount: 0, note: "" };
    const draw = () => `<label class="field" style="margin-top:4px"><span>Name</span><input class="input" id="l-name" value="${esc(s.name)}" placeholder="e.g. HDFC card due" maxlength="40"></label>
      <label class="field"><span>Type</span></label><div class="chips scroll" id="l-kind" style="margin-bottom:10px">${LIAB_KINDS.map(([k, l]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${s.kind === k}">${l}</button>`).join("")}</div>
      <label class="field"><span>Amount owed (₹)</span><input class="input amt" id="l-amt" inputmode="decimal" value="${s.amount ? GF.fromPaise(s.amount) : ""}"></label>
      <label class="field"><span>Note (optional)</span><input class="input" id="l-note" value="${esc(s.note || "")}" maxlength="60"></label>
      <div class="errbox" id="l-err" hidden></div><button class="btn primary block" id="l-save">${ex ? "Save" : "Add liability"}</button>${ex ? `<button class="btn danger block" id="l-del" style="margin-top:8px">Delete</button>` : ""}`;
    GF.closeAll(() => GF.sheet({ title: ex ? "Edit liability" : "Add liability", body: draw(), mount(sh) {
      $$("[data-v]", sh).forEach((b) => (b.onclick = () => { s.kind = b.dataset.v; $$("[data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
      $("#l-save", sh).onclick = () => {
        s.name = $("#l-name", sh).value.trim(); s.amount = P($("#l-amt", sh).value.replace(/,/g, "")); s.note = $("#l-note", sh).value.trim();
        const e = $("#l-err", sh);
        const err = !s.name ? "Give it a name." : !(s.amount > 0) ? "Enter an amount owed." : "";
        if (err) { e.hidden = false; e.textContent = err; return; }
        GF.store.upsert("liabilities", s); GF.closeAll(() => GF.toast("Saved"));
      };
      const dl = $("#l-del", sh); if (dl) dl.onclick = async () => { if (await GF.confirm({ title: "Delete liability?", msg: "Removes it from net worth.", ok: "Delete", danger: true })) GF.closeAll(() => { GF.store.remove("liabilities", s.id); GF.toast("Deleted"); }); };
    } }));
  };
  GF.acts.liabDel = async (el) => { if (await GF.confirm({ title: "Delete liability?", msg: "Removes it from net worth.", ok: "Delete", danger: true })) { GF.store.remove("liabilities", el.dataset.id); GF.toast("Deleted"); } };

  /* ================= INVESTMENTS + CSV IMPORT ================= */
  const INV_CATS = [["stock", "📊 Indian stock"], ["mf", "🧺 Mutual fund"], ["etf", "📦 ETF"], ["gold", "🪙 Gold"], ["other", "💎 Other"]];
  const SRC_LABEL = { manual: "Manually entered", imported: "Imported from CSV", delayed: "Delayed price", unavailable: "Price unavailable" };
  const parseCSV = (text) => {
    const rows = []; let row = [], cell = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; }
      else if (ch === '"') inQ = true;
      else if (ch === ",") { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell.trim()); cell = ""; if (row.length && !(row.length === 1 && row[0] === "")) rows.push(row); row = []; }
      else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows;
  };
  const guessCol = (headers, keys) => {
    const h = headers.map((x) => String(x).toLowerCase().trim());
    for (const k of keys) { const i = h.findIndex((x) => x.includes(k)); if (i >= 0) return i; }
    return -1;
  };
  const detectMapping = (headers) => ({
    name: guessCol(headers, ["symbol", "name", "stock", "scheme", "scrip", "instrument", "security", "asset"]),
    qty: guessCol(headers, ["quantity", "qty", "units", "shares", "holding"]),
    avg: guessCol(headers, ["average", "avg", "purchase price", "buy price", "cost price", "avg. price", "avg_price"]),
    invested: guessCol(headers, ["invested", "invested amount", "total amount", "amount invested", "cost value", "purchase amount"]),
    curPrice: guessCol(headers, ["current price", "ltp", "nav", "market price", "closing", "price"]),
    curValue: guessCol(headers, ["current value", "market value", "ltp value", "current amount", "holdings value"]),
    date: guessCol(headers, ["date", "purchase date", "buy date", "transaction date"]),
    broker: guessCol(headers, ["broker", "platform", "groww", "zerodha", "upstox", "angel"]),
    category: guessCol(headers, ["category", "type", "asset class"]),
  });
  const isDupInv = (cand, existing) => existing.some((e) =>
    String(e.name || "").toLowerCase().trim() === String(cand.name || "").toLowerCase().trim() &&
    Number(e.qty) === Number(cand.qty) && (e.invested || 0) === (cand.invested || 0));

  GF.screen("investments", {
    tab: "more", title: () => "Investments",
    render() {
      const d = GF.store.data, st = C.investStats(d);
      const invs = [...(d.investments || [])].sort((a, b) => C.invUnrealized(b) - C.invUnrealized(a));
      const catRows = INV_CATS.map(([k, l]) => ({ k, l, v: st.byCat[k] || 0 })).filter((x) => x.v > 0);
      const maxCat = Math.max(1, ...catRows.map((x) => x.v));
      const row = (i) => {
        const cur = C.invCurrent(i), un = C.invUnrealized(i);
        const pct = i.invested > 0 ? (un / i.invested) * 100 : null;
        return `<div class="item" style="flex-wrap:wrap;row-gap:8px">${(i.symbol || i.category === "stock" || i.category === "etf") ? GF.stockTile(i.symbol, i.name) : `<span class="cat" style="background:var(--glass-3)">${(INV_CATS.find((c) => c[0] === i.category) || [null, "💎"])[1]}</span>`}
          <span class="meta"><span class="t">${esc(i.name)}</span><span class="s">${esc((INV_CATS.find((c) => c[0] === i.category) || [null, "Other"])[1].replace(/^\S+ /, ""))} · ${i.qty ?? "—"} units · avg ${i.avgPrice != null ? num(i.avgPrice) : "—"} · ${i.broker ? esc(i.broker) + " · " : ""}${SRC_LABEL[i.priceSource] || "Manually entered"}${i.date ? " · " + D.short(i.date) : ""}</span></span>
          <span style="text-align:right"><b class="amt">${num(cur)}</b><br><span class="small ${un < 0 ? "exp" : "inc"}">${un >= 0 ? "+" : "−"}${num(Math.abs(un))} ${pct == null ? "" : "(" + GF.pct(pct) + ")"}</span></span>
          <span class="row" style="flex-basis:100%;gap:8px;justify-content:flex-end"><button class="btn sm" data-act="invEdit" data-id="${i.id}">${GF.icon("edit")} Edit</button><button class="btn sm" data-act="invDel" data-id="${i.id}">Delete</button></span></div>`;
      };
      return `${GF.topbar("Investments", { back: true, right: `<button class="iconbtn glass" data-act="invEdit" aria-label="Add investment">${GF.icon("plus")}</button>` })}
        <section class="hero glass"><div class="lbl">Portfolio</div>
          <div class="kpis"><div class="kpi"><span>Invested</span><b class="amt">${money(st.invested)}</b></div><div class="kpi"><span>Current value</span><b class="amt">${money(st.current)}</b></div><div class="kpi"><span>Profit / loss</span><b class="amt ${st.totalPL < 0 ? "exp" : "inc"}">${st.totalPL < 0 ? "−" : "+"}${money(Math.abs(st.totalPL))}</b></div></div>
          <div class="between small muted" style="margin-top:8px"><span>Overall return ${st.pct == null ? "—" : GF.pct(st.pct)}</span><span>${st.count} holding${st.count === 1 ? "" : "s"}</span></div>
          <p class="tiny muted" style="margin-top:6px">Prices are your own entered or imported values (labelled per holding). No live market prices are invented.</p></section>
        ${st.best ? `<div class="grid2" style="margin-top:12px"><div class="card glass"><div class="small muted">Best performer</div><div class="row" style="gap:8px;align-items:center">${GF.stockTile(st.best.symbol, st.best.name, "sm")}<b>${esc(st.best.name)}</b></div><div class="small ${C.invUnrealized(st.best) < 0 ? "exp" : "inc"}">${C.invUnrealized(st.best) >= 0 ? "+" : "−"}${num(Math.abs(C.invUnrealized(st.best)))}</div></div><div class="card glass"><div class="small muted">Worst performer</div><div class="row" style="gap:8px;align-items:center">${st.worst ? GF.stockTile(st.worst.symbol, st.worst.name, "sm") : ""}<b>${esc(st.worst.name)}</b></div><div class="small ${C.invUnrealized(st.worst) < 0 ? "exp" : "inc"}">${C.invUnrealized(st.worst) >= 0 ? "+" : "−"}${num(Math.abs(C.invUnrealized(st.worst)))}</div></div></div>` : ""}
        ${catRows.length ? `<h2 class="h2">Allocation</h2><div class="card glass">${catRows.map((x) => `<div style="margin:6px 0"><div class="between small"><span>${x.l}</span><b class="amt">${num(x.v)}</b></div><div class="bar"><i style="width:${Math.max(2, Math.round((x.v / maxCat) * 100))}%"></i></div></div>`).join("")}</div>` : ""}
        <h2 class="h2">Holdings <button class="btn sm primary" data-act="invEdit" style="float:right">+ Add</button></h2>
        ${invs.length ? `<div class="list glass">${invs.map(row).join("")}</div>` : `<div class="empty glass card"><div class="e">📈</div><p>No investments yet.</p><p class="small">Add a holding manually, or import a Groww CSV.</p><button class="btn primary" data-act="invEdit">Add investment</button></div>`}
        <div class="card glass" style="margin-top:12px"><p class="small"><b>Groww CSV import</b></p><p class="small muted">Download your holdings / P&amp;L CSV from Groww, then import. We preview every row, flag duplicates and keep your originals.</p><a class="btn block" href="#/import" style="text-decoration:none;text-align:center">Import holdings CSV</a></div>`;
    }
  });
  GF.acts.invEdit = (el) => {
    const ex = el.dataset.id ? GF.store.get("investments", el.dataset.id) : null;
    const s = ex ? { ...ex, mtfMarginEdited: ex.mtfMarginPaid != null, qtyStr: ex.qty != null ? String(ex.qty) : "", avgStr: ex.avgPrice != null ? GF.fromPaise(ex.avgPrice) : "", curStr: ex.currentPrice != null ? GF.fromPaise(ex.currentPrice) : "", curValStr: ex.currentValue != null ? GF.fromPaise(ex.currentValue) : "" }
      : { name: "", category: "stock", qtyStr: "", invested: 0, avgStr: "", curStr: "", curValStr: "", broker: "", date: D.today(), priceSource: "manual", note: "", symbol: "", exchange: "NSE", manualPrice: null, manualAt: null, holdingType: "delivery", mtfMarginPct: null, mtfMarginPaid: null, mtfRatePctPerDay: (GF.store.data.settings.mtfRatePctPerDay != null ? GF.store.data.settings.mtfRatePctPerDay : 0.041), mtfPledgeCharge: (GF.store.data.settings.mtfPledgeCharge != null ? GF.store.data.settings.mtfPledgeCharge : 2000) };
    const draw = () => {
      const invested = P(s.qtyStr && s.avgStr ? String(Number(s.qtyStr) * Number(s.avgStr || 0)) : "0");
      const cur = (s.curStr && s.qtyStr) ? Math.round(Number(s.qtyStr) * P(s.curStr)) : (s.curValStr ? P(s.curValStr) : 0);
      const un = cur - invested;
      const isMtf = s.holdingType === "mtf";
      const mtfAutoPaise = (s.mtfMarginPct != null && s.qtyStr && s.avgStr) ? Math.round(Number(s.qtyStr) * P(s.avgStr) * Number(s.mtfMarginPct) / 100) : 0;
      const mtfMarginDisplay = s.mtfMarginPaid != null ? GF.fromPaise(s.mtfMarginPaid) : (mtfAutoPaise ? GF.fromPaise(mtfAutoPaise) : "");
      return `<label class="field" style="margin-top:4px"><span>Name</span><input class="input" id="i-name" value="${esc(s.name)}" placeholder="e.g. RELIANCE / Nippon India MF" maxlength="50"></label>
      <label class="field"><span>Category</span></label><div class="chips scroll" id="i-cat" style="margin-bottom:10px">${INV_CATS.map(([k, l]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${s.category === k}">${l}</button>`).join("")}</div>
      <label class="field"><span>Holding type</span></label><div class="chips scroll" id="i-htype" style="margin-bottom:4px">${[["delivery", "Delivery"], ["mtf", "MTF"]].map(([k, l]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${(s.holdingType || "delivery") === k}">${l}</button>`).join("")}</div><p class="tiny muted" style="margin:0 0 8px">MTF = Margin Trading Facility. Delivery is the normal way. Choose MTF only when you bought this share with Groww MTF.</p>
      <div id="i-mtf-wrap" ${isMtf ? "" : "hidden"}><div class="card glass" style="margin:8px 0"><p class="tiny muted" style="margin:0 0 8px">Match Groww: open the stock in Groww \u2192 MTF and copy the margin % shown there. Interest is estimated from the rate and days held \u2014 no live Groww sync.</p><div class="grid2"><label class="field"><span>Margin % (from Groww)</span><input class="input amt" id="i-mtf-pct" inputmode="decimal" value="${s.mtfMarginPct != null ? esc(String(s.mtfMarginPct)) : ""}" placeholder="e.g. 29.83"></label><label class="field"><span>Margin paid (\u20b9) <span class="tiny muted">auto, editable</span></span><input class="input amt" id="i-mtf-margin" inputmode="decimal" value="${esc(mtfMarginDisplay)}"></label></div><div class="grid2"><label class="field"><span>Interest rate (% per day)</span><input class="input amt" id="i-mtf-rate" inputmode="decimal" value="${s.mtfRatePctPerDay != null ? esc(String(s.mtfRatePctPerDay)) : "0.041"}"></label><label class="field"><span>Pledge charge (\u20b9)</span><input class="input amt" id="i-mtf-pledge" inputmode="decimal" value="${s.mtfPledgeCharge != null ? GF.fromPaise(s.mtfPledgeCharge) : "20"}"></label></div></div></div>
      <div class="grid2"><label class="field"><span>Quantity / units</span><input class="input" id="i-qty" inputmode="decimal" value="${esc(s.qtyStr)}"></label><label class="field"><span>Purchase date</span><input class="input" type="date" id="i-date" value="${s.date || ""}"></label></div>
      <div class="grid2"><label class="field"><span>Avg purchase price (₹)</span><input class="input amt" id="i-avg" inputmode="decimal" value="${esc(s.avgStr)}"></label><label class="field"><span>Total invested (₹) <span class="tiny muted">auto if empty</span></span><input class="input amt" id="i-inv" inputmode="decimal" value="${s.invested ? GF.fromPaise(s.invested) : ""}"></label></div>
      <div class="grid2"><label class="field"><span>Current price / NAV (₹)</span><input class="input amt" id="i-cur" inputmode="decimal" value="${esc(s.curStr)}"></label><label class="field"><span>Current value (₹)</span><input class="input amt" id="i-curval" inputmode="decimal" value="${esc(s.curValStr)}"></label></div>
      <div class="card glass" style="margin:8px 0"><p class="small" style="margin:0 0 6px"><b>🔗 Live price link (stocks &amp; ETFs)</b></p><p class="tiny muted" style="margin:0 0 8px">Enter the exchange symbol (e.g. RELIANCE, TCS). The app fetches NSE/BSE prices automatically — delayed ~15 min, never invented.</p><div class="grid2"><label class="field"><span>Symbol</span><input class="input" id="i-sym" value="${esc(s.symbol || "")}" placeholder="RELIANCE" maxlength="20" style="text-transform:uppercase"></label><label class="field"><span>Exchange</span></label><div class="chips scroll" id="i-exch" style="margin-bottom:10px">${["NSE", "BSE"].map((k) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${(s.exchange || "NSE") === k}">${k}</button>`).join("")}</div></div><label class="field"><span>Search symbol</span><input class="input" id="i-search" placeholder="Type company name or symbol" maxlength="30"></label><div id="i-logo-prev" style="margin:0 0 8px"></div><div id="i-hits" style="margin:0 0 8px"></div><label class="field"><span>ISIN <span class="tiny muted">optional — lets Upstox give a live price, e.g. INE002A01018</span></span><input class="input" id="i-isin" value="${esc(s.isin || "")}" placeholder="INE…" maxlength="12" autocomplete="off" style="text-transform:uppercase"></label><label class="field"><span>Manual price override (₹) <span class="tiny muted">empty = use live/cached</span></span><input class="input amt" id="i-man" inputmode="decimal" value="${s.manualPrice != null ? GF.fromPaise(s.manualPrice) : ""}"></label></div>
      <div class="grid2"><label class="field"><span>Broker / platform</span><input class="input" id="i-broker" value="${esc(s.broker || "")}" placeholder="Groww" maxlength="30"></label><label class="field"><span>Price source</span></label><div class="chips scroll" id="i-src" style="margin-bottom:10px">${Object.entries(SRC_LABEL).map(([k, l]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${s.priceSource === k}">${l}</button>`).join("")}</div></div>
      <div class="card glass" style="margin:8px 0"><div class="between small"><span>Unrealised P/L (computed)</span><b class="amt ${un < 0 ? "exp" : "inc"}">${un >= 0 ? "+" : "−"}${num(Math.abs(un))}</b></div><div class="between small muted"><span>Invested ${num(invested)} · Current ${num(cur)}</span></div></div>
      <div class="errbox" id="i-err" hidden></div><button class="btn primary block" id="i-save">${ex ? "Save" : "Add investment"}</button>${ex ? `<button class="btn danger block" id="i-del" style="margin-top:8px">Delete</button>` : ""}`;
    };
    GF.closeAll(() => GF.sheet({ title: ex ? "Edit investment" : "Add investment", body: draw(), mount(sh) {
      const read = () => { s.qtyStr = $("#i-qty", sh).value.trim(); s.avgStr = $("#i-avg", sh).value.replace(/,/g, ""); s.curStr = $("#i-cur", sh).value.replace(/,/g, ""); s.curValStr = $("#i-curval", sh).value.replace(/,/g, ""); };
      const wire = () => {
        $$("#i-cat [data-v]", sh).forEach((b) => (b.onclick = () => { s.category = b.dataset.v; $$("#i-cat [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        $$("#i-src [data-v]", sh).forEach((b) => (b.onclick = () => { s.priceSource = b.dataset.v; $$("#i-src [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        $$("#i-exch [data-v]", sh).forEach((b) => (b.onclick = () => { s.exchange = b.dataset.v; $$("#i-exch [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        $$("#i-htype [data-v]", sh).forEach((b) => (b.onclick = () => {
          s.holdingType = b.dataset.v;
          $$("#i-htype [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b));
          const wrap = $("#i-mtf-wrap", sh); if (wrap) wrap.hidden = s.holdingType !== "mtf";
          if (s.holdingType === "mtf") updMargin(false);
        }));
        const updMargin = (fromUser) => {
          const q = parseFloat(($("#i-qty", sh) || {}).value), a = P(($("#i-avg", sh) || {}).value || "0"), pc = parseFloat(($("#i-mtf-pct", sh) || {}).value);
          const mel = $("#i-mtf-margin", sh); if (!mel) return;
          if (fromUser) { s.mtfMarginEdited = true; return; }
          if (s.mtfMarginEdited) return;
          mel.value = (q > 0 && a > 0 && pc > 0) ? GF.fromPaise(Math.round(q * a * pc / 100)) : mel.value;
        };
        ["#i-qty", "#i-avg", "#i-mtf-pct"].forEach((sel) => { const el = $(sel, sh); if (el) el.oninput = () => updMargin(false); });
        { const mel = $("#i-mtf-margin", sh); if (mel) mel.oninput = () => updMargin(true); }
        const updSymPrev = () => { const p = $("#i-logo-prev", sh), si = $("#i-sym", sh), nm = $("#i-name", sh); if (!p || !si) return; const v = si.value.trim(); p.innerHTML = v ? `<span class="row" style="gap:8px;align-items:center">${GF.stockTile(v, nm ? nm.value.trim() : "", "sm")}<span class="small muted">${esc(v.toUpperCase())}</span></span>` : ""; };
        const symInp0 = $("#i-sym", sh); if (symInp0) symInp0.addEventListener("input", updSymPrev);
        const nmInp0 = $("#i-name", sh); if (nmInp0) nmInp0.addEventListener("input", updSymPrev);
        updSymPrev();
        const searchEl = $("#i-search", sh);
        if (searchEl) {
          let deb = null;
          searchEl.oninput = () => { clearTimeout(deb); deb = setTimeout(async () => {
            const query = searchEl.value.trim(), host = $("#i-hits", sh); if (!host) return;
            if (query.length < 2) { host.innerHTML = ""; return; }
            const r = await GF.mktSearch(query);
            host.innerHTML = r.ok && r.results.length ? r.results.map((h) => `<button type="button" class="item" data-sym="${esc(h.symbol)}" data-ex="${esc(h.exchange === "BSE" ? "BSE" : "NSE")}" data-name="${esc(h.name || h.symbol)}" style="width:100%;text-align:left">${GF.stockTile(h.symbol, h.name || h.symbol)}<span class="meta"><span class="t">${esc(h.name || h.symbol)}</span><span class="s">${esc(h.symbol)} · ${esc(h.exchange || "")}${h.type ? " · " + esc(h.type) : ""}</span></span></button>`).join("") : `<p class="small muted">${r.ok ? "No matches — type the symbol exactly below." : "Symbol search needs the Android app — type the symbol below."}</p>`;
            $$("#i-hits [data-sym]", sh).forEach((b) => (b.onclick = () => {
              const symEl = $("#i-sym", sh); if (symEl) symEl.value = b.dataset.sym.replace(/\.(NS|BO)$/, "");
              s.exchange = b.dataset.ex;
              $$("#i-exch [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === s.exchange));
              const nm = $("#i-name", sh); if (nm && !nm.value.trim()) nm.value = b.dataset.name; updSymPrev();
              host.innerHTML = "";
            }));
          }, 350); };
        }
        $("#i-save", sh).onclick = () => {
          read();
          const name = $("#i-name", sh).value.trim(); const qty = parseFloat(s.qtyStr); const avg = s.avgStr ? P(s.avgStr) : 0;
          let invested = $("#i-inv", sh).value.trim() ? P($("#i-inv", sh).value.replace(/,/g, "")) : Math.round((qty || 0) * avg);
          const curPrice = s.curStr ? P(s.curStr) : null; const curVal = s.curValStr ? P(s.curValStr) : null;
          const e = $("#i-err", sh);
          let mtfFields = { holdingType: "delivery", mtfMarginPct: null, mtfMarginPaid: null, mtfRatePctPerDay: null, mtfPledgeCharge: null };
          let err = !name ? "Enter a name." : !(qty > 0) ? "Quantity must be more than 0." : !(invested > 0) ? "Invested amount must be more than 0." : "";
          if (!err && s.holdingType === "mtf") {
            const pct = parseFloat(($("#i-mtf-pct", sh) || {}).value), rate = parseFloat(($("#i-mtf-rate", sh) || {}).value), pledgeV = P(($("#i-mtf-pledge", sh) || {}).value || "0"), marginV = P(($("#i-mtf-margin", sh) || {}).value || "0");
            if (!(pct > 0 && pct <= 100)) err = "Enter the Groww margin % for this stock (more than 0, up to 100).";
            else if (!(rate >= 0)) err = "Enter the MTF interest rate (% per day).";
            else if (marginV < 0 || pledgeV < 0) err = "MTF margin and pledge charge cannot be negative.";
            else {
              const autoPaise = Math.round((qty || 0) * avg * pct / 100);
              mtfFields = { holdingType: "mtf", mtfMarginPct: pct, mtfMarginPaid: marginV !== autoPaise ? marginV : null, mtfRatePctPerDay: rate, mtfPledgeCharge: pledgeV };
            }
          }
          if (err) { e.hidden = false; e.textContent = err; return; }
          const manV = $("#i-man", sh).value.trim();
          const inv = { ...s, ...mtfFields, name, qty, invested, avgPrice: avg || null, currentPrice: curPrice, currentValue: curVal, broker: $("#i-broker", sh).value.trim(), date: $("#i-date", sh).value || D.today(), symbol: $("#i-sym", sh).value.trim().toUpperCase() || null, isin: (() => { const el = $("#i-isin", sh); if (!el) return s.isin || null; const v = el.value.trim().toUpperCase(); return !v ? null : /^IN[A-Z0-9]{10}$/.test(v) ? v : (s.isin || null); })(), exchange: s.exchange || "NSE", manualPrice: manV ? P(manV) : null, manualAt: manV ? new Date().toISOString() : null };
          delete inv.qtyStr; delete inv.avgStr; delete inv.curStr; delete inv.curValStr; delete inv.mtfMarginEdited;
          const saved = GF.store.upsert("investments", inv);
          GF.closeAll(async () => {
            GF.toast("Saved");
            if (saved.symbol && (saved.category === "stock" || saved.category === "etf")) { GF.mktRefresh({ force: true }); }
          });
        };
        const dl = $("#i-del", sh); if (dl) dl.onclick = async () => { if (await GF.confirm({ title: "Delete investment?", msg: "Removes this holding.", ok: "Delete", danger: true })) GF.closeAll(() => { GF.store.remove("investments", s.id); GF.toast("Deleted"); }); };
      };
      wire();
    } }));
  };
  GF.acts.invDel = async (el) => { if (await GF.confirm({ title: "Delete investment?", msg: "Removes this holding.", ok: "Delete", danger: true })) { GF.store.remove("investments", el.dataset.id); GF.toast("Deleted"); } };

  /* ---- CSV import screen ---- */
  let importState = null; // {fileName, headers, rows, mapping}
  GF.screen("import", {
    tab: "more", title: () => "Import holdings",
    render() {
      if (!importState) return `${GF.topbar("Import holdings", { back: true })}<div class="card glass"><p class="small"><b>Import Groww / broker CSV</b></p><p class="small muted">Download a holdings or P&amp;L CSV from Groww (or any Indian broker / mutual fund platform), then pick the file. Nothing is changed until you preview and confirm. Original rows are kept for your records.</p><button class="btn primary block" data-act="importPick">Choose CSV file</button><p class="tiny muted" style="margin-top:8px">Tip: Groww → Portfolio → Holdings → Export. If your file has no headers, the first row is used as headers.</p></div>`;
      const { fileName, headers, rows, mapping } = importState;
      const sel = (key, label) => `<label class="field"><span>${label}</span><select class="input" id="map-${key}"><option value="-1">— ignore —</option>${headers.map((h, i) => `<option value="${i}" ${mapping[key] === i ? "selected" : ""}>${esc(h || ("Column " + (i + 1)))}</option>`).join("")}</select></label>`;
      const preview = rows.slice(0, 5).map((r) => {
        const get = (idx) => idx >= 0 && r[idx] != null ? String(r[idx]).trim() : "";
        const nm = get(mapping.name);
        return `<tr><td>${nm ? `<span class="row" style="gap:6px;align-items:center">${GF.stockTile(nm, nm, "sm")}<span>${esc(nm)}</span></span>` : "—"}</td><td>${esc(get(mapping.qty) || "—")}</td><td>${esc(get(mapping.avg) || get(mapping.invested) || "—")}</td><td>${esc(get(mapping.curPrice) || "—")}</td></tr>`;
      }).join("");
      return `${GF.topbar("Import holdings", { back: true, right: `<button class="iconbtn glass" data-act="importClear" aria-label="Reset">${GF.icon("close")}</button>` })}
        <div class="card glass"><p><b>${esc(fileName)}</b> · ${rows.length} rows, ${headers.length} columns</p><p class="tiny muted">Check the mapping, then preview. You can correct any field below.</p></div>
        <h2 class="h2">Column mapping</h2>
        <div class="card glass">${sel("name", "Name / Symbol")}${sel("qty", "Quantity / Units")}${sel("avg", "Avg purchase price")}${sel("invested", "Total invested (alt)")}${sel("curPrice", "Current price / NAV")}${sel("curValue", "Current value (alt)")}${sel("date", "Purchase date")}${sel("broker", "Broker / Platform")}${sel("category", "Category (optional)")}</div>
        <h2 class="h2">Preview (first ${Math.min(5, rows.length)})</h2>
        <div class="card glass" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:6px">Name</th><th style="text-align:left;padding:6px">Qty</th><th style="text-align:left;padding:6px">Avg</th><th style="text-align:left;padding:6px">Current</th></tr></thead><tbody>${preview}</tbody></table></div>
        <button class="btn primary block" data-act="importRun" style="margin-top:12px">Validate &amp; import</button>
        <div id="imp-result" style="margin-top:12px"></div>`;
    },
    mount(root) {
      const apply = () => {
        if (!importState) return;
        ["name", "qty", "avg", "invested", "curPrice", "curValue", "date", "broker", "category"].forEach((k) => {
          const el = $("#map-" + k, root); if (el) importState.mapping[k] = parseInt(el.value, 10);
        });
        GF.render();
      };
      $$("select[id^='map-']", root).forEach((el) => (el.onchange = apply));
    }
  });
  GF.acts.importPick = async () => {
    const f = await GF.readFile(".csv,text/csv,text/plain");
    if (!f) return;
    const rows = parseCSV(f.text);
    if (rows.length < 2) return GF.toast("That file needs a header row plus data rows.");
    importState = { fileName: f.name, headers: rows[0], rows: rows.slice(1).filter((r) => r.some((c) => String(c).trim() !== "")), mapping: detectMapping(rows[0]) };
    GF.go("#/import");
  };
  GF.acts.importClear = () => { importState = null; GF.go("#/import"); };
  GF.acts.importRun = () => {
    const { headers, rows, mapping, fileName } = importState || {};
    if (!rows) return;
    const get = (r, idx) => idx >= 0 && r[idx] != null ? String(r[idx]).trim() : "";
    const toN = (s) => parseFloat(String(s).replace(/[^0-9.\-]/g, "")) || 0;
    const parseDate = (s) => {
      if (!s) return D.today();
      const str = String(s).trim();
      let m;
      if ((m = str.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[0];
      if ((m = str.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return `${m[3]}-${D.pad(m[2])}-${D.pad(m[1])}`;
      const d = new Date(str);
      return isNaN(d) ? D.today() : D.iso(d);
    };
    const existing = GF.store.data.investments || [];
    const errs = [], dups = [], parsed = [];
    const brokerFromFile = rows.length ? "" : "";
    rows.forEach((r, i) => {
      const name = get(r, mapping.name);
      const qty = toN(get(r, mapping.qty));
      const avg = mapping.avg >= 0 ? P(get(r, mapping.avg)) : 0;
      let invested = mapping.invested >= 0 && get(r, mapping.invested) ? P(get(r, mapping.invested)) : Math.round(qty * avg);
      const curPrice = mapping.curPrice >= 0 && get(r, mapping.curPrice) ? P(get(r, mapping.curPrice)) : null;
      const curValue = mapping.curValue >= 0 && get(r, mapping.curValue) ? P(get(r, mapping.curValue)) : null;
      const issues = [];
      if (!name) issues.push("missing name");
      if (!(qty > 0)) issues.push("quantity must be > 0");
      if (!(invested > 0)) issues.push("invested amount must be > 0");
      const inv = { name, qty, avgPrice: avg || null, invested, currentPrice: curPrice, currentValue: curValue, date: parseDate(get(r, mapping.date)), broker: get(r, mapping.broker) || "CSV import", category: "stock", priceSource: "imported" };
      const catRaw = get(r, mapping.category).toLowerCase();
      if (catRaw.includes("mutual") || catRaw.includes(" mf")) inv.category = "mf";
      else if (catRaw.includes("etf")) inv.category = "etf";
      else if (catRaw.includes("gold")) inv.category = "gold";
      if (issues.length) errs.push({ row: i + 2, name: name || "(unnamed)", issues, raw: r });
      else if (isDupInv(inv, [...existing, ...parsed])) dups.push({ row: i + 2, name });
      else parsed.push(inv);
    });
    const box = $("#imp-result"); if (box) {
      box.innerHTML = `<div class="card glass"><p><b>Result for ${esc(fileName)}</b></p>
        <p class="small">Valid: <b>${parsed.length}</b> · Duplicates skipped: <b>${dups.length}</b> · Errors: <b>${errs.length}</b></p>
        ${errs.length ? `<div class="small" style="max-height:160px;overflow:auto">${errs.slice(0, 10).map((e) => `<p>Row ${e.row} ${esc(e.name)}: ${e.issues.join(", ")}</p>`).join("")}${errs.length > 10 ? `<p>…and ${errs.length - 10} more.</p>` : ""}</div>` : ""}
        ${dups.length ? `<p class="tiny muted">Duplicates (already in the app, same name + qty + invested) were skipped, not copied.</p>` : ""}
        <button class="btn primary block" id="imp-confirm" ${parsed.length ? "" : "disabled"}>Import ${parsed.length} holding${parsed.length === 1 ? "" : "s"}</button>
        <p class="tiny muted" style="margin-top:6px">Original CSV rows are not stored — only the mapped holdings. Fix the mapping and re-run if something looks wrong.</p></div>`;
      const btn = $("#imp-confirm");
      if (btn) btn.onclick = () => {
        parsed.forEach((inv) => GF.store.upsert("investments", inv, true));
        GF.store.save(); importState = null; GF.toast(`Imported ${parsed.length} holding${parsed.length === 1 ? "" : "s"}`); GF.go("#/investments");
      };
    }
  };

  /* ================= LOANS & EMIS ================= */
  GF.screen("loans", {
    tab: "more", title: () => "Loans & EMIs",
    render() {
      const d = GF.store.data;
      const loans = [...(d.loans || [])].sort((a, b) => ((a.remaining || 0) > 0 ? 0 : 1) - ((b.remaining || 0) > 0 ? 0 : 1));
      const outstanding = loans.filter((l) => (l.remaining || 0) > 0).reduce((s, l) => s + (l.remaining || 0), 0);
      const row = (l) => {
        const done = l.principal > 0 ? Math.min(100, ((l.principal - (l.remaining || 0)) / l.principal) * 100) : 0;
        const sched = C.loanSchedule(l); const next = (l.payments || []).length ? (l.nextPaymentDate || "") : (l.nextPaymentDate || l.startDate || "");
        const overdue = next && next < D.today() && (l.remaining || 0) > 0;
        return `<a class="item" href="#/loan/${l.id}" style="text-decoration:none;color:inherit;flex-wrap:wrap;row-gap:6px">
          <span class="meta"><span class="t">${esc(l.name)}${l.provider ? " · " + esc(l.provider) : ""}</span><span class="s">EMI ${num(l.emi || 0)}/mo · ${l.rate != null ? l.rate + "% p.a." : ""} · ${next ? "next " + D.short(next) : ""}${overdue ? " · ⚠ overdue" : ""}</span></span>
          <span style="text-align:right"><b class="amt ${overdue ? "exp" : ""}">${num(l.remaining || 0)}</b><br><span class="tiny muted">${GF.pct(done)} repaid</span></span>
          <span style="flex-basis:100%">${GF.bar(done, "goal")}</span></a>`;
      };
      return `${GF.topbar("Loans & EMIs", { back: true, right: `<button class="iconbtn glass" data-act="loanEdit" aria-label="Add loan">${GF.icon("plus")}</button>` })}
        <section class="hero glass"><div class="lbl">Outstanding loans</div><div class="big amt">${money(outstanding)}</div>
        <div class="kpis"><div class="kpi"><span>Active loans</span><b>${(d.loans || []).filter((l) => (l.remaining || 0) > 0).length}</b></div><div class="kpi"><span>Total EMIs / mo</span><b class="amt">${money(loans.filter((l) => (l.remaining || 0) > 0).reduce((s, l) => s + (l.emi || 0), 0))}</b></div><div class="kpi"><span>Total interest (est.)</span><b class="amt">${money(loans.reduce((s, l) => s + C.loanSchedule(l).totalInterest, 0))}</b></div></div>
        <p class="tiny muted" style="margin-top:8px">Interest uses an estimate schedule from your rate and tenure. Your lender's exact figures may differ.</p></section>
        <h2 class="h2">Loans <button class="btn sm primary" data-act="loanEdit" style="float:right">+ Add</button></h2>
        ${loans.length ? `<div class="list glass">${loans.map(row).join("")}</div>` : `<div class="empty glass card"><div class="e">🏠</div><p>No loans yet.</p><button class="btn primary" data-act="loanEdit">Add loan</button></div>`}`;
    }
  });
  GF.screen("loan", {
    tab: "more", title: (p) => { const l = GF.store.get("loans", p); return l ? l.name : "Loan"; },
    render(p) {
      const l = GF.store.get("loans", p); if (!l) return `${GF.topbar("Loan", { back: true })}<div class="empty glass card"><p>Not found.</p><a class="btn" href="#/loans">Back</a></div>`;
      const sched = C.loanSchedule(l);
      const paidInt = (l.payments || []).reduce((s, x) => s + (x.interestPart || 0), 0);
      const paidEmi = (l.payments || []).reduce((s, x) => s + (x.amount || 0), 0);
      const done = l.principal > 0 ? Math.min(100, ((l.principal - (l.remaining || 0)) / l.principal) * 100) : 0;
      const next = l.nextPaymentDate || "";
      const overdue = next && next < D.today() && (l.remaining || 0) > 0;
      const nextRows = sched.rows.slice((l.payments || []).length, (l.payments || []).length + 3);
      return `${GF.topbar(l.name, { back: true, right: `<button class="iconbtn glass" data-act="loanEdit" data-id="${l.id}" aria-label="Edit loan">${GF.icon("edit")}</button>` })}
        <section class="hero glass"><div class="lbl">Remaining principal</div><div class="big amt">${money(l.remaining || 0)}</div>
          <div class="kpis"><div class="kpi"><span>Original</span><b class="amt">${money(l.principal || 0)}</b></div><div class="kpi"><span>Monthly EMI</span><b class="amt">${money(l.emi || 0)}</b></div><div class="kpi"><span>Repaid</span><b>${GF.pct(done)}</b></div></div>
          <div style="margin-top:10px">${GF.bar(done, "goal")}</div>
          <p class="small muted" style="margin-top:8px">${l.type ? esc(l.type) + " · " : ""}${l.rate != null ? l.rate + "% p.a. · " : ""}${l.tenureMonths ? l.tenureMonths + " months · " : ""}${l.provider ? esc(l.provider) + " · " : ""}${l.startDate ? "started " + D.short(l.startDate) : ""}</p>
          ${next ? `<p class="${overdue ? "exp" : "small"}">Next payment: ${D.short(next)}${overdue ? " (overdue)" : ""}</p>` : ""}
          <div class="row" style="gap:8px;margin-top:10px"><button class="btn primary" data-act="loanPay" data-id="${l.id}" style="flex:1">Record EMI payment</button><a class="btn" href="#/prepay/${l.id}" style="flex:1;text-align:center;text-decoration:none">Prepayment calculator</a></div></section>
        <h2 class="h2">Schedule (estimate)</h2>
        <div class="card glass" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:6px">#</th><th style="text-align:left;padding:6px">Date</th><th style="text-align:right;padding:6px">EMI</th><th style="text-align:right;padding:6px">Interest</th><th style="text-align:right;padding:6px">Principal</th><th style="text-align:right;padding:6px">Balance</th></tr></thead><tbody>
          ${nextRows.map((r) => `<tr><td style="padding:6px">${r.n}</td><td style="padding:6px">${D.short(r.date)}</td><td style="padding:6px;text-align:right">${num(r.emi)}</td><td style="padding:6px;text-align:right">${num(r.interest)}</td><td style="padding:6px;text-align:right">${num(r.principal)}</td><td style="padding:6px;text-align:right">${num(r.balance)}</td></tr>`).join("")}
        </tbody></table><p class="tiny muted">Showing the next ${nextRows.length} instalments. Full term: ${sched.rows.length} months, total interest ${num(sched.totalInterest)} (estimate).</p></div>
        <h2 class="h2">Repayment history</h2>
        ${(l.payments || []).length ? `<div class="list glass">${[...l.payments].reverse().map((x) => `<div class="item"><span class="meta"><span class="t">${num(x.amount)} · ${D.short(x.date)}</span><span class="s">Principal ${num(x.principalPart)} · Interest ${num(x.interestPart)}</span></span></div>`).join("")}</div><p class="small muted">Total paid ${num(paidEmi)} · interest part ${num(paidInt)}</p>` : `<div class="card glass"><p class="muted">No payments recorded yet.</p></div>`}`;
    }
  });
  GF.screen("prepay", {
    tab: "more", title: () => "Prepayment",
    render(p) { GF.loanPrepay = { id: p, extraMonthly: "", oneTime: "", oneTimeAt: 1 }; return GF.loanPrepayHTML(); },
  });
  GF.loanPrepayHTML = () => {
    const id = GF.loanPrepay.id, l = GF.store.get("loans", id);
    if (!l) return `${GF.topbar("Prepayment", { back: true })}<p>Not found</p>`;
    const at = Math.max(1, parseInt(GF.loanPrepay.oneTimeAt) || 1);
    const lim = GF.ppLimits(l);
    const rv = (v) => (v ? Math.round(Number(String(v).replace(/,/g, "")) || 0) : 0);
    return `${GF.topbar("Prepayment · " + l.name, { back: true })}<div class="card glass">
      <p class="small"><b>Estimate only.</b> This simulates extra principal payments from your entered rate and EMI. Your lender's confirmed payoff may differ.</p>
      <label class="field" style="margin-top:12px"><span>Extra every month (₹, 0 = none)</span><input class="input amt" id="pp-m" inputmode="decimal" value="${esc(GF.loanPrepay.extraMonthly)}"></label>
      <input type="range" class="g-slider pp-slider" id="pp-m-r" data-for="pp-m" min="0" max="${lim.monthly}" step="${lim.mStep}" value="${Math.min(lim.monthly, rv(GF.loanPrepay.extraMonthly))}" aria-label="Extra every month">
      <div class="grid2"><label class="field"><span>One-time extra (₹)</span><input class="input amt" id="pp-o" inputmode="decimal" value="${esc(GF.loanPrepay.oneTime)}"></label><label class="field"><span>At month</span><input class="input" id="pp-at" inputmode="numeric" value="${at}"></label></div>
      <div class="grid2"><input type="range" class="g-slider pp-slider" id="pp-o-r" data-for="pp-o" min="0" max="${lim.oneTime}" step="${lim.oStep}" value="${Math.min(lim.oneTime, rv(GF.loanPrepay.oneTime))}" aria-label="One-time extra"><input type="range" class="g-slider pp-slider" id="pp-at-r" data-for="pp-at" min="1" max="${lim.months}" step="1" value="${Math.min(lim.months, at)}" aria-label="At month"></div>
      <button class="btn primary block" data-act="ppRun">Compare schedules</button>
      <div id="pp-out" style="margin-top:12px">${GF.ppOutHTML(l)}</div></div>`;
  };
  /* v8.2: slider ranges for the prepayment calculator, from the loan itself (no made-up numbers):
     monthly extra up to 2× EMI, one-time up to the outstanding principal, month up to the remaining term. */
  GF.ppLimits = (l) => {
    const emiR = Math.max(0, Math.round(GF.fromPaise(l.emi || 0)));
    const remR = Math.max(0, Math.round(GF.fromPaise(l.remaining || 0)));
    const nice = (v) => { const p = Math.pow(10, Math.max(0, String(Math.round(v)).length - 2)); return Math.max(100, Math.ceil(v / p) * p); };
    const monthly = nice(Math.max(1000, emiR * 2)), oneTime = nice(Math.max(1000, remR));
    let months = 12; try { months = Math.max(1, C.prepayCompare(l, 0, 0, 1).origCount || 12); } catch (e) {}
    const step = (max) => (max >= 1000000 ? 10000 : max >= 100000 ? 1000 : max >= 10000 ? 500 : 100);
    return { monthly, oneTime, months: Math.min(600, months), mStep: step(monthly), oStep: step(oneTime) };
  };
  GF.ppOutHTML = (l) => {
    const extraM = GF.loanPrepay.extraMonthly ? P(GF.loanPrepay.extraMonthly) : 0;
    const oneT = GF.loanPrepay.oneTime ? P(GF.loanPrepay.oneTime) : 0;
    const at = Math.max(1, parseInt(GF.loanPrepay.oneTimeAt) || 1);
    const cmp = C.prepayCompare(l, extraM, oneT, at);
    return cmp.interestSaved > 0 || cmp.revEnd < (cmp.origEnd || "9999") ? `
        <div class="grid2"><div class="card glass"><div class="small muted">Original</div><b>${cmp.origCount} months</b><div class="small muted">Ends ${cmp.origEnd ? D.short(cmp.origEnd) : "—"} · interest ${num(cmp.orig.totalInterest)}</div></div><div class="card glass"><div class="small muted">With prepayment</div><b>${cmp.revCount} months</b><div class="small muted">Ends ${cmp.revEnd ? D.short(cmp.revEnd) : "—"} · interest ${num(cmp.rev.totalInterest)}</div></div></div>
        <div class="card glass" style="margin-top:8px"><div class="between"><span>Estimated interest saved</span><b class="amt inc">${num(Math.max(0, cmp.interestSaved))}</b></div><div class="between small muted"><span>Time saved</span><span>${cmp.origCount - cmp.revCount} month${cmp.origCount - cmp.revCount === 1 ? "" : "s"}</span></div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px"><thead><tr><th style="text-align:left;padding:4px">Month</th><th style="text-align:right;padding:4px">Original interest</th><th style="text-align:right;padding:4px">Revised</th></tr></thead><tbody>
        ${cmp.orig.rows.slice(0, 6).map((r, i) => `<tr><td style="padding:4px">${r.n} (${D.short(r.date)})</td><td style="padding:4px;text-align:right">${num(r.interest)}</td><td style="padding:4px;text-align:right">${cmp.rev.rows[i] ? num(cmp.rev.rows[i].interest) : "—"}</td></tr>`).join("")}
        </tbody></table></div>` : `<p class="muted small">Enter an extra amount (or slide) and tap Compare to see interest saved and the new end date.</p>`;
  };
  const ppRead = () => { GF.loanPrepay.extraMonthly = $("#pp-m").value.trim(); GF.loanPrepay.oneTime = $("#pp-o").value.trim(); GF.loanPrepay.oneTimeAt = $("#pp-at").value.trim(); };
  GF.acts.ppRun = () => { ppRead(); GF.render(); };
  /* Slider → field while dragging; results refresh in place when the thumb is released (no full
     re-render, so the slider keeps focus). Typing in a field moves its slider. */
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!t || !t.id || !GF.loanPrepay) return;
    if (t.classList && t.classList.contains("pp-slider")) { const f = document.getElementById(t.dataset.for); if (f) f.value = t.value === "0" && t.dataset.for !== "pp-at" ? "" : t.value; return; }
    if (/^pp-(m|o|at)$/.test(t.id)) { const r = document.getElementById(t.id + "-r"); if (r) { const v = Number(String(t.value).replace(/,/g, "")) || 0; r.value = String(Math.min(Number(r.max), Math.max(Number(r.min), v))); r._gslPaint && r._gslPaint(); } }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (!t || !t.classList || !t.classList.contains("pp-slider") || !GF.loanPrepay) return;
    const l = GF.store.get("loans", GF.loanPrepay.id), out = document.getElementById("pp-out");
    if (!l || !out) return;
    ppRead(); out.innerHTML = GF.ppOutHTML(l);
  });
  GF.acts.loanPay = (el) => {
    const l = GF.store.get("loans", el.dataset.id); if (!l) return;
    GF.sheet({ title: "Record EMI payment", body: `<label class="field" style="margin-top:4px"><span>Amount (₹)</span><input class="input amt" id="lp-amt" inputmode="decimal" value="${l.emi ? GF.fromPaise(l.emi) : ""}"></label><label class="field"><span>Date</span><input class="input" type="date" id="lp-date" value="${l.nextPaymentDate || D.today()}"></label><p class="tiny muted">Interest/principal split is estimated from your rate; confirm the exact split with your lender.</p><button class="btn primary block" id="lp-save">Record payment</button>`, mount(sh) {
      $("#lp-save", sh).onclick = () => {
        const amt = P($("#lp-amt", sh).value.replace(/,/g, "")); const date = $("#lp-date", sh).value || D.today();
        if (!(amt > 0)) return GF.toast("Enter an amount");
        const r = (l.rate || 0) / 100 / 12; const interest = Math.min(amt, Math.round((l.remaining || 0) * r));
        const princ = Math.min(l.remaining || 0, Math.max(0, amt - interest));
        l.payments = l.payments || []; l.payments.push({ date, amount: amt, interestPart: interest, principalPart: princ });
        l.remaining = Math.max(0, (l.remaining || 0) - princ);
        const anchor = l.anchorDay || (l.startDate && /^\d{4}-\d{2}-\d{2}$/.test(l.startDate) ? +l.startDate.slice(8, 10) : +date.slice(8, 10));
        l.anchorDay = anchor;
        l.nextPaymentDate = GF.nextDue ? GF.nextDue(date, "monthly", anchor) : D.addDays(date, 30);
        GF.store.upsert("loans", l); GF.closeAll(() => GF.toast("Payment recorded"));
      };
    } });
  };
  GF.acts.loanEdit = (el) => {
    const ex = el.dataset.id ? GF.store.get("loans", el.dataset.id) : null;
    const s = ex ? { ...ex, princStr: GF.fromPaise(ex.principal || 0), emiStr: ex.emi ? GF.fromPaise(ex.emi) : "", remStr: ex.remaining != null ? GF.fromPaise(ex.remaining) : "" }
      : { name: "", type: "Personal loan", princStr: "", rate: 12, tenureMonths: 12, emiStr: "", startDate: D.today(), nextPaymentDate: D.today(), provider: "", payments: [], remaining: 0 };
    const draw = () => `<label class="field" style="margin-top:4px"><span>Loan name</span><input class="input" id="ln-name" value="${esc(s.name)}" placeholder="e.g. Bike loan" maxlength="40"></label>
      <div class="grid2"><label class="field"><span>Loan type</span><input class="input" id="ln-type" value="${esc(s.type || "")}" maxlength="30"></label><label class="field"><span>Provider</span><input class="input" id="ln-prov" value="${esc(s.provider || "")}" maxlength="30"></label></div>
      <div class="grid2"><label class="field"><span>Original amount (₹)</span><input class="input amt" id="ln-princ" inputmode="decimal" value="${esc(s.princStr)}"></label><label class="field"><span>Remaining (₹) <span class="tiny">blank = original</span></span><input class="input amt" id="ln-rem" inputmode="decimal" value="${esc(s.remStr)}"></label></div>
      <div class="grid2"><label class="field"><span>Interest rate (% p.a.)</span><input class="input" id="ln-rate" inputmode="decimal" value="${s.rate != null ? s.rate : 12}"></label><label class="field"><span>Tenure (months)</span><input class="input" id="ln-ten" inputmode="numeric" value="${s.tenureMonths || 12}"></label></div>
      <label class="field"><span>Monthly EMI (₹) <span class="tiny muted">blank = auto-calculated</span></span><input class="input amt" id="ln-emi" inputmode="decimal" value="${esc(s.emiStr)}"></label>
      <div class="grid2"><label class="field"><span>Start date</span><input class="input" type="date" id="ln-start" value="${s.startDate || ""}"></label><label class="field"><span>Next payment</span><input class="input" type="date" id="ln-next" value="${s.nextPaymentDate || ""}"></label></div>
      <div class="errbox" id="ln-err" hidden></div><button class="btn primary block" id="ln-save">${ex ? "Save" : "Add loan"}</button>${ex ? `<button class="btn danger block" id="ln-del" style="margin-top:8px">Delete</button>` : ""}`;
    GF.closeAll(() => GF.sheet({ title: ex ? "Edit loan" : "Add loan", body: draw(), mount(sh) {
      $("#ln-save", sh).onclick = () => {
        const name = $("#ln-name", sh).value.trim();
        const principal = P($("#ln-princ", sh).value.replace(/,/g, ""));
        const remRaw = $("#ln-rem", sh).value.trim();
        const remaining = remRaw ? P(remRaw.replace(/,/g, "")) : principal;
        const rate = parseFloat($("#ln-rate", sh).value) || 0;
        const tenure = parseInt($("#ln-ten", sh).value, 10) || 0;
        const emiRaw = $("#ln-emi", sh).value.trim();
        const emi = emiRaw ? P(emiRaw.replace(/,/g, "")) : C.emi(principal, rate, tenure);
        const e = $("#ln-err", sh);
        const err = !name ? "Give the loan a name." : !(principal > 0) ? "Original amount must be more than 0." : !(tenure > 0) ? "Tenure must be more than 0 months." : remaining < 0 || remaining > principal ? "Remaining must be between 0 and the original amount." : "";
        if (err) { e.hidden = false; e.textContent = err; return; }
        const loan = { ...s, name, type: $("#ln-type", sh).value.trim(), provider: $("#ln-prov", sh).value.trim(), principal, remaining, rate, tenureMonths: tenure, emi, startDate: $("#ln-start", sh).value || D.today(), nextPaymentDate: $("#ln-next", sh).value || $("#ln-start", sh).value || D.today() };
        delete loan.princStr; delete loan.emiStr; delete loan.remStr;
        GF.store.upsert("loans", loan); GF.closeAll(() => GF.toast("Saved"));
      };
      const dl = $("#ln-del", sh); if (dl) dl.onclick = async () => { if (await GF.confirm({ title: "Delete loan?", msg: "Removes it and its repayment history.", ok: "Delete", danger: true })) GF.closeAll(() => { GF.store.remove("loans", s.id); GF.toast("Deleted"); }); };
    } }));
  };

  /* ================= FINANCIAL CALENDAR ================= */
  GF.screen("calendar", {
    tab: "more", title: () => "Financial Calendar",
    render() {
      const d = GF.store.data, today = D.today(), weekAgo = D.addDays(today, -7);
      const items = [];
      (d.bills || []).filter((b) => !b.paid).forEach((b) => { const s = C.billStatus(b); items.push({ date: b.dueDate, label: b.name, sub: `Bill · ${num(b.amount)} · ${s.label}`, href: "#/bills" }); });
      (d.recurring || []).filter((r) => r.active).forEach((r) => items.push({ date: r.nextDate, label: r.name, sub: `Recurring · ${r.type === "income" ? "+" : r.type === "expense" ? "−" : ""}${num(r.amount)} · next ${D.short(r.nextDate)}`, href: "#/recurring" }));
      (d.loans || []).filter((l) => (l.remaining || 0) > 0).forEach((l) => items.push({ date: l.nextPaymentDate || l.startDate || today, label: l.name, sub: `EMI · ${num(l.emi || 0)} · ${l.nextPaymentDate && l.nextPaymentDate < today ? "overdue" : "upcoming"}`, href: "#/loan/" + l.id }));
      (d.goals || []).filter((g) => g.deadline).forEach((g) => items.push({ date: g.deadline, label: g.name, sub: `Goal · ${num(C.goalProgress(g).remaining)} left`, href: "#/goals" }));
      items.sort((a, b) => (a.date < b.date ? -1 : 1));
      const upcoming = items.filter((i) => i.date >= weekAgo);
      const earlier = items.filter((i) => i.date < weekAgo);
      const rowHtml = (i) => `<a class="item" href="${i.href}" style="text-decoration:none;color:inherit"><span class="meta"><span class="t">${esc(i.label)}</span><span class="s">${esc(i.sub)}</span></span><span class="r small">${D.short(i.date)}</span></a>`;
      return `${GF.topbar("Financial Calendar", { back: true })}<p class="small muted">Bills, recurring payments, loan EMIs and goal deadlines in date order. Tap an item to open it.</p>
        ${upcoming.length ? `<h2 class="h2">Upcoming &amp; recent</h2><div class="list glass">${upcoming.map(rowHtml).join("")}</div>` : (!items.length ? `<div class="empty glass card"><div class="e">📅</div><p>Nothing scheduled. Add a bill, recurring item or loan.</p></div>` : "")}
        ${earlier.length ? `<h2 class="h2">Earlier (past due)</h2><div class="list glass">${earlier.map(rowHtml).join("")}</div>` : ""}`;
    }
  });

  /* Light credits line on More screen (appended via hook render wrap is complex; keep footer text update). */
})();
