// v8.0.1: scrolling inside a sheet (Add/Edit transaction first) must never
// move the screen behind it. The shared GF.sheet stack holds a body scroll
// lock from the first sheet until the last one closes, the sheet body is the
// one constrained scroller (flex shrink + overscroll containment), and
// scrim/handle/header gestures are contained instead of chaining to the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const css = readFileSync("web/src/styles.css", "utf8");
const ui = readFileSync("web/src/ui.js", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const persist = readFileSync("web/src/persist.js", "utf8");
const v801css = css.slice(css.indexOf("v8.0.1:"));

test("v8.x version follows package.json (code 80001 by derivation)", () => {
  const [major, minor, patch] = pkg.version.split(".").map(Number);
  assert.equal(major, 8);
  assert.ok(major * 10000 + minor * 100 + patch >= 80001, "8.x code never goes below 8.0.1 (80001)");
  assert.match(persist, /8\.0\.1: sheets scroll smoothly/);
});

test("sheet scroll containment CSS: page lock, sheet-body scroller, scrim/header contained", () => {
  assert.match(v801css, /html\.gf-sheet-lock,html\.gf-sheet-lock body\{overflow:hidden;overscroll-behavior:none\}/);
  assert.match(v801css, /\.sheet\{overscroll-behavior:contain;/);
  assert.match(v801css, /\.scrim\{touch-action:none;overscroll-behavior:contain;/);
  assert.match(v801css, /\.sheet \.grab,\.sheet \.shead\{flex:none\}/);
  assert.match(v801css, /\.sheet \.sbody\{flex:1 1 auto;min-height:0;touch-action:auto;overscroll-behavior:contain\}/);
});

test("sheet performance CSS: no per-chip blur inside sheets, sheet motion matches close removal", () => {
  assert.match(v801css, /\.sheet \.chip,\.sheet \.catgrid button,\.sheet \.seg\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
  assert.match(v801css, /\.sheet\{overscroll-behavior:contain;transition:transform \.32s var\(--ease\)\}/);
  // Base chip material outside sheets is untouched (v6.6 pin).
  assert.match(css, /\.chip\{-webkit-backdrop-filter:var\(--blur\);backdrop-filter:var\(--blur\)/);
});

test("scroll lock is stack-counted in ui.js and gestures outside the sheet body are stopped", () => {
  assert.match(ui, /const lockSheetScroll = \(\) => \{/);
  assert.match(ui, /const unlockSheetScroll = \(\) => \{/);
  assert.match(ui, /if \(stack\.length === 1\) lockSheetScroll\(\);/);
  assert.match(ui, /if \(!stack\.length\) unlockSheetScroll\(\);/);
  assert.match(ui, /document\.addEventListener\("touchmove", sheetScrollGuard, \{ passive: false \}\);/);
  assert.match(ui, /document\.addEventListener\("wheel", sheetScrollGuard, \{ passive: false \}\);/);
  assert.match(ui, /t\.closest\("\.glass-menu"\)/);
});

function boot() {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

test("Add sheet locks the page, type switches keep the lock, nested sheet keeps it until the last closes", async () => {
  const w = boot(); await tick(); const { GF } = w; await tick(150);
  const d = GF.emptyData();
  d.accounts = [{ id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }];
  d.categories = [...GF.DEFAULT_CATEGORIES, ...GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  d.settings = { ...d.settings, lastAccountId: "test_cash", haptics: false, theme: "light" };
  GF.store.data = d;
  GF.openAdd({ type: "income" });
  const sheet = w.document.querySelector(".sheet");
  const body = sheet.querySelector(".sbody");
  assert.ok(sheet && body);
  assert.equal(w.document.documentElement.classList.contains("gf-sheet-lock"), true, "page locked after first sheet opens");
  assert.equal(GF.sheetStack.length, 1);

  // Gestures inside the sheet body keep scrolling; scrim/handle/page gestures are stopped.
  const wheelOn = (el) => { const e = new w.WheelEvent("wheel", { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  const touchOn = (el) => { const e = new w.Event("touchmove", { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  assert.equal(wheelOn(body.querySelector("#qa-amt")), false, "wheel inside sheet body is allowed");
  assert.equal(touchOn(body.querySelector("#qa-amt")), false, "touch inside sheet body is allowed");
  assert.equal(wheelOn(sheet.querySelector(".grab")), true, "wheel on the handle is contained");
  assert.equal(touchOn(sheet.querySelector(".grab")), true, "touch on the handle is contained");
  assert.equal(wheelOn(sheet.querySelector(".shead")), true, "wheel on the header is contained");
  assert.equal(touchOn(sheet.querySelector(".shead")), true, "touch on the header is contained");
  assert.equal(wheelOn(w.document.querySelector(".scrim")), true, "wheel on the scrim is contained");
  assert.equal(touchOn(w.document.querySelector(".scrim")), true, "touch on the scrim is contained");
  assert.equal(wheelOn(w.document.body), true, "wheel on the page behind is contained");

  // Income/Expense/Transfer switches update in place and never drop the lock.
  body.querySelector('.seg.type button[data-v="transfer"]').click();
  assert.equal(w.document.querySelector(".sheet"), sheet);
  assert.equal(w.document.documentElement.classList.contains("gf-sheet-lock"), true, "lock kept across type switch");
  body.querySelector('.seg.type button[data-v="income"]').click();
  assert.equal(w.document.documentElement.classList.contains("gf-sheet-lock"), true);

  // A nested sheet (confirm-style) keeps the lock until the very last sheet closes.
  GF.sheet({ title: "Nested", body: "<p>nested</p>" });
  assert.equal(GF.sheetStack.length, 2);
  w.dispatchEvent(new w.PopStateEvent("popstate"));
  await tick();
  assert.equal(GF.sheetStack.length, 1, "back closes only the nested sheet");
  assert.equal(w.document.documentElement.classList.contains("gf-sheet-lock"), true, "lock kept while Add sheet remains");

  // Last sheet closes: lock released, page gestures scroll normally again.
  w.dispatchEvent(new w.PopStateEvent("popstate"));
  await tick();
  assert.equal(GF.sheetStack.length, 0);
  assert.equal(w.document.documentElement.classList.contains("gf-sheet-lock"), false, "page unlocked after last sheet closes");
  assert.equal(wheelOn(w.document.body), false, "page wheel allowed again after close");
});
