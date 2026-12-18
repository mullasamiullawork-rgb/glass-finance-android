// v7.6: portfolio value must reconcile with holdings (single source of truth),
// live-price propagation to every metric, MTF (Groww-style) holdings, and
// no in-app screenshot button / no secure-window screenshot blocking.
// All data synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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

function quoteAt(rupees, prevRupees) {
  return { chart: { result: [{
    meta: { symbol: "ALPHA.NS", regularMarketPrice: rupees, previousClose: prevRupees, regularMarketTime: 1767513000, exchangeName: "NSI", longName: "Alpha Stock" },
    timestamp: [1767512940],
    indicators: { quote: [{ close: [rupees] }] },
  }] } };
}
function alphaInv(extra = {}) {
  return Object.assign({ id: "a1", name: "Alpha Stock", category: "stock", symbol: "ALPHA", exchange: "NSE", qty: 10, avgPrice: 200000, invested: 2000000, currentValue: 100000, currentPrice: 10000 }, extra);
}

test("REGRESSION: portfolio total uses live cache price, not stale manual currentValue", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  GF.store.data.investments.push(alphaInv());
  const st = GF.calc.investStats(GF.store.data);
  assert.equal(st.current, 1500000); // 10 x 1500.00 from cache, NOT manual 1000.00
  const rowSum = GF.store.data.investments.reduce((s, i) => s + GF.effPrice(i).total, 0);
  assert.equal(st.current, rowSum);
  assert.equal(st.unrealized, 1500000 - 2000000);
});

test("add / edit quantity / delete all recompute the portfolio in one path", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  const d = GF.store.data;
  let st = GF.calc.investStats(d);
  assert.equal(st.current, 0);
  d.investments.push(alphaInv());
  st = GF.calc.investStats(d);
  assert.equal(st.current, 1500000);
  d.investments[0].qty = 20;
  st = GF.calc.investStats(d);
  assert.equal(st.current, 3000000);
  d.investments.splice(0, 1);
  st = GF.calc.investStats(d);
  assert.equal(st.current, 0);
  assert.equal(st.count, 0);
});

test("multi-holding sum reconciles and allocation integer pcts sum to 100", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  const d = GF.store.data;
  d.investments.push(alphaInv());
  d.investments.push({ id: "m1", name: "Synthetic MF", category: "mf", qty: 100, avgPrice: 5000, invested: 500000, currentPrice: 6000 });
  const st = GF.calc.investStats(d);
  const rowSum = d.investments.reduce((s, i) => s + GF.effPrice(i).total, 0);
  assert.equal(st.current, rowSum);
  assert.equal(st.current, 1500000 + 600000);
  const allocSum = Object.values(st.allocPcts).reduce((a, b) => a + b, 0);
  assert.equal(allocSum, 100);
  assert.equal(st.invested, 2500000);
  assert.equal(st.todayChange, 100 * 10 * 100); // ALPHA dayChange 100.00 x 10 qty... paise: (150000-140000)*10
});

test("realised P/L stays separate from current market value", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  GF.store.data.investments.push(alphaInv({ realizedPL: 77700 }));
  const st = GF.calc.investStats(GF.store.data);
  assert.equal(st.current, 1500000); // realised NOT added to current
  assert.equal(st.realized, 77700);
  assert.equal(st.totalPL, st.unrealized + 77700);
});

test("failed price update keeps last valid price and totals do not zero out", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  GF.store.data.investments.push(alphaInv());
  const before = GF.calc.investStats(GF.store.data).current;
  GF.mktMarkError("ALPHA.NS", "rate-limited (429)");
  const st = GF.calc.investStats(GF.store.data);
  assert.equal(st.current, before);
  assert.equal(GF.effPrice(GF.store.data.investments[0]).perShare, 150000);
  assert.equal(GF.effPrice(GF.store.data.investments[0]).source, "cached");
});

test("growth snapshot: today replaced with reconciled value, earlier points untouched", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  d.investments.push(alphaInv());
  const today = GF.D.today();
  d.meta.portfolioSnapshots = [{ date: "2026-01-01", invested: 1, current: 12345, realized: 0 }, { date: today, invested: 1, current: 999, realized: 0 }];
  GF.recordPortfolioSnapshot();
  const snaps = d.meta.portfolioSnapshots;
  assert.equal(snaps[0].current, 12345); // history not rewritten
  const t = snaps.find((s) => s.date === today);
  assert.equal(t.current, 1500000);
  assert.equal(snaps.filter((s) => s.date === today).length, 1);
});

test("simulated refresh patches header KPIs, return, today, count, allocation and chart in place", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  d.investments.push(alphaInv());
  w.location.hash = "#/investments"; GF.render();
  const root = w.document.getElementById("view");
  assert.ok(root.querySelector("#pf-total"), "pf-total present");
  assert.ok(root.querySelector("#pf-invested"), "pf-invested present");
  assert.ok(root.querySelector("#pf-chart"), "pf-chart present");
  assert.ok(root.querySelector("#pf-alloc"), "pf-alloc present");
  // price moves; patch (the Refresh Prices path) without re-render
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1800, 1400)));
  const ok = GF.mktApplyToDom();
  assert.equal(ok, true);
  assert.equal(root.querySelector("#pf-total").textContent, GF.fmt(1800000));
  assert.equal(root.querySelector("#pf-invested").textContent, GF.fmt(2000000));
  assert.ok(root.querySelector("#pf-return").textContent.indexOf("Overall return") >= 0);
  assert.ok(root.querySelector("#pf-count").textContent.indexOf("1 holding") >= 0);
  assert.ok(root.querySelector("#pf-alloc").textContent.indexOf("100%") >= 0);
  assert.equal(root.querySelector('[data-mkt-cur="a1"]').textContent, GF.fmt(1800000, { force: true }));
  assert.ok(root.querySelector('[data-mkt-alloc="a1"]').textContent.indexOf("100") >= 0);
  const todaySnap = (d.meta.portfolioSnapshots || []).find((s) => s.date === GF.D.today());
  assert.ok(todaySnap && todaySnap.current === 1800000, "today chart point reconciled after patch");
});

test("persistence: portfolio total survives save + reboot from storage", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(1500, 1400)));
  GF.store.data.investments.push(alphaInv({ currentValue: null, currentPrice: null }));
  GF.recordPortfolioSnapshot();
  GF.store.save();
  const saved = w.localStorage.getItem("glassfinance.v1");
  assert.ok(saved, "ledger saved");
  const w2 = boot({ "glassfinance.v1": saved }); await tick();
  const st = w2.GF.calc.investStats(w2.GF.store.data);
  assert.equal(st.current, 1500000);
  assert.equal(w2.GF.store.data.investments.length, 1);
});

test("old-format CSV holding shape (no MTF fields) imports as Delivery at entered value", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  // Exact shape the CSV importer builds for a row without symbol/MTF columns.
  const imported = { id: "csv1", name: "Imported Synthetic", qty: 5, avgPrice: 100000, invested: 500000, currentPrice: 110000, currentValue: null, date: "2026-12-01", broker: "Groww", category: "stock", priceSource: "imported" };
  GF.store.data.investments.push(imported);
  assert.equal(GF.isMTF(imported), false);
  const st = GF.calc.investStats(GF.store.data);
  assert.equal(st.current, 550000);
  assert.equal(st.mtf.count, 0);
});

/* ---------- MTF ---------- */
function mtfInv(extra = {}) {
  const base = { id: "mtf1", name: "Alpha Stock", category: "stock", symbol: "ALPHA", exchange: "NSE", qty: 10, avgPrice: 200000, invested: 2000000, holdingType: "mtf", mtfMarginPct: 25, mtfMarginPaid: null, mtfRatePctPerDay: 0.041, mtfPledgeCharge: 2000 };
  return Object.assign(base, extra);
}

test("MTF auto margin from Groww margin %, funded = buy value - margin", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const m = GF.mtfCalc(mtfInv(), 2500000, 2000000, GF.store.data);
  assert.equal(m.buyValue, 2000000);
  assert.equal(m.marginAuto, 500000); // 25% of 2000000 paise
  assert.equal(m.marginPaid, 500000);
  assert.equal(m.funded, 1500000);
});

test("MTF manual margin override is preserved", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const m = GF.mtfCalc(mtfInv({ mtfMarginPaid: 400000 }), 2500000, 2000000, GF.store.data);
  assert.equal(m.marginPaid, 400000);
  assert.equal(m.funded, 1600000);
});

test("MTF interest for known days held, net P/L and breakeven", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const tenDaysAgo = GF.D.addDays(GF.D.today(), -10);
  const inv = mtfInv({ date: tenDaysAgo });
  const m = GF.mtfCalc(inv, 2500000, 2000000, GF.store.data);
  assert.equal(m.days, 10);
  assert.equal(m.interest, 6150); // 1500000 * 0.041% * 10
  assert.equal(m.grossUnrealised, 500000);
  assert.equal(m.net, 500000 - 6150 - 2000);
  assert.equal(m.breakevenPerShare, 200815); // (2000000+6150+2000)/10
});

test("mixed Delivery + MTF portfolio still reconciles at full market value, allocation 100", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.mktStoreQuote("ALPHA.NS", GF.parseYahooChart(quoteAt(2500, 2400)));
  const d = GF.store.data;
  const tenDaysAgo = GF.D.addDays(GF.D.today(), -10);
  d.investments.push(mtfInv({ date: tenDaysAgo }));
  d.investments.push({ id: "d1", name: "Beta Synthetic", category: "mf", qty: 100, avgPrice: 5000, invested: 500000, currentPrice: 6000 });
  const st = GF.calc.investStats(d);
  const rowSum = d.investments.reduce((s, i) => s + GF.effPrice(i).total, 0);
  assert.equal(st.current, rowSum); // MTF counted at FULL market value, not margin only
  assert.equal(st.current, 2500000 + 600000);
  assert.equal(Object.values(st.allocPcts).reduce((a, b) => a + b, 0), 100);
  assert.equal(st.mtf.count, 1);
  assert.equal(st.mtf.marginPaid, 500000);
  assert.equal(st.mtf.funded, 1500000);
  assert.equal(st.mtf.interest, 6150);
});

test("MTF edit/delete recalculates totals; Delivery holdings unchanged (mtf null)", async () => {
  const w = boot(); await tick();
  const GF = w.GF, d = GF.store.data;
  const tenDaysAgo = GF.D.addDays(GF.D.today(), -10);
  d.investments.push(mtfInv({ date: tenDaysAgo }));
  d.investments.push({ id: "d1", name: "Beta Synthetic", category: "mf", qty: 100, avgPrice: 5000, invested: 500000, currentPrice: 6000 });
  assert.equal(GF.mtfCalc(d.investments[1], 600000, 500000, d), null);
  let st = GF.calc.investStats(d);
  assert.equal(st.mtf.funded, 1500000);
  d.investments[0].qty = 20; d.investments[0].invested = 4000000; d.investments[0].avgPrice = 200000;
  st = GF.calc.investStats(d);
  assert.equal(st.mtf.marginPaid, 1000000); // auto follows new buy value
  assert.equal(st.mtf.funded, 3000000);
  d.investments.splice(0, 1); // delete MTF holding
  st = GF.calc.investStats(d);
  assert.equal(st.mtf.count, 0);
  assert.equal(st.mtf.interest, 0);
});

test("MTF form: Delivery/MTF chips exist, MTF fields hidden by default, Groww helper shown", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.acts.invEdit({ dataset: {} });
  await tick();
  const doc = w.document;
  assert.ok(doc.querySelector("#i-htype"), "holding type chips present");
  assert.ok(doc.querySelector("#i-mtf-wrap"), "mtf fields container present");
  assert.equal(doc.querySelector("#i-mtf-wrap").hidden, true);
  assert.ok(doc.querySelector("#i-mtf-pct"), "margin pct field present");
  assert.ok(doc.body.textContent.indexOf("Margin Trading Facility") >= 0);
  assert.ok(doc.body.textContent.indexOf("Groww") >= 0);
  const mtfBtn = doc.querySelector('#i-htype [data-v="mtf"]');
  assert.ok(mtfBtn, "MTF chip present");
  mtfBtn.click(); await tick();
  assert.equal(doc.querySelector("#i-mtf-wrap").hidden, false);
  // auto margin: qty 10 x avg 2000 x 25% = 5000 rupees
  doc.querySelector("#i-qty").value = "10";
  doc.querySelector("#i-avg").value = "2000";
  doc.querySelector("#i-mtf-pct").value = "25";
  doc.querySelector("#i-mtf-pct").oninput();
  assert.equal(doc.querySelector("#i-mtf-margin").value, "5000");
});

test("no screenshot button anywhere and no secure-window blocking in source", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  GF.store.data.investments.push(alphaInv());
  w.location.hash = "#/investments"; GF.render();
  const text = w.document.body.textContent.toLowerCase();
  assert.equal(text.indexOf("screenshot"), -1, "no screenshot UI text on investments screen");
  const srcFiles = readdirSync("web/src").filter((f) => f.endsWith(".js"));
  const webSrc = srcFiles.map((f) => readFileSync("web/src/" + f, "utf8")).join("\n").toLowerCase();
  assert.equal(webSrc.indexOf("flag_secure"), -1, "no FLAG_SECURE in web source");
  assert.equal(webSrc.indexOf("screenshot"), -1, "no screenshot feature/button code in web source");
  const kt = readFileSync("android/app/src/main/java/com/samiulla/glassfinance/MainActivity.kt", "utf8");
  assert.equal(kt.indexOf("FLAG_SECURE"), -1, "MainActivity must not block system screenshots");
  assert.equal(kt.toLowerCase().indexOf("screenshot"), -1, "no in-app capture code in MainActivity");
});
