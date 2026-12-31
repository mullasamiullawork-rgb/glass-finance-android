// v8.2.9: Hark-audit fixes — zero/null Yahoo prices must not become a zero quote
// (the Kotlin MarketParser mirrors this), and Transactions must not build thousands
// of rows up front: first page renders, totals cover the full filtered list, and
// "Show more" reveals the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const PKG_VERSION = JSON.parse(readFileSync("package.json", "utf8")).version;
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot() {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.GF_BUILD_VERSION = PKG_VERSION;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await tick(120);
  return w;
}

const chart = (meta, closes) => ({
  chart: { result: [{
    meta,
    timestamp: closes.map((_, i) => 1767512700 + i * 60),
    indicators: { quote: [{ close: closes }] },
  }] },
});

test("zero or null regularMarketPrice falls back to the last chart point, never a ₹0 quote", async () => {
  const w = await boot(); const GF = w.GF;
  const zero = GF.parseYahooChart(chart({ symbol: "X.NS", regularMarketPrice: 0, previousClose: 100 }, [99, 101]));
  assert.equal(zero.ok, true);
  assert.equal(zero.price, 10100);
  const nul = GF.parseYahooChart(chart({ symbol: "X.NS", regularMarketPrice: null, previousClose: 100 }, [99, 101]));
  assert.equal(nul.price, 10100);
  const noPoints = GF.parseYahooChart(chart({ symbol: "X.NS", regularMarketPrice: 0 }, []));
  assert.equal(noPoints.ok, false, "no usable price anywhere is no quote");
});

test("zero or null previousClose falls back to chartPreviousClose, else no day change", async () => {
  const w = await boot(); const GF = w.GF;
  const z = GF.parseYahooChart(chart({ symbol: "X.NS", regularMarketPrice: 110, previousClose: 0, chartPreviousClose: 100 }, [110]));
  assert.equal(z.prevClose, 10000);
  assert.equal(z.dayChange, 1000);
  const n = GF.parseYahooChart(chart({ symbol: "X.NS", regularMarketPrice: 110, previousClose: null }, [110]));
  assert.equal(n.prevClose, null);
  assert.equal(n.dayChangePct, null);
});

function txData(n) {
  return (w) => {
    const data = w.GF.emptyData();
    data.accounts = [{ id: "a1", name: "Cash", type: "cash", icon: "x", color: "#10b981", opening: 0, archived: false }];
    data.categories = [...w.GF.DEFAULT_CATEGORIES, ...w.GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
    const cat = data.categories.find((c) => c.kind === "expense").id;
    data.transactions = Array.from({ length: n }, (_, i) => ({
      id: "t" + i, type: "expense", amount: 10000, accountId: "a1", categoryId: cat,
      dateTime: `2026-12-${String(1 + (i % 28)).padStart(2, "0")}T10:30`, merchant: "Shop " + i, note: "", paymentMethod: "UPI",
    }));
    w.GF.store.data = data;
  };
}

test("Transactions renders a first page of 100 rows, totals cover all, Show more reveals the rest", async () => {
  const w = await boot(); txData(250)(w);
  const { GF } = w, doc = w.document;
  w.location.hash = "#/tx"; GF.render(); await tick(30);
  const list = doc.querySelector("#txlist");
  assert.equal(list.querySelectorAll(".swipe").length, 100, "first page only");
  assert.match(list.textContent, /250 transactions/);
  assert.match(list.textContent, /25,000/, "summary expense total covers the full filtered list");
  const more = list.querySelector('[data-act="txMore"]');
  assert.ok(more, "Show more button present");
  more.click(); await tick(30);
  assert.equal(list.querySelectorAll(".swipe").length, 200);
  list.querySelector('[data-act="txMore"]').click(); await tick(30);
  assert.equal(list.querySelectorAll(".swipe").length, 250);
  assert.equal(list.querySelector('[data-act="txMore"]'), null, "no more button at the end");
  // Changing the type tab goes back to the first page.
  doc.querySelector('.tx-tabs [data-v="expense"]').click(); await tick(30);
  assert.equal(list.querySelectorAll(".swipe").length, 100);
  assert.ok(list.querySelector('[data-act="txMore"]'));
});
