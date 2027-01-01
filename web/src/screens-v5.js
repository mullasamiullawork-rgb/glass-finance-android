/* Finance Tracker v5 — live-price portfolio dashboard, holding detail with charts,
   investment transactions, watchlist, financial health score and intelligence.
   Prices come from GF.effPrice (live cache / delayed / cached / manual / override)
   — nothing is invented here. Demo data carries the Demo badge. */
(function () {
  const GF = window.GF, D = GF.D, C = GF.calc, esc = GF.esc, $ = GF.$, $$ = GF.$$;
  const money = (p) => GF.fmt(p);
  const num = (p) => GF.fmt(p, { force: true });
  const P = GF.toPaise;
  const CATS = { stock: "📊 Stock", mf: "🧺 Mutual fund", etf: "📦 ETF", gold: "🪙 Gold", other: "💎 Other" };
  const SRC_BADGE = { delayed: "Delayed · Yahoo", cached: "Cached price", manual: "Manual price", override: "Manual override", invested: "No price yet" };

  /* ---------- shared bits ---------- */
  const sparkline = (snaps, w = 320, h = 90) => {
    if (!snaps.length) return `<p class="muted small">History builds up as you open the app. Only real totals are shown.</p>`;
    const vals = snaps.map((s) => s.current);
    const min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
    const up = vals[vals.length - 1] >= vals[0];
    const col = up ? "var(--income, #16a34a)" : "var(--expense, #dc2626)";
    const pts = snaps.map((s, i) => {
      const x = snaps.length === 1 ? w / 2 : 8 + (i / (snaps.length - 1)) * (w - 16);
      const y = h - 8 - ((s.current - min) / span) * (h - 22);
      return [x.toFixed(1), y.toFixed(1), s];
    });
    const path = pts.map((p, i) => (i === 0 ? "M" : "L") + p[0] + "," + p[1]).join(" ");
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Portfolio value history"><path d="${path}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>${pts.filter((_, i) => i % Math.ceil(pts.length / 5) === 0).map((p) => `<text x="${p[0]}" y="${p[1] - 7}" text-anchor="middle" font-size="9" fill="currentColor" opacity=".65">${D.short(p[2].date)}</text>`).join("")}</svg>
      <div class="between tiny muted"><span>Low ${num(min)}</span><span>${snaps.length} day${snaps.length === 1 ? "" : "s"}</span><span>High ${num(max)}</span></div>`;
  };
  const priceChart = (points, h = 170) => {
    if (!points || !points.length) return `<p class="muted small">No chart data yet. Open this holding again after the market refreshes.</p>`;
    const w = 340, pad = 6;
    const cs = points.map((p) => p.c);
    const min = Math.min(...cs), max = Math.max(...cs), span = (max - min) || 1;
    const up = cs[cs.length - 1] >= cs[0];
    const col = up ? "var(--income, #16a34a)" : "var(--expense, #dc2626)";
    const xy = points.map((p, i) => {
      const x = points.length === 1 ? w / 2 : pad + (i / (points.length - 1)) * (w - pad * 2);
      const y = h - pad - ((p.c - min) / span) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    });
    const line = xy.map((p, i) => (i === 0 ? "M" : "L") + p[0] + "," + p[1]).join(" ");
    const area = line + ` L${xy[xy.length - 1][0]},${h} L${xy[0][0]},${h} Z`;
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Price chart, ${up ? "rising" : "falling"}"><defs><linearGradient id="pfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#pfill)"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linecap="round"/></svg>
      <div class="between tiny muted"><span>Low ${num(min)}</span><span>${points.length} points</span><span>High ${num(max)}</span></div>`;
  };
  const plSpan = (un, pct) => `<span class="${un < 0 ? "exp" : "inc"}">${un >= 0 ? "+" : "−"}${num(Math.abs(un))}${pct == null ? "" : " (" + GF.pct(pct) + ")"}</span>`;
  GF.pfSparkline = sparkline;
  GF.pfAllocHtml = (st) => {
    const total = st.current || 1;
    const rows = Object.entries(CATS).map(([k, l]) => ({ k, l, v: st.byCat[k] || 0 })).filter((x) => x.v > 0);
    if (!rows.length) return '';
    const maxCat = Math.max(1, ...rows.map((x) => x.v));
    return rows.map((x) => {
      const p = st.allocPcts && st.allocPcts[x.k] != null ? st.allocPcts[x.k] + '%' : GF.pct((x.v / total) * 100);
      return '<div style="margin:6px 0"><div class="between small"><span>' + x.l + '</span><b class="amt">' + num(x.v) + ' \u00b7 ' + p + '</b></div><div class="bar"><i style="width:' + Math.max(2, Math.round((x.v / maxCat) * 100)) + '%"></i></div></div>';
    }).join('');
  };
  GF.pfMtfHtml = (st) => {
    if (!st.mtf || !st.mtf.count) return '';
    return '<h2 class="h2">MTF (Groww)</h2><div class="card glass">'
      + '<div class="between small"><span>Margin invested</span><b class="amt">' + num(st.mtf.marginPaid) + '</b></div>'
      + '<div class="between small"><span>Funded by Groww</span><b class="amt">' + num(st.mtf.funded) + '</b></div>'
      + '<div class="between small"><span>Accrued interest (est.)</span><b class="amt">' + num(st.mtf.interest) + '</b></div>'
      + '<p class="tiny muted" style="margin-top:6px">Estimated from the Groww margin % and interest rate you entered for each MTF holding. Portfolio Value still counts MTF holdings at full market value.</p></div>';
  };
  GF.pfHoldMtfHtml = (inv, hc, data) => {
    const m = GF.mtfCalc(inv, hc.current, hc.invested, data);
    if (!m) return '';
    const gross = plSpan(m.grossUnrealised, hc.pct);
    const netSpan = '<span class="' + (m.net < 0 ? 'exp' : 'inc') + '">' + (m.net >= 0 ? '+' : '\u2212') + num(Math.abs(m.net)) + '</span>';
    return '<h2 class="h2">MTF \u00b7 Groww</h2><div class="card glass">'
      + '<div class="between small"><span>Margin paid</span><b class="amt">' + num(m.marginPaid) + '</b></div>'
      + '<div class="between small"><span>Funded by Groww</span><b class="amt">' + num(m.funded) + '</b></div>'
      + '<div class="between small"><span>Interest rate</span><b>' + String(m.ratePctDay) + '%/day</b></div>'
      + '<div class="between small"><span>Accrued interest (' + m.days + ' days, est.)</span><b class="amt">' + num(m.interest) + '</b></div>'
      + '<div class="between small"><span>Pledge charge</span><b class="amt">' + num(m.pledge) + '</b></div>'
      + '<div class="between small"><span>Gross P/L</span>' + gross + '</div>'
      + '<div class="between small"><span>Net P/L after interest (est.)</span>' + netSpan + '</div>'
      + (m.breakevenPerShare != null ? '<div class="between small"><span>Breakeven price (approx.)</span><b class="amt">' + num(m.breakevenPerShare) + '</b></div>' : '')
      + '<p class="tiny muted" style="margin-top:6px">Estimated from the Groww terms you entered and days held. No live Groww sync \u2014 match the margin % shown in Groww for this stock.</p></div>';
  };
  const statusBox = () => `<div id="mkt-status">${GF.mktStatusHtml()}</div>`;

  /* ================= INVESTMENTS DASHBOARD ================= */
  GF.screen("investments", {
    tab: "more", title: () => "Investments",
    render() {
      const d = GF.store.data, st = C.investStats(d);
      const total = st.current || 1;
      const sortMode = ["value", "pl", "today"].includes(GF.invSort) ? GF.invSort : "pl";
      const sortVal = (i) => { const hc = GF.holdingCalc(i, total); return sortMode === "value" ? hc.current : sortMode === "today" ? (hc.todayChange || 0) : hc.un; };
      const invs = [...(d.investments || [])].sort((a, b) => sortVal(b) - sortVal(a));
      const dayChange = st.todayChange ? st.todayChange : invs.reduce((s, i) => { const hc = GF.holdingCalc(i, total); return s + (hc.todayChange || 0); }, 0);
      const hasLive = invs.some((i) => GF.effPrice(i).source === "delayed" || GF.effPrice(i).source === "cached");
      const liveProviders = new Set(invs.filter((i) => GF.effPrice(i).source === "delayed").map((i) => GF.effPrice(i).provider || "yahoo"));
      const liveBadge = GF.mktPortfolioBadge(invs.map((i) => GF.effPrice(i))) || "Delayed · " + (liveProviders.has("eodhd") ? "EODHD" : "Yahoo");
      const catRows = Object.entries(CATS).map(([k, l]) => ({ k, l, v: st.byCat[k] || 0 })).filter((x) => x.v > 0);
      const maxCat = Math.max(1, ...catRows.map((x) => x.v));
      const row = (i) => {
        const hc = GF.holdingCalc(i, total);
        const badge = GF.mktBadgeText ? GF.mktBadgeText(hc.eff) : (SRC_BADGE[hc.eff.source] || "");
        const upd = hc.eff.ts && (hc.eff.source === "delayed" || hc.eff.source === "cached") ? " · upd " + GF.mktUpdatedAgo(hc.eff.ts) : "";
        const sub = `${CATS[i.category] || "Other"} · ${i.qty ?? "—"} units · avg ${i.avgPrice != null ? num(i.avgPrice) : "—"}${i.symbol ? " · " + esc(i.symbol) + " " + (i.exchange || "NSE") : ""}${GF.isMTF(i) ? " · MTF · Groww" : ""}`;
        return `<a class="item" href="#/holding/${i.id}" data-sort-value="${hc.current}" data-sort-pl="${hc.un}" data-sort-today="${hc.todayChange || 0}" style="text-decoration:none;color:inherit;flex-wrap:wrap;row-gap:8px">${GF.stockTile(i.symbol, i.name)}<span class="meta"><span class="t">${esc(i.name)}${i.isSample ? '<span class="demo">Demo</span>' : ""}</span><span class="s">${esc(sub)}<br><span class="badge" data-mkt-badge="${i.id}">${badge}</span> · <span data-mkt-alloc="${i.id}">${GF.pct(hc.alloc)}</span> of portfolio<span data-mkt-today="${i.id}">${hc.todayChange != null ? " · today " + (hc.todayChange >= 0 ? "+" : "−") + num(Math.abs(hc.todayChange)) : ""}</span><span data-mkt-upd="${i.id}">${upd}</span></span></span>
          <span style="text-align:right"><b class="amt" data-mkt-cur="${i.id}">${num(hc.current)}</b><br><span class="small" data-mkt-pl="${i.id}">${plSpan(hc.un, hc.pct)}</span></span></a>`;
      };
      return `${GF.topbar("Investments", { back: true, right: `<button class="iconbtn glass" data-act="mktRefresh" aria-label="Refresh prices">${GF.icon("chart")}</button><button class="iconbtn glass" data-act="invEdit" aria-label="Add investment">${GF.icon("plus")}</button>` })}
        <section class="hero glass pf-hero"><div class="lbl">Portfolio value <span class="badge" id="pf-badge"${hasLive ? "" : ' style="display:none"'}>${hasLive ? liveBadge : ""}</span></div>
          <div class="big amt" id="pf-total">${money(st.current)}</div>
          <div class="kpis">
            <div class="kpi"><span>Invested</span><b class="amt" id="pf-invested">${money(st.invested)}</b></div>
            <div class="kpi"><span>Unrealised P/L</span><b class="amt ${st.unrealized < 0 ? "exp" : "inc"}" id="pf-unrealized">${st.unrealized < 0 ? "−" : "+"}${money(Math.abs(st.unrealized))}</b></div>
            <div class="kpi"><span>Realised P/L</span><b class="amt ${st.realized < 0 ? "exp" : "inc"}" id="pf-realized">${st.realized < 0 ? "−" : "+"}${money(Math.abs(st.realized))}</b></div>
          </div>
          <div class="between small muted" style="margin-top:8px"><span id="pf-return">Overall return ${st.pct == null ? "—" : GF.pct(st.pct)}</span><span id="pf-today">${dayChange ? "Today " + (dayChange >= 0 ? "+" : "−") + num(Math.abs(dayChange)) : "Today —"}</span><span id="pf-count">${st.count} holding${st.count === 1 ? "" : "s"}</span></div>
          <div class="row" style="gap:8px;margin-top:10px"><button class="btn primary" data-act="mktRefresh" style="flex:1">↻ Refresh prices</button><a class="btn" href="#/watchlist" style="flex:1;text-align:center;text-decoration:none">Watchlist</a></div>
          ${statusBox()}</section>
        <h2 class="h2">Growth</h2><div class="card glass chartbox" id="pf-chart">${sparkline((d.meta && d.meta.portfolioSnapshots) || [])}</div>
        ${catRows.length ? `<h2 class="h2">Allocation by asset type</h2><div class="card glass" id="pf-alloc">${GF.pfAllocHtml(st)}</div>` : ""}
        <div id="pf-mtf">${GF.pfMtfHtml ? GF.pfMtfHtml(st) : ""}</div>
        <h2 class="h2">Holdings <button class="btn sm primary" data-act="invEdit" style="float:right">+ Add</button></h2>
        ${invs.length ? `<div class="seg" role="group" aria-label="Sort holdings" style="margin:2px 0 10px">${[["pl", "P/L"], ["value", "Value"], ["today", "Today"]].map(([k, l]) => `<button type="button" data-act="invSort" data-k="${k}" aria-pressed="${sortMode === k}">${l}</button>`).join("")}</div>` : ""}
        ${invs.length ? `<div class="list glass">${invs.map(row).join("")}</div>` : `<div class="empty glass card"><div class="e">📈</div><p>No investments yet.</p><p class="small">Add a stock, mutual fund, ETF or gold. For stocks, enter the exchange symbol (e.g. RELIANCE for NSE) and prices refresh automatically.</p><button class="btn primary" data-act="invEdit">Add investment</button></div>`}
        <div class="card glass" style="margin-top:12px"><p class="small"><b>Groww CSV import</b></p><p class="small muted">Download your holdings / P&L CSV from Groww, then import. We preview every row first.</p><a class="btn block" href="#/import" style="text-decoration:none;text-align:center">Import holdings CSV</a></div>
        <div class="card glass" style="margin-top:12px"><p class="small"><b>Transaction history</b></p><p class="small muted">Buys, sells and dividends for every holding.</p><a class="btn block" href="#/invtx" style="text-decoration:none;text-align:center">View history</a></div>`;
    },
    mount() {
      // Automatic refresh when the dashboard opens (per-symbol due rules inside
      // mktRefresh). Prices patch into the page in place — never a re-render.
      GF.mktWatchStart();
      GF.mktRefresh().then((r) => {
        if (r && (r.ok || r.err)) GF.mktApplyToDom();
        else if (r && r.skipped === "no-native" && GF.mkt.symbolsToFetch().length) GF.toast("Live prices need the Android app — showing cached/manual prices");
      });
    }
  });
  GF.acts.mktRefresh = async () => {
    GF.toast("Refreshing prices…");
    const r = await GF.mktRefresh({ force: true });
    if (r.skipped === "no-native") GF.toast("Live prices need the Android app installed");
    else if (r.ok && !r.err) GF.toast(`Updated ${r.ok} price${r.ok === 1 ? "" : "s"}`);
    else if (r.ok) GF.toast(`${r.ok} updated · ${r.err} kept cached prices`);
    else GF.toast("Prices unavailable right now — cached prices kept");
    if (!GF.mktApplyToDom()) GF.render();
  };
  GF.acts.invSort = (el) => {
    const k = el.dataset.k; if (!["value", "pl", "today"].includes(k)) return;
    GF.invSort = k;
    $$('[data-act="invSort"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
    const list = document.querySelector(".list.glass");
    if (!list) return;
    const attr = k === "value" ? "sortValue" : k === "today" ? "sortToday" : "sortPl";
    [...list.children].sort((a, b) => (Number(b.dataset[attr]) || 0) - (Number(a.dataset[attr]) || 0)).forEach((n) => list.appendChild(n));
  };

  /* ================= HOLDING DETAIL ================= */
  GF.screen("holding", {
    tab: "more", title: (p) => { const i = GF.store.get("investments", p); return i ? i.name : "Holding"; },
    render(p) {
      const inv = GF.store.get("investments", p);
      if (!inv) return `${GF.topbar("Holding", { back: true })}<div class="empty glass card"><p>Not found.</p><a class="btn" href="#/investments">Back</a></div>`;
      const d = GF.store.data, st = C.investStats(d), hc = GF.holdingCalc(inv, st.current || 1);
      const period = GF.holdPeriod || "1M";
      const txs = (d.invTx || []).filter((t) => t.invId === inv.id).slice().reverse();
      const divs = (d.invTx || []).filter((t) => t.invId === inv.id && t.kind === "dividend").reduce((s, t) => s + (t.amount || 0), 0);
      const chartHost = GF.chartCache && GF.chartCache.id === inv.id && GF.chartCache.period === period
        ? priceChart(GF.chartCache.points) : `<div class="skel" style="height:170px"></div>`;
      const periods = ["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"];
      return `${GF.topbar(inv.name, { back: true, right: `<button class="iconbtn glass" data-act="invEdit" data-id="${inv.id}" aria-label="Edit">${GF.icon("edit")}</button>` })}
        <section class="hero glass">${inv.symbol || inv.name ? `<div style="margin-bottom:8px">${GF.stockTile(inv.symbol, inv.name, "lg")}</div>` : ""}<div class="lbl">Current value · <span class="badge" id="hold-badge">${GF.mktBadgeText ? GF.mktBadgeText(hc.eff) : SRC_BADGE[hc.eff.source]}</span></div>
          <div class="big amt" id="hold-cur-val">${money(hc.current)}</div>
          <div class="between small"><span id="hold-pl">${plSpan(hc.un, hc.pct)}</span><span class="muted" id="hold-alloc">${GF.pct(hc.alloc)} of portfolio</span></div>
          <div class="kpis" style="margin-top:8px">
            <div class="kpi"><span>Qty</span><b>${hc.qty}</b></div>
            <div class="kpi"><span>Avg price</span><b class="amt">${num(hc.avg)}</b></div>
            <div class="kpi"><span>Invested</span><b class="amt">${money(hc.invested)}</b></div>
            <div class="kpi"><span>Price now</span><b class="amt" id="hold-price-now">${hc.eff.perShare != null ? num(hc.eff.perShare) : "—"}</b></div>
          </div>
          <p class="small muted" style="margin-top:8px">${esc(CATS[inv.category] || "Other")}${inv.symbol ? " · " + esc(inv.symbol) + " · " + (inv.exchange || "NSE") : ""}${inv.broker ? " · " + esc(inv.broker) : ""}${inv.date ? " · since " + D.short(inv.date) : ""}${hc.todayChange != null ? "<br><span id=\"hold-today\">Today: " + (hc.todayChange >= 0 ? "+" : "−") + num(Math.abs(hc.todayChange)) + (hc.todayPct != null ? " (" + (hc.todayPct >= 0 ? "+" : "") + hc.todayPct.toFixed(2) + "%)" : "") + "</span>" : "<span id=\"hold-today\"></span>"}</p></section>
        ${GF.isLiveCat(inv) && inv.symbol ? `<h2 class="h2">Price chart</h2><div class="card glass">
          <div class="seg" role="group" aria-label="Chart period" style="margin-bottom:10px">${periods.map((k) => `<button type="button" data-act="holdPeriod" data-k="${k}" aria-pressed="${period === k}">${k}</button>`).join("")}</div>
          <div class="chartbox" id="hold-chart">${chartHost}</div></div>` : ""}
        <div id="hold-mtf">${GF.pfHoldMtfHtml ? GF.pfHoldMtfHtml(inv, hc, d) : ""}</div>
        <h2 class="h2">Record a transaction</h2>
        <div class="row" style="gap:8px"><button class="btn primary" data-act="invTxAdd" data-id="${inv.id}" data-kind="buy" style="flex:1">Buy</button><button class="btn" data-act="invTxAdd" data-id="${inv.id}" data-kind="sell" style="flex:1">Sell</button><button class="btn" data-act="invTxAdd" data-id="${inv.id}" data-kind="dividend" style="flex:1">Dividend</button></div>
        ${inv.realizedPL ? `<p class="small">Realised P/L so far: ${plSpan(inv.realizedPL, null)}</p>` : ""}
        ${divs ? `<p class="small">Dividends received: <b class="amt inc">+${num(divs)}</b></p>` : ""}
        <h2 class="h2">History</h2>
        ${txs.length ? `<div class="list glass">${txs.map((t) => `<div class="item">${GF.stockTile(inv.symbol, inv.name)}<span class="meta"><span class="t">${t.kind === "buy" ? "Buy" : t.kind === "sell" ? "Sell" : "Dividend"} · ${t.qty ? t.qty + " @ " + num(t.price) : num(t.amount)}</span><span class="s">${D.short(t.date)}${t.note ? " · " + esc(t.note) : ""} · total ${num(t.amount)}</span></span></div>`).join("")}</div>` : `<div class="card glass"><p class="muted">No recorded buys/sells yet. The holding itself is your baseline.</p></div>`}`;
    },
    mount(root, p) {
      const inv = GF.store.get("investments", p);
      if (!inv || !GF.isLiveCat(inv) || !inv.symbol) return;
      GF.mktWatchStart();
      const period = GF.holdPeriod || "1M";
      GF.mktChart(inv, period).then((r) => {
        const host = $("#hold-chart", root);
        if (!host) return;
        if (r.ok) { GF.chartCache = { id: inv.id, period, points: r.points }; host.innerHTML = priceChart(r.points); }
        else host.innerHTML = `<p class="muted small">Chart unavailable (${esc(r.error || "error")}). The price above still uses the last cached value.</p>`;
      });
      GF.mktRefresh().then((r) => { if (r && (r.ok || r.err)) GF.mktApplyToDom(); });
    }
  });
  GF.acts.holdPeriod = (el) => { GF.holdPeriod = el.dataset.k; GF.chartCache = null; GF.render(); };
  GF.acts.invTxAdd = (el) => {
    const inv = GF.store.get("investments", el.dataset.id); if (!inv) return;
    const kind = el.dataset.kind || "buy";
    const s = { kind, qty: "", price: "", amount: "", date: D.today(), note: "" };
    const draw = () => `<div class="seg" role="group" style="margin-bottom:10px">${[["buy", "Buy"], ["sell", "Sell"], ["dividend", "Dividend"]].map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${s.kind === k}">${l}</button>`).join("")}</div>
      ${s.kind !== "dividend" ? `<div class="grid2"><label class="field"><span>Quantity${s.kind === "sell" && inv.qty > 0 ? ` (held: ${inv.qty})` : ""}</span><input class="input" id="t-qty" inputmode="decimal" value="${esc(s.qty)}"></label><label class="field"><span>Price per unit (₹)</span><input class="input amt" id="t-price" inputmode="decimal" value="${esc(s.price)}"></label></div>` : `<label class="field"><span>Dividend amount (₹)</span><input class="input amt" id="t-amt" inputmode="decimal" value="${esc(s.amount)}"></label>`}
      <div class="grid2"><label class="field"><span>Date</span><input class="input" type="date" id="t-date" value="${s.date}"></label><label class="field"><span>Note (optional)</span><input class="input" id="t-note" value="${esc(s.note)}" maxlength="50"></label></div>
      <div class="errbox" id="t-err" hidden></div><button class="btn primary block" id="t-save">Record ${s.kind === "buy" ? "buy" : s.kind === "sell" ? "sell" : "dividend"}</button>`;
    GF.closeAll(() => GF.sheet({ title: `${kind === "dividend" ? "Dividend" : kind === "buy" ? "Buy" : "Sell"} · ${inv.name}`, body: draw(), mount(sh) {
      const read = () => { const q = $("#t-qty", sh), pr = $("#t-price", sh), am = $("#t-amt", sh); if (q) s.qty = q.value; if (pr) s.price = pr.value; if (am) s.amount = am.value; s.date = $("#t-date", sh).value || s.date; s.note = $("#t-note", sh).value || ""; };
      const wire = () => {
        $$("[data-v]", sh).forEach((b) => (b.onclick = () => { read(); s.kind = b.dataset.v; $(".sbody", sh).innerHTML = draw(); wire(); }));
        $("#t-save", sh).onclick = () => {
          read();
          const qty = parseFloat(s.qty), price = P(s.price), amount = P(s.amount);
          const e = $("#t-err", sh);
          const err = s.kind === "dividend" ? !(amount > 0) ? "Enter the dividend amount." : ""
            : !(qty > 0) ? "Quantity must be more than 0." : s.kind === "sell" && qty > (inv.qty || 0) ? `You only hold ${inv.qty || 0} units.` : !(price > 0) ? "Enter the price per unit." : "";
          if (err) { e.hidden = false; e.textContent = err; return; }
          GF.recordInvTx(inv.id, { kind: s.kind, qty: s.kind === "dividend" ? 0 : qty, price: s.kind === "dividend" ? 0 : price, amount: s.kind === "dividend" ? amount : Math.round(qty * price), date: s.date, note: s.note });
          GF.closeAll(() => GF.toast("Recorded"));
        };
      };
      wire();
    } }));
  };

  /* ================= INV TX HISTORY ================= */
  GF.screen("invtx", {
    tab: "more", title: () => "Investment history",
    render() {
      const d = GF.store.data, txs = [...(d.invTx || [])].reverse();
      const nm = (id) => { const i = d.investments.find((x) => x.id === id); return i ? i.name : "Holding"; };
      return `${GF.topbar("Investment history", { back: true })}
        ${txs.length ? `<div class="list glass">${txs.map((t) => `<a class="item" href="#/holding/${t.invId}" style="text-decoration:none;color:inherit">${GF.stockTileForInv(t.invId)}<span class="meta"><span class="t">${t.kind === "buy" ? "Buy" : t.kind === "sell" ? "Sell" : "Dividend"} · ${esc(nm(t.invId))}</span><span class="s">${D.short(t.date)}${t.qty ? " · " + t.qty + " @ " + num(t.price) : ""}${t.note ? " · " + esc(t.note) : ""}</span></span><span class="r amt ${t.kind === "buy" ? "exp" : "inc"}">${t.kind === "buy" ? "−" : "+"}${num(Math.abs(t.amount))}</span></a>`).join("")}</div>` : `<div class="empty glass card"><div class="e">🧾</div><p>No investment transactions yet.</p><p class="small">Open a holding and record a buy, sell or dividend.</p></div>`}`;
    }
  });

  /* ================= WATCHLIST ================= */
  GF.screen("watchlist", {
    tab: "more", title: () => "Watchlist",
    render() {
      const d = GF.store.data, w = d.watchlist || [];
      const row = (x) => {
        const sym = GF.mktKeyFor(x) || GF.yahSym(x.symbol, x.exchange), c = GF.mktGet(sym);
        const targetTxt = !x.targetPrice ? "" : !c || !c.price ? "" : c.price >= x.targetPrice ? "🎯 Target hit" : "target " + num(x.targetPrice) + " · " + num(x.targetPrice - c.price) + " to go";
        const dayHtml = c && c.dayChange != null ? `<span class="small ${c.dayChange < 0 ? "exp" : "inc"}">${c.dayChange >= 0 ? "+" : "−"}${num(Math.abs(c.dayChange))}${c.dayChangePct != null ? " (" + (c.dayChangePct >= 0 ? "+" : "") + Number(c.dayChangePct).toFixed(2) + "%)" : ""}</span>` : "";
        const stateTxt = c ? (c.status === "cached" ? "Cached" : "Delayed") + (c.fetchError ? " · update failed" : "") : "no price yet";
        return `<div class="item" style="flex-wrap:wrap;row-gap:8px">${GF.stockTile(x.symbol, x.name)}<span class="meta"><span class="t">${esc(x.name || x.symbol)}${x.isSample ? '<span class="demo">Demo</span>' : ""}</span><span class="s">${esc(sym)} · <span data-mkt-wlstate="${x.id}">${stateTxt}</span></span></span>
          <span style="text-align:right"><b class="amt" data-mkt-wlprice="${x.id}">${c ? num(c.price) : "—"}</b><br><span data-mkt-wlday="${x.id}">${dayHtml}</span></span>
          <span class="row" style="flex-basis:100%;gap:8px;justify-content:flex-end">${x.targetPrice ? `<span class="tiny muted" data-mkt-wltarget="${x.id}">${targetTxt}</span>` : ""}<button class="btn sm" data-act="wlDel" data-id="${x.id}">Remove</button></span></div>`;
      };
      return `${GF.topbar("Watchlist", { back: true, right: `<button class="iconbtn glass" data-act="mktRefresh" aria-label="Refresh prices">${GF.icon("chart")}</button><button class="iconbtn glass" data-act="wlAdd" aria-label="Add to watchlist">${GF.icon("plus")}</button>` })}
        <p class="small muted">Symbols you watch without owning. Prices use the same delayed Yahoo feed as holdings.</p>
        ${statusBox()}
        ${w.length ? `<div class="list glass">${w.map(row).join("")}</div>` : `<div class="empty glass card"><div class="e">⭐</div><p>Nothing watched yet.</p><button class="btn primary" data-act="wlAdd">Add a symbol</button></div>`}`;
    },
    mount() { GF.mktWatchStart(); GF.mktRefresh().then((r) => { if (r && (r.ok || r.err)) GF.mktApplyToDom(); }); }
  });
  GF.acts.wlAdd = () => {
    const s = { q: "", hits: [], pickedName: "" };
    const draw = () => `<label class="field" style="margin-top:4px"><span>Search NSE / BSE symbol</span><input class="input" id="wl-q" value="${esc(s.q)}" placeholder="RELIANCE, TCS, HDFCBANK…" maxlength="30"></label>
      <div id="wl-hits" style="margin-top:4px">${s.hits.length ? s.hits.map((h) => `<button class="item" data-sym="${esc(h.symbol)}" data-ex="${esc(h.exchange === "BSE" ? "BSE" : "NSE")}" data-name="${esc(h.name || h.symbol)}" style="width:100%;text-align:left">${GF.stockTile(h.symbol, h.name || h.symbol)}<span class="meta"><span class="t">${esc(h.name || h.symbol)}</span><span class="s">${esc(h.symbol)} · ${esc(h.exchange || "")}${h.type ? " · " + esc(h.type) : ""}</span></span></button>`).join("") : `<p class="small muted">Type at least 2 letters, then tap a result. Without the Android app, enter a symbol manually below.</p>`}</div>
      <div id="wl-logo-prev" style="margin-top:8px"></div><div class="grid2" style="margin-top:8px"><label class="field"><span>Or symbol</span><input class="input" id="wl-sym" placeholder="RELIANCE" maxlength="20" style="text-transform:uppercase"></label><label class="field"><span>Exchange</span></label><div class="chips" id="wl-exch">${["NSE", "BSE"].map((k) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${k === "NSE"}">${k}</button>`).join("")}</div></div>
      <label class="field"><span>Target price (₹, optional)</span><input class="input amt" id="wl-tp" inputmode="decimal"></label>
      <div class="errbox" id="wl-err" hidden></div><button class="btn primary block" id="wl-save">Add to watchlist</button>`;
    GF.closeAll(() => GF.sheet({ title: "Add to watchlist", body: draw(), mount(sh) {
      let exch = "NSE", deb = null;
      const updWlPrev = () => { const p = $("#wl-logo-prev", sh), si = $("#wl-sym", sh), qq = $("#wl-q", sh); if (!p || !si) return; const v = si.value.trim(); p.innerHTML = v ? `<span class="row" style="gap:8px;align-items:center">${GF.stockTile(v, s.pickedName || (qq ? qq.value.trim() : ""), "sm")}<span class="small muted">${esc(v.toUpperCase())}</span></span>` : ""; };
      const wlSym0 = $("#wl-sym", sh); if (wlSym0) wlSym0.addEventListener("input", () => { s.pickedName = ""; updWlPrev(); });
      updWlPrev();
      $$("#wl-exch [data-v]", sh).forEach((b) => (b.onclick = () => { exch = b.dataset.v; $$("#wl-exch [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
      const q = $("#wl-q", sh);
      q.oninput = () => { clearTimeout(deb); deb = setTimeout(async () => {
        const query = q.value.trim(); if (query.length < 2) return;
        const r = await GF.mktSearch(query);
        s.hits = r.ok ? r.results : [];
        const host = $("#wl-hits", sh);
        host.innerHTML = s.hits.length ? s.hits.map((h) => `<button class="item" data-sym="${esc(h.symbol)}" data-ex="${esc(h.exchange === "BSE" ? "BSE" : "NSE")}" data-name="${esc(h.name || h.symbol)}" style="width:100%;text-align:left">${GF.stockTile(h.symbol, h.name || h.symbol)}<span class="meta"><span class="t">${esc(h.name || h.symbol)}</span><span class="s">${esc(h.symbol)} · ${esc(h.exchange || "")}</span></span></button>`).join("") : (r.ok ? `<p class="small muted">No matches.</p>` : `<p class="small muted">Search needs the Android app — use the manual symbol below.</p>`);
        $$("#wl-hits [data-sym]", sh).forEach((b) => (b.onclick = () => { $("#wl-sym", sh).value = b.dataset.sym.replace(/\.(NS|BO)$/, ""); s.pickedName = b.dataset.name || ""; q.value = s.pickedName || q.value; exch = b.dataset.ex; $$("#wl-exch [data-v]", sh).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === exch)); host.innerHTML = ""; updWlPrev(); }));
      }, 350); };
      $("#wl-save", sh).onclick = () => {
        const sym = $("#wl-sym", sh).value.trim().toUpperCase();
        const e = $("#wl-err", sh);
        if (!sym) { e.hidden = false; e.textContent = "Enter or pick a symbol."; return; }
        GF.store.upsert("watchlist", { name: s.pickedName || $("#wl-q", sh).value.trim() || sym, symbol: sym, exchange: exch, targetPrice: P($("#wl-tp", sh).value) || null });
        GF.closeAll(() => GF.toast("Added to watchlist"));
        GF.mktRefresh({ force: true }).then(() => GF.mktApplyToDom()).catch(() => {});
      };
    } }));
  };
  GF.acts.wlDel = async (el) => { if (await GF.confirm({ title: "Remove from watchlist?", msg: "", ok: "Remove", danger: true })) GF.store.remove("watchlist", el.dataset.id); };

  /* ================= FINANCIAL HEALTH ================= */
  GF.screen("health", {
    tab: "more", title: () => "Financial health",
    render() {
      const d = GF.store.data, h = GF.healthScore(d);
      if (!h) return `${GF.topbar("Financial health", { back: true })}<div class="empty glass card"><p>Not enough data yet. Add a few transactions and the score appears here — it only uses your own records.</p></div>`;
      const R = 54, CIRC = 2 * Math.PI * R, len = (h.score / 100) * CIRC;
      const col = h.score >= 70 ? "var(--income, #16a34a)" : h.score >= 40 ? "#eab308" : "var(--expense, #dc2626)";
      const recs = [];
      h.parts.forEach((p) => { if (p.pts < p.of * 0.6) recs.push(p); });
      return `${GF.topbar("Financial health", { back: true })}
        <section class="card glass" style="text-align:center;padding:20px">
          <svg viewBox="0 0 140 140" style="width:150px;height:150px" role="img" aria-label="Health score ${h.score} of 100">
            <circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--line)" stroke-width="12"/>
            <circle cx="70" cy="70" r="${R}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${len} ${CIRC}" transform="rotate(-90 70 70)"/>
            <text x="70" y="66" text-anchor="middle" font-size="34" font-weight="700" fill="currentColor">${h.score}</text>
            <text x="70" y="86" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">of 100</text></svg>
          <p class="small muted" style="margin:8px 0 0">Computed from your stored transactions, balances and holdings only. No assumptions, no external data.</p></section>
        <h2 class="h2">What makes up the score</h2>
        <div class="card glass">${h.parts.map((p) => `<div style="margin:8px 0"><div class="between small"><span>${p.k}</span><b>${p.pts}/${p.of}</b></div>${GF.bar((p.pts / p.of) * 100)}<p class="tiny muted" style="margin:4px 0 0">${esc(p.note)}</p></div>`).join("")}</div>
        <h2 class="h2">Worth focusing on</h2>
        ${recs.length ? `<div class="list glass">${recs.map((p) => `<div class="item"><span class="meta"><span class="t">${p.k} — ${p.pts}/${p.of}</span><span class="s">${esc(p.note)}</span></span></div>`).join("")}</div>` : `<div class="card glass"><p class="muted">Nothing weak right now across savings, buffer, debt and diversification.</p></div>`}`;
    }
  });

  /* ================= HOME INTELLIGENCE ================= */
  GF.v5Intel = (data) => {
    const out = [];
    const h = GF.healthScore(data);
    if (h) out.push(["❤️", `Financial health score: ${h.score}/100 — ${h.score >= 70 ? "steady" : h.score >= 40 ? "room to improve" : "needs attention"}.`, "#/health"]);
    const st = C.investStats(data);
    if (st.current > 0) {
      const dayChange = (data.investments || []).reduce((s, i) => s + (GF.holdingCalc(i, st.current || 1).todayChange || 0), 0);
      if (dayChange) out.push(["📈", `Portfolio ${dayChange >= 0 ? "gained" : "lost"} ${num(Math.abs(dayChange))} today. Overall return ${st.pct == null ? "—" : GF.pct(st.pct)}.`, "#/investments"]);
    }
    // Unusual spending: biggest expense this month vs average daily spend.
    const mk = D.monthStart(D.today());
    const txs = (data.transactions || []).filter((t) => t.type === "expense" && C.inRange(t, mk, D.today()) && !t.isSample);
    if (txs.length >= 7) {
      const total = txs.reduce((s, t) => s + t.amount, 0);
      const days = Math.max(1, +D.today().slice(8, 10));
      const avg = total / days, big = txs.slice().sort((a, b) => b.amount - a.amount)[0];
      if (big && big.amount > avg * 5) out.push(["⚠️", `Unusual spend: ${GF.cat(big.categoryId).name} ${num(big.amount)} — over 5× your daily average (${num(Math.round(avg))}).`, "#/tx"]);
    }
    // Bills due in next 7 days.
    const in7 = D.addDays(D.today(), 7);
    const due = (data.bills || []).filter((b) => !b.paid && b.dueDate >= D.today() && b.dueDate <= in7);
    due.slice(0, 2).forEach((b) => out.push(["🧾", `Bill ${b.dueDate === D.today() ? "due today" : "due " + D.short(b.dueDate)}: ${b.name} · ${num(b.amount)}.`, "#/bills"]));
    return out;
  };
  const prevHomeExtras = GF.homeExtras;
  GF.homeExtras = () => {
    const intel = GF.v5Intel(GF.store.data);
    let h = prevHomeExtras ? prevHomeExtras() : "";
    if (!intel.length) return h;
    return `<h2 class="h2">Intelligence <a href="#/health">Health score</a></h2>
      <div class="list glass">${intel.slice(0, 4).map(([i, t, href]) => `<a class="item" href="${href}" style="text-decoration:none;color:inherit"><span class="cat" style="background:var(--glass-3)">${i}</span><span class="meta"><span class="t" style="white-space:normal;font-weight:500;font-size:14px">${esc(t)}</span></span></a>`).join("")}</div><p class="tiny muted" style="text-align:center">From your own records only — nothing estimated.</p>` + h;
  };

  /* More menu entries */
  GF.MORE.unshift(
    ["watchlist", "⭐", "Watchlist", "Symbols you follow"],
    ["health", "❤️", "Financial health", "Score from your own data"]
  );
})();