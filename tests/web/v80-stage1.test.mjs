// v8.0 stage 1: single-source version (8.x, code above 7.0.62), "&"/alias/BSE-code symbols, idle-still background
// with the Visual effects governor, and the no-purple colour rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { audit, isPurple } from "../../scripts/audit-purple.mjs";

const PKG_VERSION = JSON.parse(readFileSync("package.json", "utf8")).version;
const css = readFileSync("web/src/styles.css", "utf8");

function boot({ reduce = false, storage = {} } = {}) {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.GF_BUILD_VERSION = PKG_VERSION;
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.matchMedia = (q) => ({ matches: reduce && /reduced-motion/.test(q), addEventListener() {}, addListener() {} });
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => null; // jsdom: no WebGL2 → fallback path
  w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

test("version: package.json 8.x and the derived versionCode installs over 7.0.52 / 7.0.62", () => {
  assert.match(PKG_VERSION, /^8\.\d+\.\d+$/);
  const [M, m, p] = PKG_VERSION.split(".").map(Number);
  const code = M * 10000 + m * 100 + p;
  assert.ok(code > 30062 && code > 30052, "versionCode " + code + " must exceed the last 7.0.x build");
  const wf = readFileSync(".github/workflows/android-build.yml", "utf8");
  assert.match(wf, /GF_VERSION_CODE=\$\(\(MAJOR \* 10000 \+ MINOR \* 100 \+ PATCH\)\)/);
  assert.match(wf, /a4d562908912046c3aa1590c37996c13dcac5b7c25f36ca71d2740279c1507ab/, "signing-key check kept");
  assert.doesNotMatch(wf, /Finance Tracker v?7\.4/, "release notes no longer say 7.4");
});

test("& symbols, legacy aliases and 6-digit BSE codes resolve to real tickers", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.yahSym("M&M", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("MANDM", "NSE"), "M&M.NS");
  assert.equal(GF.yahSym("JANDKBANK", "NSE"), "J&KBANK.NS");
  assert.equal(GF.yahSym("J&KBANK", "BSE"), "J&KBANK.BO");
  assert.equal(GF.yahSym("BAJAJAUTO", "NSE"), "BAJAJ-AUTO.NS");
  assert.equal(GF.yahSym("MANDMFIN", "NSE"), "M&MFIN.NS");
  // BSE scrip codes: mapped through the Upstox BSE instrument master, always on BSE
  assert.equal(GF.BSE_CODES["500520"], "M&M");
  assert.equal(GF.yahSym("500520", "BSE"), "M&M.BO");
  assert.equal(GF.yahSym("500520", "NSE"), "M&M.BO", "a scrip code is BSE-only even if the holding says NSE");
  assert.equal(GF.yahSym("500325.BO", "BSE"), "RELIANCE.BO");
  assert.equal(GF.yahSym("599999", "BSE"), "599999.BO", "unknown codes stay numeric on BSE");
  // the URL form keeps & encoded, never ANDed
  assert.equal(encodeURIComponent(GF.yahSym("M&M", "NSE")), "M%26M.NS");
  // stored holding untouched
  const inv = { id: "x", name: "J&K Bank", category: "stock", symbol: "JANDKBANK", exchange: "NSE", qty: 1, avgPrice: 100, invested: 100 };
  GF.store.data.investments.push(inv);
  assert.equal(GF.mktKeyFor(inv), "J&KBANK.NS");
  assert.equal(inv.symbol, "JANDKBANK");
});

test("Kotlin YahooSymbols never retries a numeric BSE code on NSE and maps the same aliases", () => {
  const kt = readFileSync("android/app/src/main/java/com/samiulla/glassfinance/market/MarketParser.kt", "utf8");
  assert.match(kt, /if \(base\.all \{ it\.isDigit\(\) \}\) return listOf\("\$base\.BO"\)/);
  for (const a of ['"MANDM" to "M&M"', '"JANDKBANK" to "J&KBANK"', '"BAJAJAUTO" to "BAJAJ-AUTO"']) assert.ok(kt.includes(a), a);
  const t = readFileSync("android/app/src/test/java/com/samiulla/glassfinance/market/MarketParserTest.kt", "utf8");
  assert.match(t, /bseScripCodeIsNeverRetriedOnNse/);
});

test("background is still at idle: orb drift paused by default, only Glass mode nudges it briefly", async () => {
  assert.match(css, /\.orbs i\{filter:none!important;animation-play-state:paused!important\}/);
  assert.match(css, /html\[data-fx=glass\]\.fx-drift\[data-motion=full\] \.orbs i\{animation-play-state:running!important\}/);
  const w = boot(); await tick();
  const GF = w.GF, root = w.document.documentElement;
  assert.equal(GF.fx.setting, "auto");
  assert.equal(root.dataset.fx, "balanced");
  assert.equal(root.dataset.lens, "css", "no WebGL2 in jsdom → documented CSS-lens fallback");
  GF.fxNudge();
  assert.ok(!root.classList.contains("fx-drift"), "Auto never animates the background");
  GF.store.setSettings({ effects: "glass" }, true); GF.applyEffects();
  assert.equal(root.dataset.fx, "glass");
  GF.fxNudge();
  assert.ok(root.classList.contains("fx-drift"), "Glass drifts after a screen change…");
  GF.store.setSettings({ effects: "reduced" }, true); GF.applyEffects();
  assert.equal(root.dataset.fx, "reduced");
  assert.equal(root.dataset.motion, "reduce");
  assert.ok(!root.classList.contains("fx-drift"), "…and stops when the mode changes");
});

test("effects resolution: low memory → smooth; OS reduced motion → no motion, no WebGL lens", async () => {
  const w = boot({ reduce: true }); await tick();
  const GF = w.GF;
  assert.equal(GF.fx.reducedMotion, true);
  assert.equal(w.document.documentElement.dataset.motion, "reduce");
  const r = GF.resolveEffects("auto", { webgl2: true, lowMemory: true, reducedMotion: false });
  assert.equal(r.mode, "smooth"); assert.equal(r.webglLens, false);
  const g = GF.resolveEffects("auto", { webgl2: true, lowMemory: false, reducedMotion: false });
  assert.equal(g.mode, "balanced"); assert.equal(g.webglLens, true);
  assert.equal(GF.resolveEffects("bogus", { webgl2: false, lowMemory: false, reducedMotion: false }).setting, "auto");
});

test("Settings shows the Visual effects control and it saves the choice", async () => {
  const w = boot(); await tick();
  const GF = w.GF;
  w.location.hash = "#/settings"; await tick(120);
  const btns = [...w.document.querySelectorAll('[data-act="setEffects"]')];
  assert.deepEqual(btns.map((b) => b.dataset.v), ["auto", "smooth", "glass", "reduced"]);
  GF.acts.setEffects(btns[1]);
  assert.equal(GF.store.data.settings.effects, "smooth");
  assert.equal(w.document.documentElement.dataset.fx, "smooth");
});

test("no purple: audit finds no purple/violet literal; saved purple colours render as slate", async () => {
  assert.deepEqual(audit(), []);
  const w = boot(); await tick();
  const GF = w.GF;
  assert.equal(GF.uiColor("#8b5cf6"), "#94a3b8");
  assert.equal(GF.uiColor("#7c3aed"), "#64748b");
  assert.ok(["#334155", "#64748b", "#94a3b8"].includes(GF.uiColor("#ec4899")), "pink-magenta maps to a slate shade");
  assert.equal(GF.uiColor("#10b981"), "#10b981");
  assert.equal(GF.uiColor("#3b82f6"), "#3b82f6");
  const html = GF.catIcon({ color: "#8b5cf6", icon: "🎬" });
  assert.ok(!/8b5cf6/i.test(html) && /#94a3b826/.test(html));
  assert.ok(isPurple(139, 92, 246) && !isPurple(59, 130, 246) && !isPurple(200, 200, 200));
});
