/* Finance Tracker v5 — LIVE MARKET DATA (NSE/BSE).
   Provider: Yahoo Finance (free, no API key required) via the native Android
   MarketData plugin — the WebView never calls Yahoo directly (CSP + CORS would
   block it) and no API key ever appears in frontend code.
   Honest limits (shown in the UI): Yahoo free quotes are typically delayed
   ~15 min vs the exchange, not true real-time tick data. NSE/BSE trade
   Mon–Fri 09:15–15:30 IST; outside hours the chart ends at the last close.
   If a fetch fails, the last cached price is kept and labelled "Cached".
   A future keyed provider can be plugged in behind GF.mkt.fetchMany without
   changing any screen.
*/
(function () {
  const GF = window.GF;
  const D = GF.D, C = GF.calc, P = GF.toPaise;

  /* ---------- symbols ---------- */
  // NSE → .NS, BSE → .BO. Strip existing suffixes, spaces and "&" → Yahoo spelling.
  GF.yahSym = (symbol, exchange) => {
    let s = String(symbol || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!s) return "";
    s = s.replace(/\.(NS|BO|NSI|BSE)$/i, "");
    s = s.replace(/&/g, "AND");
    const ex = String(exchange || "NSE").toUpperCase();
    return s + (ex === "BSE" ? ".BO" : ".NS");
  };
  GF.isLiveCat = (inv) => inv && (inv.category === "stock" || inv.category === "etf");

  /* ---------- Yahoo chart JSON → quote ---------- */
  // Mirror of the Kotlin MarketParser so the same fixtures test both layers.
  GF.parseYahooChart = (json) => {
    const r = json && json.chart && json.chart.result && json.chart.result[0];
    if (!r) return { ok: false, error: (json && json.chart && json.chart.error) || "no data" };
    const meta = r.meta || {}, q = ((r.indicators || {}).quote || [{}])[0] || {};
    const closes = q.close || [], ts = r.timestamp || [];
    const pts = [];
    for (let i = 0; i < Math.min(ts.length, closes.length); i++) {
      if (closes[i] != null && isFinite(closes[i])) pts.push({ t: ts[i], c: Math.round(closes[i] * 100) });
    }
    const price = meta.regularMarketPrice != null ? Math.round(meta.regularMarketPrice * 100)
      : pts.length ? pts[pts.length - 1].c : null;
    const prev = meta.chartPreviousClose != null ? Math.round(meta.chartPreviousClose * 100)
      : meta.previousClose != null ? Math.round(meta.previousClose * 100) : null;
    if (price == null) return { ok: false, error: "no price in response" };
    const dayChange = prev != null ? price - prev : null;
    return {
      ok: true,
      symbol: meta.symbol || null,
      name: meta.longName || meta.shortName || null,
      exchange: meta.exchangeName || meta.exchange || null,
      price, prevClose: prev, dayChange,
      dayChangePct: dayChange != null && prev ? (dayChange / prev) * 100 : null,
      marketTime: meta.regularMarketTime || null,
      points: pts,
    };
  };

  /* ---------- cache (lives in meta, survives backups) ---------- */
  GF.mktCache = () => { const d = GF.store.data; d.meta.priceCache = d.meta.priceCache || {}; return d.meta.priceCache; };
  GF.mktGet = (sym) => GF.mktCache()[sym] || null;
  GF.mktStoreQuote = (sym, q) => {
    GF.mktCache()[sym] = {
      price: q.price, prevClose: q.prevClose, dayChange: q.dayChange, dayChangePct: q.dayChangePct,
      marketTime: q.marketTime, exchange: q.exchange, name: q.name,
      fetchedAt: Date.now(), status: "delayed",
    };
    GF.store.data.meta.lastPriceSync = Date.now();
  };
  GF.mktMarkError = (sym, err) => {
    const c = GF.mktGet(sym);
    if (c) { c.status = "cached"; c.fetchError = String(err || "unavailable").slice(0, 80); }
  };

  /* ---------- effective price: override > fresh cache > stale cache > entered > invested ---------- */
  const FRESH_MS = 15 * 60 * 1000;
  // Returns {perShare, total, source}: perShare is the price of one unit (paise),
  // total is the holding's current value (paise). Cache/manual prices are per-share;
  // an entered currentValue is a total and is converted.
  GF.effPrice = (inv) => {
    const qty = inv.qty || 0;
    if (inv.manualPrice != null && inv.manualPrice > 0) return { perShare: inv.manualPrice, total: Math.round(qty * inv.manualPrice), source: "override", ts: inv.manualAt || null };
    const sym = GF.isLiveCat(inv) && inv.symbol ? GF.yahSym(inv.symbol, inv.exchange) : null;
    const c = sym ? GF.mktGet(sym) : null;
    if (c && c.price) {
      const fresh = Date.now() - (c.fetchedAt || 0) < FRESH_MS;
      return { perShare: c.price, total: Math.round(qty * c.price), source: fresh ? (c.status === "cached" ? "cached" : "delayed") : "cached", ts: c.fetchedAt, cache: c };
    }
    if (inv.currentValue != null && inv.currentValue !== 0) return { perShare: qty ? Math.round(inv.currentValue / qty) : null, total: inv.currentValue, source: "manual", ts: null };
    if (inv.currentPrice != null && inv.qty != null) return { perShare: inv.currentPrice, total: Math.round(inv.qty * inv.currentPrice), source: "manual", ts: null };
    return { perShare: inv.avgPrice != null ? inv.avgPrice : null, total: inv.invested || 0, source: "invested", ts: null };
  };

  /* Redefine v4 valuation to use the effective (live-or-cached) price. */
  C.invCurrent = (inv) => GF.effPrice(inv).total;
  C.invUnrealized = (inv) => C.invCurrent(inv) - (inv.invested || 0);

  GF.holdingCalc = (inv, portfolioTotal) => {
    const eff = GF.effPrice(inv);
    const current = eff.total, invested = inv.invested || 0, un = current - invested;
    const c = eff.cache;
    return {
      qty: inv.qty != null ? inv.qty : 0,
      avg: inv.avgPrice != null ? inv.avgPrice : (inv.qty ? Math.round(invested / inv.qty) : 0),
      invested, current, un,
      pct: invested > 0 ? (un / invested) * 100 : null,
      alloc: portfolioTotal > 0 ? (current / portfolioTotal) * 100 : 0,
      eff,
      todayChange: c && c.dayChange != null ? Math.round((c.dayChange || 0) * (inv.qty || 0)) : null,
      todayPct: c ? c.dayChangePct : null,
      symbol: inv.symbol || null,
      yahSym: GF.isLiveCat(inv) && inv.symbol ? GF.yahSym(inv.symbol, inv.exchange) : null,
    };
  };

  /* ---------- investment transactions (average-cost) ---------- */
  // Buy adds cost; sell realises P&L vs average cost; dividend is income, never cost.
  GF.applyInvTx = (inv, tx) => {
    const qty0 = inv.qty || 0, avg0 = inv.avgPrice != null ? inv.avgPrice : (qty0 ? Math.round((inv.invested || 0) / qty0) : 0);
    let { qty, invested, avgPrice, realizedPL, dividendTotal } = { qty: qty0, invested: inv.invested || 0, avgPrice: avg0, realizedPL: inv.realizedPL || 0, dividendTotal: inv.dividendTotal || 0 };
    if (tx.kind === "buy") {
      invested += Math.round(tx.qty * tx.price); qty += tx.qty;
      avgPrice = qty > 0 ? Math.round(invested / qty) : 0;
    } else if (tx.kind === "sell") {
      const q = Math.min(tx.qty, qty);
      realizedPL += Math.round(q * tx.price) - Math.round(q * avgPrice);
      qty -= q; invested = Math.round(qty * avgPrice);
      if (!qty) { avgPrice = 0; }
    } else if (tx.kind === "dividend") {
      dividendTotal += tx.amount || 0;
    }
    return { qty, invested, avgPrice: avgPrice || null, realizedPL, dividendTotal };
  };
  GF.recordInvTx = (invId, tx) => {
    const d = GF.store.data, inv = d.investments.find((x) => x.id === invId);
    if (!inv) return null;
    const rec = { id: GF.uid(), invId, date: tx.date || D.today(), kind: tx.kind, qty: tx.qty || 0,
      price: tx.price || 0, amount: tx.amount || (tx.qty && tx.price ? Math.round(tx.qty * tx.price) : 0), note: tx.note || "" };
    const next = GF.applyInvTx(inv, rec);
    Object.assign(inv, next);
    d.invTx.push(rec);
    GF.store.save();
    return rec;
  };

  /* ---------- portfolio snapshots (growth chart data) ---------- */
  GF.recordPortfolioSnapshot = () => {
    const d = GF.store.data; if (!d || !d.meta) return;
    const st = C.investStats(d);
    d.meta.portfolioSnapshots = d.meta.portfolioSnapshots || [];
    const today = D.today(), snaps = d.meta.portfolioSnapshots;
    const entry = { date: today, invested: st.invested, current: st.current, realized: st.realized };
    const i = snaps.findIndex((s) => s.date === today);
    if (i >= 0) snaps[i] = entry; else snaps.push(entry);
    snaps.sort((a, b) => (a.date < b.date ? -1 : 1));
    if (snaps.length > 400) d.meta.portfolioSnapshots = snaps.slice(-400);
  };
  GF.hooks.afterSave = GF.hooks.afterSave || [];
  GF.hooks.afterSave.push(() => { try { GF.recordPortfolioSnapshot(); } catch (e) {} });

  /* ---------- native refresh ---------- */
  GF.mkt = { inflight: null };
  const MD = () => GF.native && GF.native.MarketData;
  GF.mkt.symbolsToFetch = () => {
    const d = GF.store.data;
    const syms = new Map();
    (d.investments || []).filter((i) => GF.isLiveCat(i) && i.symbol).forEach((i) => syms.set(GF.yahSym(i.symbol, i.exchange), i));
    (d.watchlist || []).filter((w) => w.symbol).forEach((w) => { if (!syms.has(GF.yahSym(w.symbol, w.exchange))) syms.set(GF.yahSym(w.symbol, w.exchange), w); });
    return [...syms.keys()];
  };
  /** Refresh cached quotes for every tracked symbol. Throttled to 15 min unless force. Returns {ok, err, count}. */
  GF.mktRefresh = async ({ force } = {}) => {
    const d = GF.store.data;
    if (d.settings.mktAuto === false && !force) return { ok: 0, err: 0, count: 0, skipped: "auto-off" };
    const syms = GF.mkt.symbolsToFetch();
    if (!syms.length) return { ok: 0, err: 0, count: 0 };
    const last = d.meta.lastPriceSync || 0;
    if (!force && Date.now() - last < FRESH_MS) return { ok: 0, err: 0, count: syms.length, skipped: "fresh" };
    if (!MD()) return { ok: 0, err: syms.length, count: syms.length, skipped: "no-native" };
    if (GF.mkt.inflight) return GF.mkt.inflight;
    GF.mkt.inflight = (async () => {
      let ok = 0, err = 0;
      try {
        const r = await MD().fetchMany({ symbols: syms, range: "5d", interval: "15m" });
        const res = r.results || {};
        syms.forEach((s) => {
          const q = res[s];
          if (q && q.ok && q.price) { GF.mktStoreQuote(s, q); ok++; }
          else { GF.mktMarkError(s, q && q.error); err++; }
        });
      } catch (e) { err = syms.length; syms.forEach((s) => GF.mktMarkError(s, e && e.message)); }
      d.meta.lastPriceSync = Date.now();
      GF.store.save();
      GF.mkt.inflight = null;
      return { ok, err, count: syms.length };
    })();
    return GF.mkt.inflight;
  };
  GF.mktChart = async (inv, period) => {
    const RANGES = { "1D": ["1d", "1m"], "1W": ["5d", "15m"], "1M": ["1mo", "1d"], "3M": ["3mo", "1d"], "6M": ["6mo", "1d"], "1Y": ["1y", "1d"], "ALL": ["max", "1mo"] };
    const [range, interval] = RANGES[period] || RANGES["1M"];
    if (!MD() || !inv.symbol) return { ok: false, error: "no-native" };
    try {
      const q = await MD().fetchChart({ symbol: GF.yahSym(inv.symbol, inv.exchange), range, interval });
      return q && q.ok ? { ok: true, points: q.points || [], price: q.price, prevClose: q.prevClose } : { ok: false, error: (q && q.error) || "no data" };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  };
  GF.mktSearch = async (query) => {
    if (!MD()) return { ok: false, error: "no-native", results: [] };
    try { const r = await MD().search({ query }); return { ok: true, results: r.results || [] }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e), results: [] }; }
  };

  /* ---------- market session (IST, Mon–Fri 09:15–15:30) ---------- */
  GF.mktSession = (now = new Date()) => {
    const parts = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t).value;
    const mins = (+get("hour") % 24) * 60 + +get("minute");
    const weekend = ["Sat", "Sun"].includes(get("weekday"));
    const open = !weekend && mins >= 9 * 60 + 15 && mins < 15 * 60 + 30;
    return { open, weekend, mins, label: open ? "Market open" : weekend ? "Market closed (weekend)" : mins < 9 * 60 + 15 ? "Market closed (opens 09:15 IST)" : "Market closed (closed 15:30 IST)" };
  };

  /* ---------- financial health score (0–100, from stored data only) ---------- */
  GF.healthScore = (data) => {
    const txs = data.transactions || [];
    if (txs.length < 5) return null; // needs a real handful of records, demo or own
    const mk = D.monthStart(D.today());
    const cur = C.totals(txs, mk, D.today());
    const parts = [];
    const rate = cur.rate == null ? 0 : Math.max(0, Math.min(100, cur.rate));
    parts.push({ k: "Savings rate", pts: Math.round(rate * 0.4), of: 40, note: cur.rate == null ? "No income this month" : GF.pct(cur.rate) + " of income saved" });
    const bal = C.balances(data);
    const liquid = (data.accounts || []).filter((a) => !a.archived).reduce((s, a) => s + Math.max(0, bal[a.id] || 0), 0);
    const out = cur.expense > 0 ? liquid / (cur.expense / Math.max(1, +D.today().slice(8, 10))) : 0;
    parts.push({ k: "Cash buffer", pts: Math.round(Math.min(30, out * 10)), of: 30, note: out >= 3 ? "3+ months of spending in accounts" : out > 0 ? out.toFixed(1) + " months of spending in accounts" : "No buffer yet" });
    const nw = C.netWorth(data);
    const debt = nw.assets > 0 ? Math.min(20, Math.max(0, (1 - nw.liabilities / nw.assets) * 20)) : 20;
    parts.push({ k: "Debt load", pts: Math.round(debt), of: 20, note: nw.liabilities > 0 ? GF.fmt(nw.liabilities, { force: true }) + " owed vs " + GF.fmt(nw.assets, { force: true }) + " assets" : "No liabilities" });
    const st = C.investStats(data);
    const topShare = st.current > 0 && st.byCat ? Math.max(...Object.values(st.byCat)) / st.current * 100 : 0;
    parts.push({ k: "Diversification", pts: st.current > 0 ? Math.round(Math.max(0, 10 - Math.max(0, topShare - 60) / 4)) : 10, of: 10, note: st.current > 0 ? "Largest category " + Math.round(topShare) + "% of investments" : "No investments yet" });
    return { score: parts.reduce((s, p) => s + p.pts, 0), parts };
  };
})();