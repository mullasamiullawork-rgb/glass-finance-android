// V5 tests: Yahoo fixture parsing, symbol mapping, live-price holding math,
// buy/sell/dividend average-cost accounting, cache fallback, v4→v5 migration,
// health score, market session, and rendering of the new screens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

function boot(storage = {}) {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

const FIXTURE = {
  chart: { result: [{
    meta: { symbol: "RELIANCE.NS", regularMarketPrice: 2500.5, chartPreviousClose: 2400.0, regularMarketTime: 1767513000, exchangeName: "NSI", longName: "Reliance Industries" },
    timestamp: [1767512700, 1767512880, 1767512940],
    indicators: { quote: [{ close: [2498.1, null, 2500.5] }] },
  }] },
};

test("Yahoo chart fixture parses to paise with prev close and points", async () => {
  const w = boot(); await tick();
  const q = w.GF.parseYahooChart(FIXTURE);
  assert.equal(q.ok, true);
  assert.equal(q.price, 250050);
  assert.equal(q.prevClose, 240000);
  assert.equal(q.dayChange, 10050);
  assert.equal(q.exchange, "NSI");
  assert.equal(q.points.length, 2); // null close skipped
  assert.equal(q.points[1].t, 1767512940); assert.equal(q.points[1].c, 250050);
});

test("invalid Yahoo response is rejected, never turned into a price", async () => {
  const w = boot(); await tick();
  assert.equal(w.GF.parseYahooChart({ chart: { result: null, error: "Not Found" } }).ok, false);
  assert.equal(w.GF.parseYahooChart(null).ok, false);
});

test("symbol mapping: NSE→.NS, BSE→.BO, suffixes stripped", async () => {
  const w = boot(); await tick();
  assert.equal(w.GF.yahSym("RELIANCE", "NSE"), "RELIANCE.NS");
  assert.equal(w.GF.yahSym("TCS", "BSE"), "TCS.BO");
  assert.equal(w.GF.yahSym("reliance.ns", "NSE"), "RELIANCE.NS");
  assert.equal(w.GF.yahSym("HDFC BANK", "BSE"), "HDFCBANK.BO");
  assert.equal(w.GF.yahSym("", "NSE"), "");
});

test("holding maths from a live cache price (brief formulas)", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("RELIANCE.NS", GF.parseYahooChart(FIXTURE));
  const inv = { name: "Reliance", category: "stock", symbol: "RELIANCE", exchange: "NSE", qty: 10, avgPrice: 200000, invested: 2000000 };
  const hc = GF.holdingCalc(inv, 2500500);
  assert.equal(hc.current, 2500500);            // 10 × 2500.50
  assert.equal(hc.un, 500500);                  // 2500500 − 2000000
  assert.equal(Math.round(hc.pct * 100) / 100, 25.03);
  assert.equal(hc.eff.source, "delayed");
  assert.equal(hc.alloc, 100);
});

test("effective-price priority: override > cache > entered > invested", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("TCS.NS", GF.parseYahooChart(FIXTURE)); // price 250050
  GF.store.data.meta.priceCache["TCS.NS"].fetchedAt = Date.now() - 60 * 60 * 1000; // stale
  const base = { category: "stock", symbol: "TCS", exchange: "NSE", qty: 2, invested: 400000, currentPrice: 100000 };
  assert.equal(GF.effPrice({ ...base, manualPrice: 300000 }).source, "override");
  const stale = GF.effPrice(base);
  assert.equal(stale.source, "cached");
  assert.equal(stale.total, 500100); // 2 × cached price 250050 paise
  const entered = GF.effPrice({ category: "gold", qty: 1, invested: 500000, currentPrice: 600000 });
  assert.equal(entered.source, "manual");
  assert.equal(entered.total, 600000);
  const none = GF.effPrice({ category: "other", qty: 1, invested: 500000 });
  assert.equal(none.source, "invested");
  assert.equal(none.total, 500000);
});

test("buy/sell/dividend: average-cost realised P&L, dividends are income", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  let inv = { qty: 10, invested: 2000000, avgPrice: 200000, realizedPL: 0, dividendTotal: 0 };
  inv = { ...inv, ...GF.applyInvTx(inv, { kind: "buy", qty: 10, price: 300000, amount: 3000000 }) };
  assert.equal(inv.qty, 20);
  assert.equal(inv.invested, 5000000);
  assert.equal(inv.avgPrice, 250000);
  inv = { ...inv, ...GF.applyInvTx(inv, { kind: "sell", qty: 5, price: 400000, amount: 2000000 }) };
  assert.equal(inv.qty, 15);
  assert.equal(inv.invested, 3750000);
  assert.equal(inv.realizedPL, 750000); // 5×(4000−2500)
  inv = { ...inv, ...GF.applyInvTx(inv, { kind: "dividend", amount: 50000 }) };
  assert.equal(inv.dividendTotal, 50000);
  assert.equal(inv.qty, 15); // dividend never touches cost
  // Oversell clamps to holdings
  inv = { ...inv, ...GF.applyInvTx(inv, { kind: "sell", qty: 999, price: 250000, amount: 250000 * 999 }) };
  assert.equal(inv.qty, 0);
  assert.equal(inv.realizedPL, 750000); // 15×(2500−2500) = 0 extra
});

// v4-shaped ledger (schema 4, investments but no invTx/watchlist/priceCache)
const v4Ledger = () => ({
  schema: 4, accounts: [{ id: "a1", name: "Cash", type: "cash", opening: 100000, archived: false }],
  categories: [{ id: "cat_other", name: "Other", icon: "🧩", kind: "both", color: "#94a3b8", system: true }],
  transactions: [{ id: "t1", type: "income", amount: 500000, categoryId: "cat_other", accountId: "a1", dateTime: "2026-11-30T10:00", merchant: "Allowance", note: "" }],
  budgets: [], goals: [], recurring: [], bills: [], assets: [], liabilities: [], loans: [],
  investments: [{ id: "inv1", name: "Reliance", category: "stock", qty: 5, avgPrice: 200000, invested: 1000000, currentPrice: 240000, broker: "Groww" }],
  settings: { name: "Sami", theme: "system", pin: "hash" },
  meta: { created: "2026-11-26T00:00:00.000Z", seeded: true, rev: 1, networthSnapshots: [] },
});

test("v4 ledger migrates to v5 without losing holdings or transactions", async () => {
  const w = boot({ "glassfinance.v1": JSON.stringify(v4Ledger()) });
  await tick();
  const d = w.GF.store.data;
  assert.equal(d.schema, 5);
  assert.equal(d.invTx.length, 0);
  assert.equal(d.watchlist.length, 0);
  assert.equal(Object.keys(d.meta.priceCache).length, 0);
  assert.equal(d.investments.length, 1);
  assert.equal(d.investments[0].name, "Reliance"); // preserved
  assert.equal(d.transactions.length, 1);          // preserved
  assert.equal(d.settings.pin, "hash");            // settings preserved
  assert.equal(d.settings.mktAuto, true);
});

test("health score is computed from stored data only and bounded 0–100", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  // seeded demo has plenty of transactions
  const h = GF.healthScore(d);
  assert.ok(h, "score present with demo data");
  assert.ok(h.score >= 0 && h.score <= 100);
  assert.equal(h.parts.reduce((s, p) => s + p.pts, 0), h.score);
  assert.equal(h.parts.length, 4);
  // tiny ledger → null, not a fabricated score
  const tiny = GF.emptyData();
  tiny.transactions = [{ id: "x", type: "income", amount: 100, accountId: "a", dateTime: new Date().toISOString(), isSample: true }];
  assert.equal(GF.healthScore(tiny), null);
});

test("market session reports IST hours honestly", async () => {
  const w = boot(); await tick();
  const mon = w.GF.mktSession(new Date("2026-12-07T04:00:00Z")); // Mon 09:30 IST
  assert.equal(mon.open, true);
  const sun = w.GF.mktSession(new Date("2026-12-06T04:00:00Z")); // Sun 09:30 IST
  assert.equal(sun.open, false);
  const pre = w.GF.mktSession(new Date("2026-12-07T02:00:00Z")); // Mon 07:30 IST
  assert.equal(pre.open, false);
});

test("new screens render; non-native refresh gracefully skips", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const d = GF.store.data;
  d.investments.push({ id: "h1", name: "Reliance", category: "stock", symbol: "RELIANCE", exchange: "NSE", qty: 5, avgPrice: 200000, invested: 1000000, broker: "Groww", isSample: true });
  for (const name of ["investments", "watchlist", "health", "invtx"]) {
    w.location.hash = "#/" + name; GF.render();
    const html = w.document.getElementById("view").innerHTML;
    assert.ok(html.length > 100, name + " rendered");
  }
  const inv = d.investments[0];
  w.location.hash = "#/holding/h1"; GF.render();
  assert.match(w.document.getElementById("view").innerHTML, /Current value/);
  const r = await GF.mktRefresh({ force: true });
  assert.equal(r.skipped, "no-native"); // JSDOM has no Capacitor — honest skip, cache kept
  assert.equal(inv.name, "Reliance");   // holdings untouched by failed refresh
});

test("intelligence layer produces items only from real data", async () => {
  const w = boot(); await tick();
  const intel = w.GF.v5Intel(w.GF.store.data);
  assert.ok(Array.isArray(intel));
  intel.forEach(([icon, text]) => { assert.ok(icon && text.length > 5); });
});
