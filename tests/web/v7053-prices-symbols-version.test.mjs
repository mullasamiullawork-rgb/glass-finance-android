// v7.0.53: documented-price provider chain (optional on-device EODHD key with
// Yahoo fallback), "&" symbol canonicalisation (M&M end to end, legacy MANDM
// holdings keep pricing), single-source version label, and M&M logo regression.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { JSDOM } from "jsdom";

const PKG_VERSION = JSON.parse(readFileSync("package.json", "utf8")).version;

function boot(storage = {}) {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.GF_BUILD_VERSION = PKG_VERSION; // what scripts/build-web.mjs injects into the shipped www/index.html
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

test("& symbols canonicalise to the exchange spelling (M&M, legacy MANDM, BAJAJ-AUTO)", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.yahSym("M&M", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("M&M", "BSE"), "M&M.BO");
  assert.equal(GF.yahSym("m&m.ns", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("M&M.NS", "NSE"), "M&M.NS");
  // legacy spellings saved by the old & -> AND conversion map for fetching only
  assert.equal(GF.yahSym("MANDM", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("MANDM.BO", "BSE"), "M&M.BO");
  assert.equal(GF.yahSym("Mahindra & Mahindra", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("MAHINDRAANDMAHINDRA", "NSE"), "M&M.NS");
  // name-aware forms
  assert.equal(GF.mktKeyFor({ symbol: "MM", name: "Mahindra & Mahindra", exchange: "NSE" }), "M&M.NS");
  assert.equal(GF.mktKeyFor({ symbol: "MANDM", name: "Mahindra & Mahindra", exchange: "BSE" }), "M&M.BO");
  assert.equal(GF.mktKeyFor({ symbol: "Mahindra & Mahindra", exchange: "NSE" }), "M&M.NS");
  // second special-character case: hyphen preserved for prices
  assert.equal(GF.yahSym("BAJAJ-AUTO", "NSE"), "BAJAJ-AUTO.NS");
  assert.equal(GF.yahSym("BAJAJ-AUTO.BO", "BSE"), "BAJAJ-AUTO.BO");
  // ordinary symbols unchanged
  assert.equal(GF.yahSym("RELIANCE", "NSE"), "RELIANCE.NS");
  assert.equal(GF.yahSym("TCS", "BSE"), "TCS.BO");
});

test("legacy MANDM holdings price via M&M without rewriting the stored symbol, and old cache still serves", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const inv = { id: "mm1", name: "Mahindra & Mahindra", category: "stock", symbol: "MANDM", exchange: "NSE", qty: 2, avgPrice: 300000, invested: 600000 };
  GF.store.data.investments.push(inv);
  assert.equal(GF.mktKeyFor(inv), "M&M.NS");
  assert.ok(GF.mkt.symbolsToFetch().includes("M&M.NS"), "fetch list uses M&M");
  assert.equal(inv.symbol, "MANDM", "stored symbol untouched");
  // a quote cached under the legacy spelling (pre-fix app) still serves the holding
  GF.mktStoreQuote("MANDM.NS", { price: 312045, prevClose: 310510, dayChange: 1535, dayChangePct: 0.49, source: "yahoo" });
  assert.equal(GF.mktGet("M&M.NS").price, 312045);
  const eff = GF.effPrice(inv);
  assert.equal(eff.source, "delayed");
  assert.equal(eff.perShare, 312045);
  assert.equal(inv.symbol, "MANDM", "still untouched after pricing");
});

test("no saved key: Yahoo path unchanged and no token is sent to the native layer", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.mktEodhdKey(), "");
  GF.store.data.investments.push({ id: "mm1", name: "Mahindra & Mahindra", category: "stock", symbol: "MANDM", exchange: "NSE", qty: 1, avgPrice: 300000, invested: 300000 });
  let seenArgs = null;
  GF.native = { MarketData: {
    fetchMany: async (args) => { seenArgs = args; return { results: { "M&M.NS": { ok: true, price: 312045, prevClose: 310510, dayChange: 1535, dayChangePct: 0.49, symbol: "M&M.NS", resolvedSymbol: "M&M.NS", source: "yahoo" } } }; },
    fetchChart: async () => ({ ok: true, points: [] }),
    search: async () => ({ ok: true, results: [] }),
  } };
  const r = await GF.mktRefresh({ force: true });
  assert.equal(r.ok, 1);
  assert.ok(seenArgs.symbols.includes("M&M.NS"), "native fetch asks for M&M.NS: " + seenArgs.symbols.join(","));
  assert.equal(seenArgs.eodhdToken, undefined, "no token without a saved key");
  assert.equal(GF.mktGet("M&M.NS").source, "yahoo");
  assert.match(GF.mktStatusHtml(), /Yahoo Finance/);
  assert.match(GF.mktStatusHtml(), /delayed ~15 min/);
});

test("saved on-device key: passed to native per call, kept out of app data, EODHD badge + status are honest", async () => {
  const w = boot({ "ft.eodhdKey.v1": "user-token-abc" }); await tick();
  const GF = w.GF;
  assert.equal(GF.mktEodhdKey(), "user-token-abc");
  assert.ok(!JSON.stringify(GF.store.data).includes("user-token-abc"), "key never enters exported app data");
  GF.store.data.investments.push({ id: "mm1", name: "Mahindra & Mahindra", category: "stock", symbol: "M&M", exchange: "NSE", qty: 1, avgPrice: 300000, invested: 300000 });
  let seenArgs = null;
  GF.native = { MarketData: {
    fetchMany: async (args) => { seenArgs = args; return { results: { "M&M.NS": { ok: true, price: 312045, prevClose: 310510, dayChange: 1535, dayChangePct: 0.49, symbol: "M&M.NS", resolvedSymbol: "M&M.NS", source: "eodhd" } } }; },
    fetchChart: async () => ({ ok: true, points: [] }),
    search: async () => ({ ok: true, results: [] }),
  } };
  const r = await GF.mktRefresh({ force: true });
  assert.equal(r.ok, 1);
  assert.equal(seenArgs.eodhdToken, "user-token-abc");
  const eff = GF.effPrice(GF.store.data.investments.find((x) => x.id === "mm1"));
  assert.equal(eff.provider, "eodhd");
  assert.equal(GF.mktBadgeText(eff), "Delayed · EODHD");
  const status = GF.mktStatusHtml();
  assert.match(status, /EODHD first/);
  assert.match(status, /Yahoo fallback/);
  assert.match(status, /delayed ~15 min/);
  // clearing removes it from the device slot at once
  GF.mktSetEodhdKey("");
  assert.equal(GF.mktEodhdKey(), "");
  assert.equal(w.localStorage.getItem("ft.eodhdKey.v1"), null);
});

test("version label is single-sourced from package.json (no stale hardcoded version)", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.VERSION, PKG_VERSION);
  const storeSrc = readFileSync("web/src/store.js", "utf8");
  assert.doesNotMatch(storeSrc, /GF\.VERSION\s*=\s*"/, "store.js must not hardcode the version");
  assert.doesNotMatch(storeSrc, /6\.11/);
  for (const f of ["web/src/screens-settings.js", "web/src/persist.js"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /6\.11/, f + " must not carry the stale 6.11 label");
  }
  // Settings footer shows the real version
  w.location.hash = "#/settings"; GF.render();
  const view = w.document.getElementById("view");
  assert.ok(view.textContent.includes("Version " + PKG_VERSION), "settings footer shows package.json version");
  assert.ok(!view.textContent.includes("6.11"));
  // Live prices card renders on Settings with the honest explanation
  assert.ok(view.innerHTML.includes("st-eodhd-key"), "EODHD key field present");
  assert.match(view.textContent, /stored only on this phone/);
  // What's new sheet is titled with the real version and mentions this release's fixes
  GF.acts.whatsNew();
  const sheet = w.document.querySelector(".sheet");
  assert.ok(sheet, "what's new sheet opened");
  assert.ok(sheet.textContent.includes("What's new in " + PKG_VERSION), "what's new title uses the real version");
  assert.match(sheet.textContent, /M&M/);
  // shipped build carries the injected version (checked when www/ has been built)
  if (existsSync("www/index.html")) {
    assert.ok(readFileSync("www/index.html", "utf8").includes(`window.GF_BUILD_VERSION = "${PKG_VERSION}"`), "built www/index.html injects package.json version");
  }
});

test("M&M logo matching does not regress (bundled tile for every spelling)", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  for (const [sym, name] of [["M&M", "Mahindra & Mahindra"], ["MANDM", "Mahindra & Mahindra"], ["MM", "Mahindra & Mahindra"], ["M&M.NS", "Mahindra & Mahindra"]]) {
    const tile = GF.stockTile(sym, name);
    assert.match(tile, /MANDM\.png/, sym + " resolves to the bundled M&M logo: " + tile);
  }
  assert.ok(GF.stockMatch("M&M", "Mahindra & Mahindra"), "stockMatch resolves M&M");
  assert.match(GF.stockTile("BAJAJ-AUTO", "Bajaj Auto"), /BAJAJ-AUTO\.png/);
});

test("liquid glass polish: layered specular glass + springier bottom lens, reduced-motion guard kept", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /\.glass\{background-image:var\(--sheen-diag\),var\(--sheen\),linear-gradient\(180deg,rgba\(255,255,255,\.22\)/);
  assert.match(css, /nav-glass-lens\{[\s\S]*?cubic-bezier\(\.22,1\.65,\.36,1\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.tabbar \.nav-glass-lens\{transition:none!important\}\}/);
});
