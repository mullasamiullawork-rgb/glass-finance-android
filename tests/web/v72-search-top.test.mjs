// v7.2: glass search bar at the top of Home (replacing the greeting), one glass
// surface per upstream glass-search.tsx, droplets bud/melt, group Search focuses it.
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
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
function spyRender(w) {
  const GF = w.GF, orig = GF.render; let n = 0;
  GF.render = (...a) => { n++; return orig(...a); };
  return { get count() { return n; }, restore() { GF.render = orig; } };
}

test("home: search bar at top where the greeting was, group Search focuses it, typing in place", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  w.location.hash = "#/home"; GF.render(); await tick(120);
  const view = doc.querySelector("#view");
  assert.ok(view, "home renders");
  assert.doesNotMatch(view.textContent, /Good (evening|morning|afternoon|night)/, "greeting text is gone from Home");
  const acc = GF.store.data.accounts.find((a) => !a.archived);
  const catE = GF.store.data.categories.find((c) => c.kind === "expense");
  GF.store.upsert("transactions", { type: "expense", amount: 424200, accountId: acc.id, categoryId: catE.id, dateTime: "2026-09-07T12:00", merchant: "ZebraMartXyz", paymentMethod: "UPI" });
  const wrap = doc.querySelector("#gs-wrap"), inp = doc.querySelector("#gs-q"), res = doc.querySelector("#gs-res");
  assert.ok(wrap && inp && res, "search field mounted on Home");
  assert.ok(wrap.contains(inp) && wrap.contains(res), "field and results live in one glass surface");
  const hero = doc.querySelector(".hero");
  assert.ok(hero, "balance hero still present");
  assert.ok(wrap.compareDocumentPosition(hero) & w.Node.DOCUMENT_POSITION_FOLLOWING, "search bar sits above the hero, at the top");
  const grpSearch = doc.querySelector('.glass-bgroup-body [data-act="focusSearch"]');
  assert.ok(grpSearch, "button-group Search item is the focus action");
  assert.equal(doc.querySelector('.glass-bgroup-body a[href="#/search"]'), null, "group Search no longer opens a separate screen/field");
  grpSearch.click(); await tick(40);
  assert.equal(doc.activeElement, inp, "group Search focuses the top field");

  const spy = spyRender(w);
  inp.value = catE.name;
  inp.dispatchEvent(new w.Event("input", { bubbles: true })); await tick(150);
  assert.equal(doc.querySelector("#gs-q"), inp, "typing keeps the same field node");
  assert.equal(doc.querySelector("#gs-res"), res, "results paint into the same container");
  assert.equal(spy.count, 0, "typing never triggers GF.render()");
  assert.ok(wrap.classList.contains("open"), "surface grows open over the results");
  const chipLabels = [...doc.querySelectorAll("#gs-chips .gs-chip")].map((c) => c.textContent.trim());
  assert.ok(chipLabels.includes("Transactions") && chipLabels.includes("Categories"), "answered-layer chips line up inside the surface: " + chipLabels.join(","));
  doc.querySelector('#gs-chips .gs-chip[data-chip="tx"]').click(); await tick(120);
  assert.equal(doc.querySelector("#gs-scope-label").textContent, "Transactions", "chip scopes to Transactions");
  assert.equal(doc.querySelectorAll("#gs-chips .gs-chip").length, 0, "chips hide while scoped");
  assert.ok(res.querySelector(".item"), "scoped transactions listed");
  spy.restore();
});

test("home: empty focused field buds layer droplets off its end", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  w.location.hash = "#/home"; GF.render(); await tick(120);
  const inp = doc.querySelector("#gs-q");
  inp.focus(); await tick(2150);
  const drops = doc.querySelector("#gs-drops");
  assert.ok(drops.classList.contains("on"), "droplets bud off the field end after layersAfter");
  const btns = [...drops.querySelectorAll(".gs-drop")];
  assert.equal(btns.length, 4, "four layer droplets");
  assert.equal(btns[3].style.right, "0px", "last droplet sits at the field end");
  assert.equal(btns[0].style.right, "168px", "droplets step back by HEIGHT+GAP (48+8)");
  btns[1].click(); await tick(80);
  assert.equal(doc.querySelector("#gs-scope-label").textContent, "Accounts", "droplet scopes to its layer");
});

test("search sources: upstream constants, one-surface CSS, finance-only, no greeting code", () => {
  const extra = readFileSync("web/src/screens-extra.js", "utf8");
  const block = extra.slice(extra.indexOf("GLOBAL SEARCH (v7.2"), extra.indexOf("PIN LOCK"));
  assert.ok(block.length > 1000, "v7.2 search block present");
  for (const c of ["GS_HEIGHT = 48", "GS_GAP = 8", "GS_BODY_MIN = 120", "GS_MELT_MS = 91", "GS_LAYERS_AFTER = 2000"])
    assert.ok(block.includes(c), "upstream constant present: " + c);
  assert.doesNotMatch(block, /Quran|khutbah|hijri|adhan|qibla|mushaf|Istanbul/i, "demo Islamic-app/weather data does not ship");
  assert.doesNotMatch(block, /gs-sec|gs-clear/, "old grouped-sections/clear-button pieces are gone");
  const home = readFileSync("web/src/screens-home.js", "utf8");
  assert.doesNotMatch(home, /const greeting|Good evening|Good morning|Good afternoon|Good night/, "no greeting helper or copy remains");
  assert.match(home, /glassSearchHtml\("home-search"\)/, "Home renders the search bar at the top");
  assert.match(home, /data-act="focusSearch"/, "group Search focuses the top field");
  const css = readFileSync("web/src/styles.css", "utf8");
  const cssBlock = css.slice(css.indexOf("GlassSearch adaptation (v7.2)"), css.indexOf("v7 switch refresh"));
  assert.match(cssBlock, /\.gs-fieldrow\{[^}]*height:48px/, "48px field row");
  assert.match(cssBlock, /border-radius:24px/, "24px field corners");
  assert.match(cssBlock, /saturate\(200%\) blur\(3\.5px\)/, "upstream tint/blur/saturate frost");
  assert.match(cssBlock, /\.gs-drop\{[^}]*width:48px;height:48px/, "48px droplets");
  assert.match(cssBlock, /\.home-actions\{/, "home actions row");
  assert.match(cssBlock, /prefers-reduced-motion:reduce/, "reduced-motion snap");
  assert.match(cssBlock, /prefers-reduced-transparency:reduce/, "reduced-transparency solid fallback");
  assert.doesNotMatch(cssBlock, /3291ff/i, "no upstream blue accent");
});

test("#/search screen still mounts the same component", async () => {
  const w = boot(); await tick(120);
  w.location.hash = "#/search"; w.GF.render(); await tick(150);
  const doc = w.document;
  assert.ok(doc.querySelector("#gs-wrap #gs-q"), "search screen field present");
  assert.ok(doc.querySelector("#gs-wrap #gs-res"), "search screen results container present");
});
