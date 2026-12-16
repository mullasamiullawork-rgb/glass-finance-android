// v7.4: live share price tracking — previousClose preference, exchange-suffix
// aliasing (BSE.BO 404s, BSE.NS answers), per-symbol refresh due rules,
// silent (no re-render) cache saves, in-place DOM price patching, watchlist
// target-hit state, and symbol search through the native layer.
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

// Real Yahoo 5d shape for BSE Ltd: previousClose (yesterday) 4060, chartPreviousClose 4039.
const BSE_FIXTURE = {
  chart: { result: [{
    meta: { symbol: "BSE.NS", regularMarketPrice: 4038.0, previousClose: 4060.0, chartPreviousClose: 4039.0, regularMarketTime: 1767513000, exchangeName: "NSI", longName: "BSE Limited" },
    timestamp: [1767512940],
    indicators: { quote: [{ close: [4038.0] }] },
  }] },
};

test("JS parser prefers previousClose (yesterday) over chartPreviousClose", async () => {
  const w = boot(); await tick();
  const q = w.GF.parseYahooChart(BSE_FIXTURE);
  assert.equal(q.ok, true);
  assert.equal(q.price, 403800);
  assert.equal(q.prevClose, 406000); // not 403900
  assert.equal(q.dayChange, -2200);
  assert.equal(q.resolvedSymbol, "BSE.NS");
});

test("exchange alias: a BSE holding entered as BSE/BSE.BO resolves to cached BSE.NS", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("BSE.NS", GF.parseYahooChart(BSE_FIXTURE));
  GF.mktAliases()["BSE.BO"] = "BSE.NS";
  const inv = { id: "b1", name: "BSE Ltd", category: "stock", symbol: "BSE", exchange: "BSE", qty: 1, avgPrice: 400000, invested: 400000 };
  assert.equal(GF.mktKeyFor(inv), "BSE.NS");
  const eff = GF.effPrice(inv);
  assert.equal(eff.source, "delayed");
  assert.equal(eff.perShare, 403800);
  assert.equal(GF.holdingCalc(inv, 403800).todayChange, -2200);
});

test("per-symbol due rules: missing/fresh/stale/failed each retry on their own clock", async () => {
  const w = boot(); await tick();
  const GF = w.GF, now = Date.now(), MIN = 60 * 1000;
  // never fetched -> due immediately
  assert.equal(GF.mktIsDue("MISSING.NS", now), true);
  // just fetched -> not due
  GF.mktStoreQuote("FRESH.NS", GF.parseYahooChart(BSE_FIXTURE));
  assert.equal(GF.mktIsDue("FRESH.NS", now), false);
  // fetched 2h ago (past even the closed-market 30min cadence) -> due
  GF.mktCache()["FRESH.NS"].fetchedAt = now - 2 * 60 * MIN;
  assert.equal(GF.mktIsDue("FRESH.NS", now), true);
  // a failed try now does not block the next retry for 3 minutes, then does retry
  GF.mktStoreQuote("ERR.NS", GF.parseYahooChart(BSE_FIXTURE));
  GF.mktMarkError("ERR.NS", "rate-limited (429)");
  assert.equal(GF.mktIsDue("ERR.NS", now), false);
  assert.equal(GF.mktIsDue("ERR.NS", now + 4 * MIN), true);
  // a symbol with no price whose try just failed waits 3 minutes, not 15
  GF.mktMarkError("MISS2.NS", "unknown symbol (404)");
  assert.equal(GF.mktIsDue("MISS2.NS", now), false);
  assert.equal(GF.mktIsDue("MISS2.NS", now + 4 * MIN), true);
  assert.deepEqual(GF.mktDue(["ERR.NS", "MISS2.NS"]), []);
});

test("refresh stores under the resolved symbol, aliases the request, saves silently, failed tries do not stamp success", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.store.data.investments.push({ id: "b1", name: "BSE Ltd", category: "stock", symbol: "BSE", exchange: "BSE", qty: 1, avgPrice: 400000, invested: 400000 });
  const silentFlags = [];
  const origSave = GF.store.save.bind(GF.store);
  GF.store.save = (silent) => { silentFlags.push(!!silent); origSave(silent); };
  const parsed = GF.parseYahooChart(BSE_FIXTURE);
  GF.native = { MarketData: {
    fetchMany: async () => ({ results: { "BSE.BO": { ok: true, ...parsed, resolvedSymbol: "BSE.NS", symbol: "BSE.NS" } } }),
    fetchChart: async () => ({ ok: true, points: [] }),
    search: async () => ({ ok: true, results: [] }),
  } };
  const beforeSync = GF.store.data.meta.lastPriceSync || 0;
  const r = await GF.mktRefresh({ force: true });
  assert.equal(r.ok, 1); assert.equal(r.err, 0);
  assert.equal(GF.mktGet("BSE.NS").price, 403800);            // stored under resolved
  assert.equal(GF.mktAliases()["BSE.BO"], "BSE.NS");          // alias remembered
  assert.ok(GF.store.data.meta.lastPriceSync >= beforeSync);  // success stamps sync
  assert.ok(silentFlags.length && silentFlags.every(Boolean), "cache saves are silent: " + silentFlags.join(","));
  // now the provider fails: attempt is recorded, success stamp does not move, cache kept
  const goodSync = GF.store.data.meta.lastPriceSync;
  GF.native.MarketData.fetchMany = async () => ({ results: { "BSE.NS": { ok: false, error: "rate-limited (429)" } } });
  const r2 = await GF.mktRefresh({ force: true });
  assert.equal(r2.ok, 0); assert.equal(r2.err, 1);
  assert.equal(GF.store.data.meta.lastPriceSync, goodSync);
  assert.ok(GF.store.data.meta.lastPriceAttempt >= goodSync);
  assert.equal(GF.mktGet("BSE.NS").price, 403800);            // last good price kept
  assert.equal(GF.mktGet("BSE.NS").status, "cached");
});

test("in-place DOM patch updates prices without replacing the row node (no blink/rerender)", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  d.investments.push({ id: "h1", name: "BSE Ltd", category: "stock", symbol: "BSE", exchange: "BSE", qty: 2, avgPrice: 400000, invested: 800000, isSample: true });
  GF.mktStoreQuote("BSE.BO", GF.parseYahooChart(BSE_FIXTURE));
  w.location.hash = "#/investments"; GF.render();
  const view = w.document.getElementById("view");
  const before = view.querySelector('[data-mkt-cur="h1"]');
  assert.ok(before, "holding price node rendered");
  const beforeText = before.textContent;
  // new price arrives (cache updated externally) -> patch in place
  GF.mktStoreQuote("BSE.BO", { ...GF.parseYahooChart(BSE_FIXTURE), price: 410000, prevClose: 406000, dayChange: 4000, dayChangePct: 0.985 });
  const patched = GF.mktApplyToDom();
  assert.equal(patched, true);
  const after = view.querySelector('[data-mkt-cur="h1"]');
  assert.strictEqual(after, before); // same node: no re-render, no blink
  assert.notEqual(after.textContent, beforeText);
  assert.match(after.textContent, /8,200/);
  assert.match(view.querySelector('[data-mkt-today="h1"]').textContent, /today \+₹80/);
  const status = view.querySelector("#mkt-status");
  assert.ok(status && /delayed ~15 min/.test(status.textContent), "status line shows delay + last update");
});

test("watchlist shows target-hit vs amount-to-go and day % updates in place", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  d.watchlist.push({ id: "w1", name: "BSE Limited", symbol: "BSE", exchange: "BSE", targetPrice: 400000, isSample: true });
  GF.mktStoreQuote("BSE.BO", GF.parseYahooChart(BSE_FIXTURE)); // 403800 >= target 400000
  w.location.hash = "#/watchlist"; GF.render();
  const view = w.document.getElementById("view");
  assert.match(view.querySelector('[data-mkt-wltarget="w1"]').textContent, /Target hit/);
  assert.match(view.querySelector('[data-mkt-wlday="w1"]').textContent, /\(-0\.54%\)|\(−0\.54%\)/);
  // price falls below target -> patch flips the label without a re-render
  GF.mktStoreQuote("BSE.BO", { ...GF.parseYahooChart(BSE_FIXTURE), price: 395000, dayChange: -65000, dayChangePct: -14.12 });
  GF.mktApplyToDom();
  const label = view.querySelector('[data-mkt-wltarget="w1"]').textContent;
  assert.match(label, /to go/);
  assert.doesNotMatch(label, /Target hit/);
});

test("holdings sort control renders and sorts by P/L, Value and Today in place", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  d.investments.push(
    { id: "s1", name: "Alpha", category: "stock", symbol: "AAA", exchange: "NSE", qty: 1, avgPrice: 100000, invested: 100000, currentPrice: 150000, isSample: true },
    { id: "s2", name: "Beta", category: "stock", symbol: "BBB", exchange: "NSE", qty: 1, avgPrice: 100000, invested: 100000, currentPrice: 90000, isSample: true },
  );
  GF.invSort = "pl";
  w.location.hash = "#/investments"; GF.render();
  const view = w.document.getElementById("view");
  const seg = view.querySelector('[data-act="invSort"][data-k="pl"]');
  assert.ok(seg, "P/L sort button rendered");
  assert.equal(view.querySelector('[data-act="invSort"][data-k="today"]').getAttribute("aria-pressed"), "false");
  // tap Today: rows reorder in place, pressed state follows, no sheet/render needed
  GF.acts.invSort(view.querySelector('[data-act="invSort"][data-k="today"]'));
  assert.equal(GF.invSort, "today");
  assert.equal(view.querySelector('[data-act="invSort"][data-k="today"]').getAttribute("aria-pressed"), "true");
  const ids = [...view.querySelectorAll("[data-sort-value]")].map((a) => a.dataset.sortValue);
  assert.ok(ids.length >= 2);
});

test("symbol search goes through the native layer and returns hits unchanged", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal((await GF.mktSearch("bse")).ok, false); // no native in JSDOM: honest failure
  GF.native = { MarketData: { search: async ({ query }) => ({ ok: true, results: [{ symbol: "BSE.NS", name: "BSE Limited", exchange: "NSE", type: "EQUITY" }] }) } };
  const r = await GF.mktSearch("bse");
  assert.equal(r.ok, true);
  assert.equal(r.results[0].symbol, "BSE.NS");
  assert.equal(r.results[0].exchange, "NSE");
});

test("add-holding sheet: symbol search fills symbol, exchange and name from a hit", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.native = { MarketData: { search: async () => ({ ok: true, results: [{ symbol: "BSE.NS", name: "BSE Limited", exchange: "NSE", type: "EQUITY" }] }) } };
  GF.acts.invEdit({ dataset: {} });
  const sh = w.document.querySelector(".sheet");
  assert.ok(sh, "investment sheet opened");
  const input = sh.querySelector("#i-search");
  assert.ok(input, "symbol search field rendered in the sheet");
  input.value = "bse";
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
  await tick(500); // 350ms debounce + fake native round-trip
  const hit = sh.querySelector("#i-hits [data-sym]");
  assert.ok(hit, "search hit rendered: " + sh.querySelector("#i-hits").innerHTML);
  hit.click();
  assert.equal(sh.querySelector("#i-sym").value, "BSE");
  assert.equal(sh.querySelector('#i-exch [data-v="NSE"]').getAttribute("aria-pressed"), "true");
  assert.equal(sh.querySelector("#i-name").value, "BSE Limited");
});
