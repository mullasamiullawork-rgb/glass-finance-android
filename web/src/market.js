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
  const D = GF.D, C = GF.calc, P = GF.toPaise, esc = GF.esc;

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
    // previousClose is yesterday's close. chartPreviousClose is the close before
    // this chart range began (days earlier for a 5d chart) - prefer previousClose,
    // or "today" change silently becomes a multi-day change.
    const prev = meta.previousClose != null ? Math.round(meta.previousClose * 100)
      : meta.chartPreviousClose != null ? Math.round(meta.chartPreviousClose * 100) : null;
    if (price == null) return { ok: false, error: "no price in response" };
    const dayChange = prev != null ? price - prev : null;
    return {
      ok: true,
      symbol: meta.symbol || null,
      resolvedSymbol: meta.symbol || null,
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
  /* Symbol aliases: Yahoo sometimes lists a stock only on one exchange
     (e.g. BSE Ltd answers as BSE.NS while BSE.BO returns 404). The native layer
     retries on the other exchange and reports resolvedSymbol; we remember it
     so later fetches go straight to the symbol that actually answers. */
  GF.mktAliases = () => { const d = GF.store.data; d.meta.symbolAlias = d.meta.symbolAlias || {}; return d.meta.symbolAlias; };
  GF.mktKeyFor = (obj) => {
    if (!obj || !obj.symbol) return null;
    const base = GF.yahSym(obj.symbol, obj.exchange);
    return GF.mktAliases()[base] || base;
  };
  GF.mktAttempts = () => { const d = GF.store.data; d.meta.priceAttempts = d.meta.priceAttempts || {}; return d.meta.priceAttempts; };
  GF.mktStoreQuote = (sym, q) => {
    GF.mktCache()[sym] = {
      price: q.price, prevClose: q.prevClose, dayChange: q.dayChange, dayChangePct: q.dayChangePct,
      marketTime: q.marketTime, exchange: q.exchange, name: q.name,
      resolvedSymbol: q.resolvedSymbol || q.symbol || null,
      fetchedAt: Date.now(), status: "delayed",
    };
    GF.store.data.meta.lastPriceSync = Date.now();
  };
  GF.mktMarkError = (sym, err) => {
    const c = GF.mktGet(sym);
    GF.mktAttempts()[sym] = Date.now();
    if (c) { c.status = "cached"; c.lastTryAt = Date.now(); c.fetchError = String(err || "unavailable").slice(0, 80); }
  };

  /* ---------- effective price: override > fresh cache > stale cache > entered > invested ---------- */
  const FRESH_MS = 15 * 60 * 1000;
  // Returns {perShare, total, source}: perShare is the price of one unit (paise),
  // total is the holding's current value (paise). Cache/manual prices are per-share;
  // an entered currentValue is a total and is converted.
  GF.effPrice = (inv) => {
    const qty = inv.qty || 0;
    if (inv.manualPrice != null && inv.manualPrice > 0) return { perShare: inv.manualPrice, total: Math.round(qty * inv.manualPrice), source: "override", ts: inv.manualAt || null };
    const sym = GF.isLiveCat(inv) && inv.symbol ? GF.mktKeyFor(inv) : null;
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
      yahSym: GF.isLiveCat(inv) && inv.symbol ? GF.mktKeyFor(inv) : null,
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
  GF.mkt = { inflight: null, watchTimer: null };
  GF.mktMarketScreens = ["investments", "watchlist", "holding"];
  const MD = () => GF.native && GF.native.MarketData;
  GF.mkt.symbolsToFetch = () => {
    const d = GF.store.data;
    const syms = new Map();
    (d.investments || []).filter((x) => GF.isLiveCat(x) && x.symbol).forEach((x) => { const k = GF.mktKeyFor(x); if (k && !syms.has(k)) syms.set(k, x); });
    (d.watchlist || []).filter((w) => w.symbol).forEach((w) => { const k = GF.mktKeyFor(w); if (k && !syms.has(k)) syms.set(k, w); });
    return [...syms.keys()];
  };
  /* Refresh cadence (per symbol, not one global gate): Yahoo's own prices are
     delayed ~15 min, but that delayed stream still moves during the session,
     so re-check every 3 min while the market is open and every 30 min when it
     is not. A symbol with no price yet, or whose last try failed, retries at
     most every 3 min automatically - a manual refresh always retries at once.
     The old code gated everything on one global lastPriceSync that even a
     fully failed attempt refreshed, so one bad try blocked tracking for 15 min. */
  GF.mktDueMs = () => (GF.mktSession().open ? 3 * 60 * 1000 : 30 * 60 * 1000);
  GF.mktIsDue = (sym, now = Date.now()) => {
    const c = GF.mktGet(sym);
    if (!c || !c.price) return now - (GF.mktAttempts()[sym] || 0) >= 3 * 60 * 1000;
    if (c.fetchError) return now - (c.lastTryAt || c.fetchedAt || 0) >= 3 * 60 * 1000;
    return now - (c.fetchedAt || 0) >= GF.mktDueMs();
  };
  GF.mktDue = (syms) => (syms || []).filter((x) => GF.mktIsDue(x));
  GF.mktUpdatedAgo = (ts) => {
    if (!ts) return "";
    const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    return Math.round(mins / 60) + "h ago";
  };
  /** Refresh cached quotes for every due tracked symbol. Returns {ok, err, count, total}. */
  GF.mktRefresh = async ({ force } = {}) => {
    const d = GF.store.data;
    if (d.settings.mktAuto === false && !force) return { ok: 0, err: 0, count: 0, total: 0, skipped: "auto-off" };
    const all = GF.mkt.symbolsToFetch();
    if (!all.length) return { ok: 0, err: 0, count: 0, total: 0 };
    const syms = force ? all : GF.mktDue(all);
    if (!syms.length) return { ok: 0, err: 0, count: 0, total: all.length, skipped: "fresh" };
    if (!MD()) return { ok: 0, err: syms.length, count: syms.length, total: all.length, skipped: "no-native" };
    if (GF.mkt.inflight && (!force || GF.mkt.inflightForce)) return GF.mkt.inflight;
    if (GF.mkt.inflight) return GF.mkt.inflight.then(() => GF.mktRefresh({ force: true }));
    GF.mkt.inflight = (async () => {
      let ok = 0, err = 0;
      try {
        const r = await MD().fetchMany({ symbols: syms, range: "5d", interval: "15m" });
        const res = r.results || {};
        syms.forEach((s) => {
          const q = res[s];
          if (q && q.ok && q.price) {
            const resolved = q.resolvedSymbol || q.symbol;
            GF.mktStoreQuote(resolved || s, q); ok++;
            if (resolved && resolved !== s) GF.mktAliases()[s] = resolved;
          } else { GF.mktMarkError(s, q && q.error); err++; }
        });
      } catch (e) { err = syms.length; syms.forEach((s) => GF.mktMarkError(s, e && e.message)); }
      d.meta.lastPriceAttempt = Date.now();
      if (ok > 0) d.meta.lastPriceSync = Date.now();
      GF.store.save(true); // silent: a price cache save must not re-render (blink) the screen
      GF.mkt.inflight = null; GF.mkt.inflightForce = false;
      return { ok, err, count: syms.length, total: all.length };
    })();
    GF.mkt.inflightForce = !!force;
    return GF.mkt.inflight;
  };
  GF.mktStatusHtml = () => {
    const d = GF.store.data, ses = GF.mktSession();
    const last = d.meta.lastPriceSync, att = d.meta.lastPriceAttempt;
    const syms = GF.mkt.symbolsToFetch();
    const failed = syms.filter((s) => { const c = GF.mktGet(s); return c && c.fetchError; }).length;
    const missing = syms.filter((s) => { const c = GF.mktGet(s); return !c || !c.price; }).length;
    const fmtT = (ts) => new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    const bits = ["last updated " + (last ? fmtT(last) + " (" + GF.mktUpdatedAgo(last) + ")" : "never")];
    if (att && att !== last) bits.push("last try " + fmtT(att));
    if (failed) bits.push(failed + " not updated - cached price kept");
    else if (missing) bits.push(missing + " waiting for a first price");
    return `<p class="tiny muted" style="margin:6px 0 0">Prices: Yahoo Finance (NSE/BSE), typically delayed ~15 min vs the exchange · ${esc(ses.label)} · ${bits.join(" · ")}${syms.length ? " · " + syms.length + " symbol" + (syms.length === 1 ? "" : "s") : ""}. Tap Refresh any time; failed symbols keep their last price and are labelled.</p>`;
  };
  GF.mktPlHtml = (un, pct) => `<span class="${un < 0 ? "exp" : "inc"}">${un >= 0 ? "+" : "−"}${GF.fmt(Math.abs(un), { force: true })}${pct == null ? "" : " (" + GF.pct(pct) + ")"}</span>`;
  /* Patch refreshed prices into the visible screen node-by-node. No re-render,
     no scroll jump, no blink — the list simply settles to the new values. */
  GF.mktApplyToDom = () => {
    const root = document.getElementById("view");
    if (!root) return false;
    const setText = (sel, txt) => { const el = root.querySelector(sel); if (el) el.textContent = txt; };
    const setHtml = (sel, html) => { const el = root.querySelector(sel); if (el) el.innerHTML = html; };
    const setAll = (attr, id, txt) => root.querySelectorAll(`[data-mkt-${attr}="${id}"]`).forEach((el) => { el.textContent = txt; });
    const setAllHtml = (attr, id, html) => root.querySelectorAll(`[data-mkt-${attr}="${id}"]`).forEach((el) => { el.innerHTML = html; });
    const d = GF.store.data, st = C.investStats(d);
    setText("#pf-total", GF.fmt(st.current));
    (d.investments || []).forEach((inv) => {
      const hc = GF.holdingCalc(inv, st.current || 1);
      setAll("cur", inv.id, GF.fmt(hc.current, { force: true }));
      setAllHtml("pl", inv.id, GF.mktPlHtml(hc.un, hc.pct));
      setAll("today", inv.id, hc.todayChange != null ? " · today " + (hc.todayChange >= 0 ? "+" : "−") + GF.fmt(Math.abs(hc.todayChange), { force: true }) : "");
      setAll("badge", inv.id, ({ delayed: "Delayed · Yahoo", cached: "Cached price", manual: "Manual price", override: "Manual override", invested: "No price yet" })[hc.eff.source] || "");
      const rowEl = root.querySelector(`a[data-sort-value][href="#/holding/${inv.id}"]`);
      if (rowEl) { rowEl.dataset.sortValue = hc.current; rowEl.dataset.sortPl = hc.un; rowEl.dataset.sortToday = hc.todayChange || 0; }
      setAll("upd", inv.id, hc.eff.ts && (hc.eff.source === "delayed" || hc.eff.source === "cached") ? " · upd " + GF.mktUpdatedAgo(hc.eff.ts) : "");
    });
    (d.watchlist || []).forEach((w) => {
      const c = GF.mktGet(GF.mktKeyFor(w));
      setAll("wlprice", w.id, c ? GF.fmt(c.price, { force: true }) : "—");
      setAllHtml("wlday", w.id, c && c.dayChange != null ? `<span class="small ${c.dayChange < 0 ? "exp" : "inc"}">${c.dayChange >= 0 ? "+" : "−"}${GF.fmt(Math.abs(c.dayChange), { force: true })}${c.dayChangePct != null ? " (" + (c.dayChangePct >= 0 ? "+" : "") + Number(c.dayChangePct).toFixed(2) + "%)" : ""}</span>` : "");
      setAll("wlstate", w.id, c ? (c.status === "cached" ? "Cached" : "Delayed") + (c.fetchError ? " · update failed" : "") : "no price yet");
      if (w.targetPrice) {
        const hit = !!(c && c.price && c.price >= w.targetPrice);
        setAll("wltarget", w.id, !c ? "" : hit ? "🎯 Target hit" : "target " + GF.fmt(w.targetPrice, { force: true }) + " · " + GF.fmt(w.targetPrice - c.price, { force: true }) + " to go");
      }
    });
    const route = GF.route ? GF.route() : null;
    if (route && route.name === "holding" && route.param) {
      const inv = (d.investments || []).find((x) => x.id === route.param);
      if (inv) {
        const hc = GF.holdingCalc(inv, st.current || 1);
        setText("#hold-cur-val", GF.fmt(hc.current));
        setText("#hold-price-now", hc.eff.perShare != null ? GF.fmt(hc.eff.perShare, { force: true }) : "—");
        setHtml("#hold-pl", GF.mktPlHtml(hc.un, hc.pct));
        setText("#hold-badge", ({ delayed: "Delayed · Yahoo", cached: "Cached price", manual: "Manual price", override: "Manual override", invested: "No price yet" })[hc.eff.source] || "");
        setText("#hold-today", hc.todayChange != null ? "Today: " + (hc.todayChange >= 0 ? "+" : "−") + GF.fmt(Math.abs(hc.todayChange), { force: true }) + (hc.todayPct != null ? " (" + (hc.todayPct >= 0 ? "+" : "") + Number(hc.todayPct).toFixed(2) + "%)" : "") : "");
      }
    }
    setHtml("#mkt-status", GF.mktStatusHtml());
    return true;
  };
  /* While a market screen is visible, quietly re-check prices every minute
     (the per-symbol due rules decide what actually fetches) and patch the
     numbers in place. Leaving the screen stops the timer. */
  GF.mktWatchStart = () => {
    GF.mktWatchStop();
    // Headless test DOMs have no page lifecycle; a leaked 60s timer there would
    // keep the test process alive forever. Real WebViews/Android browsers run it.
    if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "")) return;
    GF.mkt.watchTimer = setInterval(() => { GF.mktRefresh().then(() => GF.mktApplyToDom()).catch(() => {}); }, 60000);
    try { if (GF.mkt.watchTimer && GF.mkt.watchTimer.unref) GF.mkt.watchTimer.unref(); } catch (e) {}
  };
  GF.mktWatchStop = () => { if (GF.mkt.watchTimer) { clearInterval(GF.mkt.watchTimer); GF.mkt.watchTimer = null; } };
  GF.hooks.beforeRender = GF.hooks.beforeRender || [];
  GF.hooks.beforeRender.push((name) => { if (!GF.mktMarketScreens.includes(name)) GF.mktWatchStop(); });
  GF.hooks.boot = GF.hooks.boot || [];
  GF.hooks.boot.push(() => { GF.mktRefresh().catch(() => {}); });
  GF.hooks.resume = GF.hooks.resume || [];
  GF.hooks.resume.push(() => { GF.mktRefresh().then(() => GF.mktApplyToDom()).catch(() => {}); });
  GF.hooks.appState = GF.hooks.appState || [];
  GF.hooks.appState.push((active) => { if (active) GF.mktRefresh().then(() => GF.mktApplyToDom()).catch(() => {}); });

  GF.mktChart = async (inv, period) => {
    const RANGES = { "1D": ["1d", "1m"], "1W": ["5d", "15m"], "1M": ["1mo", "1d"], "3M": ["3mo", "1d"], "6M": ["6mo", "1d"], "1Y": ["1y", "1d"], "ALL": ["max", "1mo"] };
    const [range, interval] = RANGES[period] || RANGES["1M"];
    if (!MD() || !inv.symbol) return { ok: false, error: "no-native" };
    try {
      const q = await MD().fetchChart({ symbol: GF.mktKeyFor(inv) || GF.yahSym(inv.symbol, inv.exchange), range, interval });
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