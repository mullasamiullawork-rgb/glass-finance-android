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
  for (const t of ["POWERGRID", "NESTLEIND", "TATAPOWER", "TATACONSUM", "TRENT", "ABB", "JIOFIN", "DLF", "POLYCAB", "PAYTM", "GROWW", "COALINDIA", "HINDALCO", "GRASIM", "ULTRACEMCO", "BRITANNIA", "APOLLOHOSP", "HEROMOTOCO", "INDUSINDBK", "IDFCFIRST"]) {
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
  assert.ok(stocks.length >= 89, `stock coverage too small: ${stocks.length}`);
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
  const extUrls = brandsSrc.match(/https?:\/\/[^"'\s)]+/g) || [];
  for (const u of extUrls) assert.ok(u.startsWith("https://financialmodelingprep.com/image-stock/"), `unexpected external logo URL: ${u}`);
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

const pngBytes = (w2, h2, size = 140) => {
  const b = new Uint8Array(Math.max(size, 40));
  b[0] = 137; b[1] = 80; b[2] = 78; b[3] = 71; b[4] = 13; b[5] = 10; b[6] = 26; b[7] = 10;
  b[11] = 13; b[12] = 73; b[13] = 72; b[14] = 68; b[15] = 82;
  b[16] = (w2 >>> 24) & 255; b[17] = (w2 >>> 16) & 255; b[18] = (w2 >>> 8) & 255; b[19] = w2 & 255;
  b[20] = (h2 >>> 24) & 255; b[21] = (h2 >>> 16) & 255; b[22] = (h2 >>> 8) & 255; b[23] = h2 & 255;
  for (let i = 24; b.length > i; i++) b[i] = i & 255;
  return b;
};
const mockOk = (bytes) => ({ ok: true, status: 200, blob: async () => ({ type: "image/png", size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }) });
const mock404 = () => ({ ok: false, status: 404, blob: async () => ({ type: "text/plain", size: 9, arrayBuffer: async () => new Uint8Array(9).buffer }) });

test("BOSCH: every ticker/name variant resolves to the one bundled Bosch logo", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.ok(GF.STOCK_BRANDS.BOSCHLTD, "BOSCHLTD must be bundled");
  assert.equal(GF.STOCK_BRANDS.BOSCHLTD.file, "BOSCHLTD.png");
  assert.ok(existsSync("web/assets/stocks/BOSCHLTD.png"), "BOSCHLTD.png asset missing");
  for (const sym of ["BOSCH", "BOSCHLTD", "BOSCH.NS", "BOSCHLTD.BO", "bosch", "BoschLtd.ns", "NSE:BOSCH", "BSE-BOSCHLTD"]) {
    const m = GF.stockMatch(sym, "");
    assert.ok(m, `expected BOSCH match for ${sym}`);
    assert.equal(m.file, "BOSCHLTD.png", `${sym} -> ${m.file}`);
  }
  for (const name of ["Bosch Limited", "Bosch Ltd", "Bosch", "BOSCH"]) {
    assert.equal(GF.stockMatch("", name).file, "BOSCHLTD.png", name);
  }
  const tile = GF.stockTile("BOSCH", "BOSCH");
  assert.match(tile, /assets\/stocks\/BOSCHLTD\.png/);
  assert.match(tile, /\x3cimg/);
  assert.doesNotMatch(tile, /span class="brandini"/);
  assert.equal(GF.stockTile("BOSCHLTD.NS", "Bosch Limited"), tile);
});

test("auto logo: bundled logo always wins over cache and network", async () => {
  const w = boot({ "ft.stockLogo.v1.TCS": "data:image/png;base64,AAAA" }); await tick();
  const GF = w.GF;
  let calls = 0;
  w.fetch = async () => { calls++; throw new Error("must not fetch"); };
  const tile = GF.stockTile("TCS.NS", "Tata Consultancy Services");
  assert.match(tile, /assets\/stocks\/TCS\.png/);
  assert.doesNotMatch(tile, /data:image/);
  assert.equal(await GF._resolveAutoStockLogo("TCS"), null);
  assert.equal(await GF._resolveAutoStockLogo("BOSCHLTD"), null);
  assert.equal(calls, 0);
});

test("auto logo: future non-bundled ticker resolves once, caches, then works offline from cache", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const bytes = pngBytes(128, 65);
  const calls = [];
  w.fetch = async (url) => { calls.push(String(url)); return mockOk(bytes); };
  const url = await GF._resolveAutoStockLogo("EICHERMOT.NS");
  assert.match(url, /^data:image\/png;base64,/);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /image-stock\/EICHERMOT\.NS\.png$/);
  assert.equal(w.localStorage.getItem("ft.stockLogo.v1.EICHERMOT"), url);
  assert.equal(await GF._resolveAutoStockLogo("EICHERMOT"), url);
  assert.equal(calls.length, 1, "second resolve must come from cache, no refetch");
  const tile = GF.stockTile("EICHERMOT", "Eicher Motors");
  assert.match(tile, /data:image\/png;base64,/);
  assert.match(tile, /\x3cimg/);
  assert.doesNotMatch(tile, /span class="brandini"/);
  // persistence across boots: fresh window, fetch would throw, cached tile still shows
  const w2 = boot({ "ft.stockLogo.v1.EICHERMOT": url }); await tick();
  let calls2 = 0;
  w2.fetch = async () => { calls2++; throw new Error("offline"); };
  const tile2 = w2.GF.stockTile("EICHERMOT.NS", "Eicher Motors");
  assert.match(tile2, /data:image\/png;base64,/);
  assert.equal(await w2.GF._resolveAutoStockLogo("EICHERMOT"), url);
  assert.equal(calls2, 0);
});

test("auto logo: failures, tiny art, blocklist and unknown tickers fall back to clean initials", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const calls = [];
  w.fetch = async (url) => {
    const u = String(url); calls.push(u);
    if (u.includes("DOMS")) throw new Error("offline");
    if (u.includes("CHOLAFIN")) return mockOk(pngBytes(16, 16));
    return mock404();
  };
  assert.equal(await GF._resolveAutoStockLogo("DOMS"), null);
  assert.equal(await GF._resolveAutoStockLogo("NYKAA"), null);
  assert.equal(calls.filter((u) => u.includes("NYKAA")).length, 2, "NS then BO must both be tried");
  assert.equal(await GF._resolveAutoStockLogo("CHOLAFIN"), null, "16x16 art must be rejected as too tiny");
  const beforeVedl = calls.length;
  assert.equal(await GF._resolveAutoStockLogo("VEDL"), null, "VEDL is blocklisted (wrong-brand art verified)");
  assert.equal(await GF._resolveAutoStockLogo("MOTHERSON"), null, "MOTHERSON is blocklisted (unverifiable art verified)");
  assert.equal(calls.length, beforeVedl, "blocklisted tickers must never be fetched");
  assert.equal(await GF._resolveAutoStockLogo("ZZZZUNKNOWN"), null);
  for (const sym of ["VEDL", "ZZZZUNKNOWN"]) {
    const tile = GF.stockTile(sym, "Nowhere Holdings");
    assert.match(tile, /brandtile/);
    assert.match(tile, /span class="brandini"/);
    assert.doesNotMatch(tile, /\x3cimg/);
  }
});

test("auto logo: CSP allows only the vetted resolver host; tile img srcs are never remote", async () => {
  const html = readFileSync("web/index.template.html", "utf8");
  assert.match(html, /connect-src[^"]*https:\/\/financialmodelingprep\.com/);
  const brandsSrc = readFileSync("web/src/brands.js", "utf8");
  const urls = brandsSrc.match(/https?:\/\/[^"'\s)]+/g) || [];
  assert.ok(urls.length >= 1, "resolver endpoint template missing");
  for (const u of urls) assert.ok(u.startsWith("https://financialmodelingprep.com/image-stock/"), `unexpected external URL in brands.js: ${u}`);
  const w = boot(); await tick();
  const GF = w.GF;
  for (const tile of [GF.stockTile("BOSCH", "BOSCH"), GF.stockTile("TCS.NS", ""), GF.stockTile("ZZZZ", "Zed"), GF.bankTileFor("State Bank of India")]) {
    const srcs = [...tile.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    for (const src of srcs) assert.doesNotMatch(src, /^https?:\/\//, `remote tile src: ${src}`);
  }
});

test("Groww + JioFin: every ticker/name variant from the 23 Dec report resolves to the bundled logo", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  // Groww (Billionbrains Garage Ventures, listed 12 Nov 2025, NSE: GROWW) is
  // bundled from groww.in's official logo asset: the FMP resolver returns
  // 404 for GROWW.NS and GROWW.BO (verified), so runtime fetch could never
  // show its logo on any device.
  assert.ok(GF.STOCK_BRANDS.GROWW, "GROWW must be bundled");
  assert.ok(existsSync("web/assets/stocks/GROWW.png"), "GROWW.png asset missing");
  for (const sym of ["GROWW", "GROWW.NS", "GROWW.BO", "groww", "NSE:GROWW"]) {
    const m = GF.stockMatch(sym, "");
    assert.ok(m, `expected Groww match for ${sym}`);
    assert.equal(m.file, "GROWW.png", sym);
  }
  for (const name of ["Groww", "Groww (Billionbrains Garage Ventures)", "Billionbrains Garage Ventures", "Billionbrains Garage Ventures Limited"]) {
    assert.equal(GF.stockMatch("", name).file, "GROWW.png", name);
    assert.match(GF.stockTile("", name), /assets\/stocks\/GROWW\.png/, name);
  }
  assert.match(GF.stockTile("GROWW", "Groww"), /assets\/stocks\/GROWW\.png/);
  assert.match(GF.stockTile("Groww", "Groww"), /assets\/stocks\/GROWW\.png/);
  // Jio cluster: JFSL is bundled (JIOFIN.png); the "Jio Platforms" spellings
  // from the report and platform-style tickers resolve to the same tile.
  for (const sym of ["JIOFIN", "JIOFIN.NS", "JIOFIN.BO", "jiofin", "JIOPLATFORM", "JIOPLATFORMS"]) {
    const m = GF.stockMatch(sym, "");
    assert.ok(m, `expected JioFin match for ${sym}`);
    assert.equal(m.file, "JIOFIN.png", sym);
  }
  for (const name of ["Jio Financial Services", "Jio Financial Services Limited", "Jio Financial", "Jio Platforms", "Jio Platforms Limited"]) {
    assert.equal(GF.stockMatch("", name).file, "JIOFIN.png", name);
    assert.match(GF.stockTile("", name), /assets\/stocks\/JIOFIN\.png/, name);
  }
  // a company name typed into the symbol field resolves by name too
  assert.match(GF.stockTile("Jio Platforms Limited", ""), /assets\/stocks\/JIOFIN\.png/);
  assert.match(GF.stockTile("Jio Financial Services Limited", "Jio Financial Services Limited"), /assets\/stocks\/JIOFIN\.png/);
});

test("auto logo: name-only add derives its ticker; transient failure retries after cooldown, definitive 404 does not", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  const bytes = pngBytes(128, 65);
  const calls = [];
  let online = false;
  w.fetch = async (url) => {
    const u = String(url); calls.push(u);
    if (u.includes("NOTFOUNDCO")) return mock404();
    if (!online) throw new Error("offline");
    return mockOk(bytes);
  };
  // name-only add (no stored symbol): the tile must carry the derived ticker
  // so the ticker-keyed resolver can fire and paint it later.
  const tile = GF.stockTile("", "Kotak Mahindra Bank");
  assert.match(tile, /brandtile/);
  assert.match(tile, /data-ft-ticker="KOTAKBANK"/);
  assert.doesNotMatch(tile, /\x3cimg/);
  await tick(80);
  assert.ok(calls.some((u) => u.includes("image-stock/KOTAKBANK.NS.png")), "derived ticker must be fetched");
  // transient failure: immediate re-resolve is cooled down (no extra calls)
  const afterFirst = calls.length;
  assert.equal(await GF._resolveAutoStockLogo("KOTAKBANK"), null);
  assert.equal(calls.length, afterFirst, "cooldown must suppress the immediate retry");
  // after the cooldown, back online, the same ticker resolves and caches
  GF._stockLogoFailedAt.set("KOTAKBANK", Date.now() - 70000);
  online = true;
  const url = await GF._resolveAutoStockLogo("", "Kotak Mahindra Bank");
  assert.match(url, /^data:image\/png;base64,/);
  const cachedTile = GF.stockTile("", "Kotak Mahindra Bank");
  assert.match(cachedTile, /data:image\/png;base64,/);
  assert.match(cachedTile, /\x3cimg/);
  // definitive 404 on both suffixes: tried exactly twice, then suppressed
  const before404 = calls.filter((u) => u.includes("NOTFOUNDCO")).length;
  assert.equal(await GF._resolveAutoStockLogo("NOTFOUNDCO"), null);
  assert.equal(calls.filter((u) => u.includes("NOTFOUNDCO")).length, before404 + 2, "NS then BO");
  assert.equal(await GF._resolveAutoStockLogo("NOTFOUNDCO"), null);
  assert.equal(calls.filter((u) => u.includes("NOTFOUNDCO")).length, before404 + 2, "404 tickers must not refetch this session");
});
