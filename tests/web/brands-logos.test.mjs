// Authentic bank & stock logos: matchers (names, acronyms, tickers with
// .NS/.BO), clean initials fallback for unknown brands, bundled-asset
// integrity, and no runtime external logo URLs. All data synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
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

test("bank matcher: full names, acronyms, case/punctuation/suffix variants", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const cases = [
    ["State Bank of India", "sbi"], ["sbi", "sbi"], ["SBI", "sbi"],
    ["State Bank of India Ltd.", "sbi"], ["state bank of india limited", "sbi"],
    ["Punjab National Bank", "pnb"], ["PNB", "pnb"],
    ["Bank of Baroda", "bob"], ["BoB", "bob"], ["bank of baroda", "bob"],
    ["HDFC Bank", "hdfc"], ["hdfc bank ltd", "hdfc"], ["HDFC", "hdfc"],
    ["ICICI Bank", "icici"], ["Axis Bank", "axis"],
    ["Canara Bank", "canara"], ["Indian Overseas Bank", "iob"], ["IOB", "iob"],
    ["Union Bank of India", "unionbank"],
    ["Indian Bank", "indianbank"],
    ["Yes Bank", "yes"], ["YES BANK", "yes"],
    ["Paytm Payments Bank", "paytm"], ["Paytm", "paytm"],
    ["Airtel Payments Bank", "airtelpb"],
    ["Ujjivan Small Finance Bank", "ujjivan"],
    ["Equitas Small Finance Bank", "equitas"],
    ["Andhra Pradesh Grameena Bank", "apgb"], ["Andhra Pradesh Grammena Bank", "apgb"], ["AP Grameena Bank", "apgb"], ["APGB", "apgb"], ["apgb", "apgb"],
  ];
  for (const [input, id] of cases) {
    const m = GF.bankMatch(input);
    assert.ok(m, `expected match for ${input}`);
    assert.equal(m.id, id, `${input} -> ${m && m.id}, want ${id}`);
    assert.equal(m.file, id + ".png");
  }
});

test("bank matcher: unknown/empty -> null; never a wrong-brand guess", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.bankMatch(""), null);
  assert.equal(GF.bankMatch("   "), null);
  assert.equal(GF.bankMatch(null), null);
  assert.equal(GF.bankMatch("My Local Credit Society"), null);
  assert.equal(GF.bankMatch("Philippine National Bank"), null);
  // the look-alike pair must not cross-match
  assert.equal(GF.bankMatch("Indian Bank").id, "indianbank");
  assert.equal(GF.bankMatch("Indian Overseas Bank").id, "iob");
  assert.equal(GF.bankMatch("Union Bank of India").id, "unionbank");
  // requested but unverifiable in public sources: null -> initials fallback, never a wrong-brand logo
  assert.equal(GF.bankMatch("Bank of India"), null);
  assert.equal(GF.bankMatch("Bank of Maharashtra"), null);
  assert.equal(GF.bankMatch("Kotak Mahindra Bank"), null);
  assert.equal(GF.bankMatch("IPPB"), null);
  assert.equal(GF.bankMatch("India Post Payments Bank"), null);
});

test("account tile: matched bank logo, custom-bank initials, emoji fallback; stored values untouched", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const sbiAcc = { id: "a1", name: "Savings", type: "savings", icon: "🐷", color: "#888888", bankName: "SBI" };
  const html1 = GF.accTile(sbiAcc);
  assert.match(html1, /assets\/banks\/sbi\.png/);
  // single layer: the logo <img> is the ONLY content - no initials span stacked behind it
  assert.match(html1, /<img/);
  assert.doesNotMatch(html1, /<span class="brandini"/);
  assert.doesNotMatch(html1, />SB</);
  assert.match(html1, /onerror="[^"]*replaceChildren/); // on error, initials swap in instead
  assert.equal(sbiAcc.bankName, "SBI"); // display-only: nothing mutated
  const custom = { id: "a2", name: "Village Bank", type: "bank", icon: "🏦", color: "#888888", bankName: "Village Cooperative Bank" };
  const html2 = GF.accTile(custom);
  assert.match(html2, /brandtile/);
  assert.match(html2, /brandini/);
  assert.doesNotMatch(html2, /<img/);
  const cash = { id: "a3", name: "Cash", type: "cash", icon: "💵", color: "#888888" };
  assert.match(GF.accTile(cash), /💵/);
  // account-name fallback when bankName empty (seed-style "SBI Bank")
  const named = { id: "a4", name: "SBI Bank", type: "bank", icon: "🏦", color: "#888888" };
  assert.match(GF.accTile(named), /assets\/banks\/sbi\.png/);
});

test("stock matcher: ticker case, .NS/.BO suffixes, BSE/NSE same-company rule, name aliases", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const tcs = GF.stockMatch("tcs.ns", "");
  assert.ok(tcs); assert.equal(tcs.ticker, "TCS");
  assert.equal(GF.stockMatch("TCS.BO", "").file, tcs.file);
  assert.equal(GF.stockMatch("TCS", "Tata Consultancy Services Limited").ticker, "TCS");
  // reliance now bundled: ticker, suffixed ticker, name and exchange-prefix forms all resolve identically
  const rel = GF.stockMatch("RELIANCE", "");
  assert.ok(rel); assert.equal(rel.file, "RELIANCE.png");
  assert.equal(GF.stockMatch("RELIANCE.NS", "Reliance Industries").file, "RELIANCE.png");
  assert.equal(GF.stockMatch("reliance.bo", "").file, "RELIANCE.png");
  assert.equal(GF.stockMatch("", "Reliance Industries Limited").file, "RELIANCE.png");
  assert.equal(GF.stockMatch("NSE:RELIANCE", "").file, "RELIANCE.png");
  assert.equal(GF.stockMatch("BSE-RELIANCE", "").file, "RELIANCE.png");
  // hyphen/space/ampersand ticker normalization resolves identically
  assert.equal(GF.stockMatch("BAJAJ AUTO", "").file, "BAJAJ-AUTO.png");
  assert.equal(GF.stockMatch("BAJAJ-AUTO", "").file, "BAJAJ-AUTO.png");
  assert.equal(GF.stockMatch("M&M", "").file, "MANDM.png");
  assert.equal(GF.stockMatch("MANDM.NS", "").file, "MANDM.png");
  assert.equal(GF.stockMatch("MM", "").file, "MANDM.png");
  assert.equal(GF.stockMatch("", "Mahindra & Mahindra").file, "MANDM.png");
  // zumato-era ticker alias resolves to the same bundled file
  assert.equal(GF.stockMatch("ZOMATO", "").file, "ETERNAL.png");
  assert.equal(GF.stockMatch("ETERNAL.NS", "").file, "ETERNAL.png");
  // newly bundled non-held tickers resolve by ticker alone
  for (const t of ["POWERGRID", "NESTLEIND", "TATAPOWER", "TATACONSUM", "TRENT", "ABB", "JIOFIN", "DLF", "POLYCAB", "PAYTM", "COALINDIA", "HINDALCO", "GRASIM", "ULTRACEMCO", "BRITANNIA", "APOLLOHOSP", "HEROMOTOCO", "INDUSINDBK", "IDFCFIRST"]) {
    assert.ok(GF.STOCK_BRANDS[t], `expected bundled stock ${t}`);
    assert.equal(GF.stockMatch(t + ".NS", "").file, GF.STOCK_BRANDS[t].file, `${t}.NS`);
  }
  // still-unbundled tickers stay initials-only (no wrong-brand guess)
  assert.equal(GF.stockMatch("KOTAKBANK.NS", "Kotak Mahindra Bank"), null);
  assert.equal(GF.stockMatch("EICHERMOT", "Eicher Motors"), null);
  assert.equal(GF.stockMatch("TVSMOTOR", "TVS Motor Company"), null);
  const bse1 = GF.stockMatch("BSE", "BSE Limited");
  const bse2 = GF.stockMatch("BSE.NS", "");
  assert.ok(bse1 && bse2); assert.equal(bse1.file, bse2.file);
  assert.ok(GF.stockMatch("SBIN", "State Bank of India"));
  assert.equal(GF.stockMatch("SBIN.NS", "").file, "SBIN.png");
  assert.equal(GF.stockMatch("sbin.bo", "").file, "SBIN.png");
  assert.equal(GF.stockMatch("NSE.NS", "").file, "NSE.png");
  assert.equal(GF.stockMatch("NSE", "National Stock Exchange of India").file, "NSE.png");
  assert.equal(GF.stockMatch("ZZZZUNKNOWN", "Nowhere Holdings"), null);
});

test("stock tile: bundled logo or ticker-initials fallback, never a broken/wrong image", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const known = GF.stockTile("TCS.NS", "Tata Consultancy Services");
  assert.match(known, /assets\/stocks\/TCS\.png/);
  assert.match(known, /<img/);
  assert.doesNotMatch(known, /<span class="brandini"/);
  assert.match(known, /onerror="[^"]*replaceChildren/);
  const unknown = GF.stockTile("ZZZZ", "Zed Zed Holdings");
  assert.match(unknown, /brandtile/);
  assert.match(unknown, /brandini/);
  assert.doesNotMatch(unknown, /<img/);
  // same company on either exchange shows the same bundled logo
  assert.equal(GF.stockTile("BSE.BO", "BSE"), GF.stockTile("BSE.NS", "BSE"));
});

test("manifest integrity: every mapped file exists on disk, no orphans, no external logo URLs", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const banks = Object.values(GF.BANK_BRANDS);
  const stocks = Object.values(GF.STOCK_BRANDS);
  assert.ok(banks.length >= 36, `bank coverage too small: ${banks.length}`);
  assert.equal(GF.BANK_BRANDS.apgb.file, "apgb.png");
  assert.ok(existsSync("web/assets/banks/apgb.png"), "AP Grameena Bank logo asset missing");
  assert.ok(stocks.length >= 87, `stock coverage too small: ${stocks.length}`);
  // dropped wrong-brand/unverifiable logos must never be bundled
  for (const id of ["boi", "bom", "kotak", "ippb", "centralbank", "sib", "au", "dbs"]) assert.equal(GF.BANK_BRANDS[id], undefined, `dropped bank bundled: ${id}`);
  for (const t of ["MOTHERSON", "SHREECEM", "SOLARINDS", "TVSMOTOR", "KOTAKBANK", "EICHERMOT", "SHRIRAMFIN", "VEDL"]) assert.equal(GF.STOCK_BRANDS[t], undefined, `dropped stock bundled: ${t}`);
  for (const b of banks) assert.ok(existsSync(`web/assets/banks/${b.file}`), `missing bank asset ${b.file}`);
  for (const s of stocks) assert.ok(existsSync(`web/assets/stocks/${s.file}`), `missing stock asset ${s.file}`);
  const bankFiles = new Set(banks.map((b) => b.file));
  for (const f of readdirSync("web/assets/banks")) assert.ok(bankFiles.has(f), `orphan bank asset ${f}`);
  const stockFiles = new Set(stocks.map((s) => s.file));
  for (const f of readdirSync("web/assets/stocks")) assert.ok(stockFiles.has(f), `orphan stock asset ${f}`);
  const brandsSrc = readFileSync("web/src/brands.js", "utf8");
  assert.doesNotMatch(brandsSrc, /https?:\/\//, "runtime hotlinking a logo CDN is forbidden");
  assert.doesNotMatch(brandsSrc, /google\.com\/s2\/favicons|duckduckgo\.com\/ip3/, "favicon-service logos are forbidden");
});

test("picker names: known banks offered for the account form datalist", async () => {
  const w = boot(); await tick();
  const names = w.GF.bankPickerNames();
  assert.ok(names.includes("State Bank of India"));
  assert.ok(names.includes("HDFC Bank"));
  assert.ok(names.includes("Andhra Pradesh Grameena Bank"));
  assert.ok(names.length >= 36);
});

test("single-layer regression: SBI and BSE tiles never stack initials behind the logo", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  // the two tiles from Samiulla's screenshots: initials showing through the
  // transparent PNG ("SB" cramping SBI, ghost "BS" behind BSE) must not recur
  for (const html of [GF.bankTileFor("State Bank of India"), GF.stockTile("BSE", "BSE Limited"), GF.stockTile("SBIN.NS", "State Bank of India")]) {
    assert.match(html, /<img/);
    assert.doesNotMatch(html, /<span class="brandini"/, "initials span must not be stacked behind a loaded logo");
    assert.doesNotMatch(html, />BS</);
    assert.doesNotMatch(html, />SB</);
  }
  // synthetic AP Grameena Bank account shows the real bundled logo, one layer
  const apgb = GF.accTile({ id: "a9", name: "Savings", type: "savings", icon: "x", color: "#888", bankName: "Andhra Pradesh Grammena Bank" });
  assert.match(apgb, /assets\/banks\/apgb\.png/);
  assert.doesNotMatch(apgb, /<span class="brandini"/);
  // fallback tiles stay initials-only with no img
  for (const html of [GF.bankTileFor("Village Cooperative Bank"), GF.stockTile("ZZZZNONE.NS", "Nowhere Holdings"), GF.bankTileFor("IPPB")]) {
    assert.match(html, /<span class="brandini"/);
    assert.doesNotMatch(html, /<img/);
  }
});

test("tile CSS: opaque in both modes, never shrinks, artwork full opacity and contained", async () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const seg = css.slice(css.indexOf(".brandtile{"));
  assert.ok(seg.length > 200, "brandtile CSS block not found");
  // opaque solid tile in light AND dark mode (no translucent glass washing out logos)
  assert.match(seg, /\.brandtile\{[^}]*background:#fff/);
  assert.match(seg, /:root\[data-theme=dark\] \.brandtile\{background:#fff\}/);
  assert.doesNotMatch(seg, /\.brandtile\{[^}]*rgba\(/);
  // tile can never collapse or be squeezed by neighbouring text
  assert.match(seg, /\.brandtile\{[^}]*flex:0 0 auto/);
  assert.match(seg, /\.brandtile\{[^}]*flex-shrink:0/);
  assert.match(seg, /\.brandtile\{[^}]*box-sizing:border-box/);
  assert.match(seg, /\.brandtile\{[^}]*padding:\d+px/);
  // artwork: full opacity, no filter, smooth rendering, aspect preserved (contain, never stretched/cropped)
  const imgRule = seg.match(/\.brandtile img\{([^}]*)\}/)[1];
  assert.match(imgRule, /opacity:1/);
  assert.match(imgRule, /filter:none/);
  assert.match(imgRule, /image-rendering:auto/);
  assert.match(imgRule, /object-fit:contain/);
  assert.doesNotMatch(imgRule, /position:absolute/);
});
