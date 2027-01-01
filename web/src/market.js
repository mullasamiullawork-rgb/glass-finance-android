/* Finance Tracker — LIVE MARKET DATA (NSE/BSE).
   Provider chain (native Android MarketData plugin; the WebView never calls a
   provider directly — CSP + CORS would block it):
   1. EODHD (documented API), only when the user has saved their own key on
      this phone (Settings → Live prices). No key is bundled in the app, and
      the user's key is kept out of GF.store.data so backups never contain it.
   2. Yahoo Finance (free, keyless), trying query2 then query1, as the
      automatic fallback — including when no EODHD key is saved or the free
      EODHD quota is exhausted.
   Honest limits (shown in the UI): both sources are delayed (~15 min for
   Yahoo, 15–20 min for EODHD stocks), never real-time ticks. NSE/BSE trade
   Mon–Fri 09:15–15:30 IST; outside hours the chart ends at the last close.
   If a fetch fails, the last cached price is kept and labelled "Cached".
*/
(function () {
  const GF = window.GF;
  const D = GF.D, C = GF.calc, P = GF.toPaise, esc = GF.esc;

  /* ---------- symbols ---------- */
  // NSE → .NS, BSE → .BO. The base symbol is preserved exactly as the exchange
  // spells it — including "&" (M&M) and "-" (BAJAJ-AUTO) — because Yahoo/EODHD
  // list M&M, not MANDM. Legacy holdings saved by the old "&"→"AND" conversion
  // (MANDM, or the full company name typed as the symbol) are mapped to M&M for
  // fetching only; the stored symbol/name on the holding is never rewritten.
  GF.mktBase = (symbol, name) => {
    let s = String(symbol || "").trim().toUpperCase().replace(/\s+/g, "");
    s = s.replace(/\.(NS|BO|NSI|BSE|NSE)$/i, "").replace(/-(NS|BO)$/i, "");
    const nm = String(name || "").toUpperCase().replace(/\s+/g, "");
    if (s === "MANDM" || s === "MAHINDRA&MAHINDRA" || s === "MAHINDRAANDMAHINDRA" ||
        ((s === "MM" || s === "MAHINDRA" || !s) && nm.includes("MAHINDRA"))) return "M&M";
    if (GF.SYMBOL_ALIASES[s]) return GF.SYMBOL_ALIASES[s];
    // A 6-digit BSE scrip code (500520) is not a Yahoo/EODHD ticker: map it to its BSE trading symbol (M&M)
    // from the bundled Upstox BSE instrument master. Unknown codes stay numeric and are tried on BSE only.
    if (/^\d{6}$/.test(s) && GF.BSE_CODES && GF.BSE_CODES[s]) return GF.BSE_CODES[s];
    return s;
  };
  // Legacy spellings produced by the old "&"→"AND" / "-"-stripping conversion → the exchange's real ticker.
  GF.SYMBOL_ALIASES = { MANDM: "M&M", MANDMFIN: "M&MFIN", JANDKBANK: "J&KBANK", BAJAJAUTO: "BAJAJ-AUTO" };
  GF.isBseCode = (symbol) => /^\d{6}$/.test(String(symbol || "").trim().replace(/\.(BO|BSE|NS|NSE)$/i, ""));
  GF.yahSym = (symbol, exchange, name) => {
    const b = GF.mktBase(symbol, name);
    if (!b) return "";
    // A scrip code is BSE's own number: it always prices on BSE (.BO), whatever exchange the holding says.
    const bse = String(exchange || "NSE").toUpperCase() === "BSE" || GF.isBseCode(symbol);
    return b + (bse ? ".BO" : ".NS");
  };
  /* v8.2 market data keys. The user's own Upstox token and EODHD key live ONLY in the Android Keystore
     (native MarketData.setKey seals them with a non-exportable AES-GCM key; the encrypted prefs file is
     excluded from Android/Google backups). JavaScript never holds a key after saving it: it only knows
     whether one is saved (GF.mktKeys). A key left in localStorage by 7.0.53–8.1 is moved into the
     Keystore on the first start with the native layer, then wiped from localStorage (which was backed up).
     Provider order per symbol: Upstox (live, needs token + ISIN) → EODHD (delayed, needs key) →
     Yahoo (unofficial, delayed) → last cached price with its age → manual value. */
  const LEGACY_EODHD_SLOT = "ft.eodhdKey.v1", KEY_STATUS_SLOT = "ft.mktKeyStatus.v1";
  GF.MKT_PROVIDERS = ["upstox", "eodhd", "yahoo"];
  GF.MKT_NAMES = { upstox: "Upstox", eodhd: "EODHD", yahoo: "Yahoo (unofficial)" };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };
  GF.mktKeys = (() => { try { const o = JSON.parse(ls.get(KEY_STATUS_SLOT) || "{}"); return { upstox: !!o.upstox, eodhd: !!o.eodhd }; } catch (e) { return { upstox: false, eodhd: false }; } })();
  const saveStatus = () => ls.set(KEY_STATUS_SLOT, JSON.stringify(GF.mktKeys));
  const MDn = () => GF.native && GF.native.MarketData;
  GF.mktHasKey = (p) => !!GF.mktKeys[p];
  GF.mktLegacyKeyPending = () => !!String(ls.get(LEGACY_EODHD_SLOT) || "").trim();
  /** Save (or with "" remove) a provider key in the Keystore. Resolves {ok, saved, error}. */
  GF.mktSetKey = async (provider, key) => {
    if (!["upstox", "eodhd"].includes(provider)) return { ok: false, error: "unknown provider" };
    const t = String(key || "").trim();
    const md = MDn();
    if (!md || typeof md.setKey !== "function") return { ok: false, error: "Keys can only be saved in the Android app (secure Keystore)" };
    try { await md.setKey({ provider, key: t }); } catch (e) { return { ok: false, error: (e && e.message) || "could not save the key" }; }
    GF.mktKeys[provider] = !!t; saveStatus();
    if (provider === "eodhd") ls.set(LEGACY_EODHD_SLOT, null);
    return { ok: true, saved: !!t };
  };
  /** Ask the native layer which keys exist (the Keystore is the source of truth) and migrate a legacy key. */
  GF.mktSyncKeys = async () => {
    const md = MDn();
    if (!md) return GF.mktKeys;
    const legacy = String(ls.get(LEGACY_EODHD_SLOT) || "").trim();
    if (legacy && typeof md.setKey === "function") {
      try { await md.setKey({ provider: "eodhd", key: legacy }); ls.set(LEGACY_EODHD_SLOT, null); GF.mktKeys.eodhd = true; saveStatus(); } catch (e) {}
    }
    if (typeof md.keyStatus === "function") {
      try { const r = await md.keyStatus(); GF.mktKeys = { upstox: !!(r && r.upstox), eodhd: !!(r && r.eodhd) }; saveStatus(); } catch (e) {}
    }
    return GF.mktKeys;
  };
  /** Settings → Market data → Test: one real request through the chosen provider. */
  GF.mktTestProvider = async (provider, symbol, isin) => {
    const md = MDn();
    if (!md || typeof md.testProvider !== "function") return { ok: false, error: "Testing needs the Android app" };
    try { return await md.testProvider({ provider, symbol: symbol || "RELIANCE.NS", isin: isin || "INE002A01018" }); } catch (e) { return { ok: false, error: (e && e.message) || "test failed" }; }
  };
  /* Kept for older callers: there is no readable key in JS any more. */
  GF.mktEodhdKey = () => "";
  GF.mktSetEodhdKey = (v) => { GF.mktSetKey("eodhd", v); return ""; };
  GF.mktKind = (eff) => (eff && eff.source === "delayed" ? (eff.provider === "upstox" ? "live" : "delayed") : eff && eff.source === "cached" ? "cached" : eff && (eff.source === "manual" || eff.source === "override") ? "manual" : "none");
  GF.mktBadgeText = (eff) => {
    const k = GF.mktKind(eff);
    if (k === "live") return "Live · Upstox";
    if (k === "delayed") return eff.provider === "eodhd" ? "Delayed · EODHD" : "Delayed · Yahoo";
    if (k === "cached") return "Cached" + (eff.ts ? " · " + GF.mktUpdatedAgo(eff.ts) : "");
    if (k === "manual") return eff.source === "override" ? "Manual override" : "Manual";
    return eff && eff.source === "invested" ? "No price yet" : "";
  };
  /** One badge for a whole portfolio: Live if any holding is live, else Delayed (provider), else Cached. */
  GF.mktPortfolioBadge = (effs) => {
    const kinds = effs.map(GF.mktKind);
    if (kinds.includes("live")) return "Live · " + (kinds.includes("delayed") ? "mixed" : "Upstox");
    const provs = new Set(effs.filter((e) => GF.mktKind(e) === "delayed").map((e) => e.provider || "yahoo"));
    if (provs.size) return "Delayed · " + (provs.size > 1 ? "prices" : provs.has("eodhd") ? "EODHD" : "Yahoo");
    if (kinds.includes("cached")) return "Cached";
    return "";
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
      if (closes[i] != null && isFinite(closes[i]) && closes[i] > 0) {
        const paise = Math.round(closes[i] * 100);
        if (paise > 0) pts.push({ t: ts[i], c: paise });
      }
    }
    // A present-but-zero (or null) regularMarketPrice is not a ₹0 quote: fall back to
    // the last chart point. Mirrors the Kotlin MarketParser exactly.
    const positivePaise = (v) => (v != null && isFinite(v) && v > 0 && Math.round(v * 100) > 0 ? Math.round(v * 100) : null);
    const price = positivePaise(meta.regularMarketPrice) ?? (pts.length ? pts[pts.length - 1].c : null);
    // previousClose is yesterday's close. chartPreviousClose is the close before
    // this chart range began (days earlier for a 5d chart) - prefer previousClose,
    // or "today" change silently becomes a multi-day change. A zero/null
    // previousClose is unusable, so it falls through to chartPreviousClose.
    const prev = positivePaise(meta.previousClose) ?? positivePaise(meta.chartPreviousClose);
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
  GF.mktGet = (sym) => {
    const c = GF.mktCache();
    if (!sym) return null;
    if (c[sym]) return c[sym];
    // Legacy fallback: quotes cached under the old MANDM spelling still serve
    // an M&M holding (and vice versa) until a refresh stores the current form.
    const m = /^(.+)\.(NS|BO)$/.exec(sym);
    if (m) {
      if (m[1] === "M&M" && c["MANDM." + m[2]]) return c["MANDM." + m[2]];
      if (m[1] === "MANDM" && c["M&M." + m[2]]) return c["M&M." + m[2]];
    }
    return null;
  };
  /* Symbol aliases: Yahoo sometimes lists a stock only on one exchange
     (e.g. BSE Ltd answers as BSE.NS while BSE.BO returns 404). The native layer
     retries on the other exchange and reports resolvedSymbol; we remember it
     so later fetches go straight to the symbol that actually answers. */
  GF.mktAliases = () => { const d = GF.store.data; d.meta.symbolAlias = d.meta.symbolAlias || {}; return d.meta.symbolAlias; };
  GF.mktKeyFor = (obj) => {
    if (!obj || !obj.symbol) return null;
    const base = GF.yahSym(obj.symbol, obj.exchange, obj.name);
    return GF.mktAliases()[base] || base;
  };
  GF.mktAttempts = () => { const d = GF.store.data; d.meta.priceAttempts = d.meta.priceAttempts || {}; return d.meta.priceAttempts; };
  GF.mktStoreQuote = (sym, q) => {
    GF.mktCache()[sym] = {
      price: q.price, prevClose: q.prevClose, dayChange: q.dayChange, dayChangePct: q.dayChangePct,
      marketTime: q.marketTime, exchange: q.exchange, name: q.name,
      resolvedSymbol: q.resolvedSymbol || q.symbol || null,
      source: q.source || "yahoo",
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
      return { perShare: c.price, total: Math.round(qty * c.price), source: fresh ? (c.status === "cached" ? "cached" : "delayed") : "cached", ts: c.fetchedAt, provider: c.source || "yahoo", cache: c };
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

  /* ---------- MTF (Margin Trading Facility, Groww-style) ---------- */
  GF.isMTF = (inv) => !!(inv && inv.holdingType === "mtf");
  GF.mtfCalc = (inv, current, invested, data) => {
    if (!GF.isMTF(inv)) return null;
    const st = (data && data.settings) || (GF.store.data && GF.store.data.settings) || {};
    const qty = inv.qty || 0;
    const avgPaise = inv.avgPrice != null ? inv.avgPrice : (qty ? Math.round((invested || 0) / qty) : 0);
    const buyValue = qty && avgPaise ? Math.round(qty * avgPaise) : (invested || 0);
    const marginPct = inv.mtfMarginPct != null ? Number(inv.mtfMarginPct) : null;
    const marginAuto = marginPct != null && isFinite(marginPct) ? Math.round(buyValue * marginPct / 100) : 0;
    const marginPaid = inv.mtfMarginPaid != null ? inv.mtfMarginPaid : marginAuto;
    const funded = Math.max(buyValue - marginPaid, 0);
    const ratePctDay = inv.mtfRatePctPerDay != null ? Number(inv.mtfRatePctPerDay) : (st.mtfRatePctPerDay != null ? Number(st.mtfRatePctPerDay) : 0.041);
    const pledge = inv.mtfPledgeCharge != null ? inv.mtfPledgeCharge : (st.mtfPledgeCharge != null ? st.mtfPledgeCharge : 2000);
    let endDate = D.today();
    if (!qty && data && Array.isArray(data.invTx)) {
      const sells = data.invTx.filter((t) => t.invId === inv.id && t.kind === "sell" && t.date).map((t) => t.date).sort();
      if (sells.length) endDate = sells[sells.length - 1];
    }
    let days = 0;
    try { days = Math.max(0, D.diffDays(inv.date || endDate, endDate) || 0); } catch (e) { days = 0; }
    const interest = Math.round(funded * (ratePctDay || 0) / 100 * days);
    const grossUnrealised = (current || 0) - (invested || 0);
    const net = grossUnrealised - interest - (pledge || 0);
    const breakevenPerShare = qty > 0 ? Math.round(((invested || 0) + interest + (pledge || 0)) / qty) : null;
    return { buyValue, marginPct, marginAuto, marginPaid, funded, ratePctDay, pledge: pledge || 0, days, interest, grossUnrealised, net, breakevenPerShare, endDate };
  };

  /* ---------- SINGLE SOURCE OF TRUTH: portfolio stats ---------- */
  GF.portfolioStats = (data) => {
    data = data || GF.store.data || {};
    const invs = data.investments || [];
    let invested = 0, current = 0, realized = 0, todayChange = null;
    const byCat = {}, holdings = [];
    const mtf = { marginPaid: 0, funded: 0, interest: 0, pledge: 0, count: 0 };
    invs.forEach((i) => {
      const eff = GF.effPrice(i);
      const cur = eff.total, invAmt = i.invested || 0, un = cur - invAmt;
      invested += invAmt; current += cur; realized += i.realizedPL || 0;
      const k = i.category || "other"; byCat[k] = (byCat[k] || 0) + cur;
      const c = eff.cache;
      const tchg = c && c.dayChange != null ? Math.round((c.dayChange || 0) * (i.qty || 0)) : null;
      if (tchg != null) todayChange = (todayChange || 0) + tchg;
      const m = GF.mtfCalc(i, cur, invAmt, data);
      if (m) { mtf.marginPaid += m.marginPaid; mtf.funded += m.funded; mtf.interest += m.interest; mtf.pledge += m.pledge; mtf.count++; }
      holdings.push({ inv: i, eff, current: cur, invested: invAmt, unrealised: un, todayChange: tchg, mtf: m });
    });
    const unrealized = current - invested;
    const pct = invested > 0 ? (unrealized / invested) * 100 : null;
    const sortedInv = [...invs].sort((a, b) => (GF.effPrice(b).total - (b.invested || 0)) - (GF.effPrice(a).total - (a.invested || 0)));
    const allocPcts = {};
    if (current > 0) {
      const keys = Object.keys(byCat).filter((k) => byCat[k] > 0);
      let assigned = 0;
      const rows = keys.map((k) => { const exact = byCat[k] / current * 100; const base = Math.floor(exact); assigned += base; return { k, base, rem: exact - base }; });
      rows.sort((a, b) => b.rem - a.rem);
      let left = 100 - assigned;
      rows.forEach((r) => { allocPcts[r.k] = r.base + (left > 0 ? 1 : 0); if (left > 0) left--; });
    }
    holdings.forEach((h) => { h.alloc = current > 0 ? (h.current / current) * 100 : 0; });
    return { invested, current, unrealized, realized, totalPL: unrealized + realized, pct, best: sortedInv[0] || null, worst: sortedInv[sortedInv.length - 1] || null, byCat, count: invs.length, todayChange, holdings, allocPcts, mtf };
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
  GF.hooks.beforeSave = GF.hooks.beforeSave || [];
  GF.hooks.beforeSave.push(() => { try { GF.recordPortfolioSnapshot(); } catch (e) {} });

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
  /* ISIN per fetched symbol (holdings/watchlist that carry one) so Upstox can price them. */
  GF.mkt.isinsFor = (syms) => {
    const d = GF.store.data, out = {};
    [...(d.investments || []), ...(d.watchlist || [])].forEach((x) => { const k = x && x.symbol ? GF.mktKeyFor(x) : null; const isin = String((x && x.isin) || "").trim().toUpperCase(); if (k && syms.includes(k) && /^IN[A-Z0-9]{10}$/.test(isin) && !out[k]) out[k] = isin; });
    return out;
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
        await GF.mktSyncKeys();
        const isins = GF.mkt.isinsFor(syms);
        const r = await MD().fetchMany({ symbols: syms, range: "5d", interval: "15m", ...(Object.keys(isins).length ? { isins } : {}) });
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
      if (ok > 0) { d.meta.lastPriceSync = Date.now(); try { GF.recordPortfolioSnapshot(); } catch (e) {} }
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
    const chain = [GF.mktHasKey("upstox") ? "Upstox live (holdings with an ISIN)" : null, GF.mktHasKey("eodhd") ? "EODHD first (your key, in the phone's secure Keystore)" : null].filter(Boolean);
    const srcText = chain.length ? "Prices: " + chain.join(", then ") + ", with Yahoo fallback (unofficial, NSE/BSE, typically delayed ~15 min vs the exchange), then the last cached price" : "Prices: Yahoo Finance (unofficial, NSE/BSE), typically delayed ~15 min vs the exchange";
    return `<p class="tiny muted" style="margin:6px 0 0">${srcText} · ${esc(ses.label)} · ${bits.join(" · ")}${syms.length ? " · " + syms.length + " symbol" + (syms.length === 1 ? "" : "s") : ""}. Tap Refresh any time; failed symbols keep their last price and are labelled.</p>`;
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
    try { GF.recordPortfolioSnapshot(); } catch (e) {}
    setText("#pf-total", GF.fmt(st.current));
    setText("#pf-invested", GF.fmt(st.invested));
    { const el = root.querySelector("#pf-unrealized"); if (el) { el.textContent = (st.unrealized < 0 ? "\u2212" : "+") + GF.fmt(Math.abs(st.unrealized)); el.className = "amt " + (st.unrealized < 0 ? "exp" : "inc"); } }
    { const el = root.querySelector("#pf-realized"); if (el) { el.textContent = (st.realized < 0 ? "\u2212" : "+") + GF.fmt(Math.abs(st.realized)); el.className = "amt " + (st.realized < 0 ? "exp" : "inc"); } }
    setText("#pf-return", st.pct == null ? "Overall return \u2014" : "Overall return " + GF.pct(st.pct));
    setText("#pf-today", st.todayChange ? "Today " + (st.todayChange >= 0 ? "+" : "\u2212") + GF.fmt(Math.abs(st.todayChange), { force: true }) : "Today \u2014");
    setText("#pf-count", st.count + " holding" + (st.count === 1 ? "" : "s"));
    { const el = root.querySelector("#pf-chart"); if (el && GF.pfSparkline) el.innerHTML = GF.pfSparkline((d.meta && d.meta.portfolioSnapshots) || []); }
    { const el = root.querySelector("#pf-alloc"); if (el && GF.pfAllocHtml) el.innerHTML = GF.pfAllocHtml(st); }
    { const el = root.querySelector("#pf-mtf"); if (el && GF.pfMtfHtml) el.innerHTML = GF.pfMtfHtml(st); }
    { const el = root.querySelector("#pf-badge"); if (el) { const effs = (d.investments || []).map((x) => GF.effPrice(x)); const live = effs.some((e) => e.source === "delayed" || e.source === "cached"); el.textContent = live ? GF.mktPortfolioBadge(effs) : ""; el.style.display = live ? "" : "none"; } }
    (d.investments || []).forEach((inv) => {
      const hc = GF.holdingCalc(inv, st.current || 1);
      setAll("cur", inv.id, GF.fmt(hc.current, { force: true }));
      setAllHtml("pl", inv.id, GF.mktPlHtml(hc.un, hc.pct));
      setAll("today", inv.id, hc.todayChange != null ? " · today " + (hc.todayChange >= 0 ? "+" : "−") + GF.fmt(Math.abs(hc.todayChange), { force: true }) : "");
      setAll("badge", inv.id, GF.mktBadgeText(hc.eff));
      const rowEl = root.querySelector(`a[data-sort-value][href="#/holding/${inv.id}"]`);
      if (rowEl) { rowEl.dataset.sortValue = hc.current; rowEl.dataset.sortPl = hc.un; rowEl.dataset.sortToday = hc.todayChange || 0; }
      setAll("upd", inv.id, hc.eff.ts && (hc.eff.source === "delayed" || hc.eff.source === "cached") ? " · upd " + GF.mktUpdatedAgo(hc.eff.ts) : "");
      setAll("alloc", inv.id, GF.pct(hc.alloc));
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
        setText("#hold-badge", GF.mktBadgeText(hc.eff));
        setText("#hold-today", hc.todayChange != null ? "Today: " + (hc.todayChange >= 0 ? "+" : "−") + GF.fmt(Math.abs(hc.todayChange), { force: true }) + (hc.todayPct != null ? " (" + (hc.todayPct >= 0 ? "+" : "") + Number(hc.todayPct).toFixed(2) + "%)" : "") : "");
        setText("#hold-alloc", GF.pct(hc.alloc) + " of portfolio");
        { const el = root.querySelector("#hold-mtf"); if (el && GF.pfHoldMtfHtml) el.innerHTML = GF.pfHoldMtfHtml(inv, hc, d); }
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
    const daysElapsed = Math.max(1, +D.today().slice(8, 10));
    const monthlySpend = (cur.expense / daysElapsed) * 30;
    const months = monthlySpend > 0 ? liquid / monthlySpend : 0;
    parts.push({ k: "Cash buffer", pts: Math.round(Math.min(30, months * 10)), of: 30, note: months >= 3 ? "3+ months of spending in accounts" : months > 0 ? months.toFixed(1) + " months of spending in accounts" : "No buffer yet" });
    const nw = C.netWorth(data);
    const debt = nw.assets > 0 ? Math.min(20, Math.max(0, (1 - nw.liabilities / nw.assets) * 20)) : 20;
    parts.push({ k: "Debt load", pts: Math.round(debt), of: 20, note: nw.liabilities > 0 ? GF.fmt(nw.liabilities, { force: true }) + " owed vs " + GF.fmt(nw.assets, { force: true }) + " assets" : "No liabilities" });
    const st = C.investStats(data);
    const topShare = st.current > 0 && st.byCat ? Math.max(...Object.values(st.byCat)) / st.current * 100 : 0;
    parts.push({ k: "Diversification", pts: st.current > 0 ? Math.round(Math.max(0, 10 - Math.max(0, topShare - 60) / 4)) : 10, of: 10, note: st.current > 0 ? "Largest category " + Math.round(topShare) + "% of investments" : "No investments yet" });
    return { score: parts.reduce((s, p) => s + p.pts, 0), parts };
  };
  /* Move a legacy localStorage EODHD key into the Keystore as soon as the native layer is up. */
  try { setTimeout(() => { if (GF.native && GF.native.MarketData) GF.mktSyncKeys().catch(() => {}); }, 0); } catch (e) {}
})();