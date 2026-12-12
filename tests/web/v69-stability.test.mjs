// v6.9: fast, flash-free switching — sheet fields update in place (no rebuilds),
// travelling lenses composite on transform only, and the selected tab is obvious
// in light/dark at a glance while staying strictly neutral.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

function boot() {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

test("Add-sheet type/account taps update fields in place: nodes never rebuilt, states always correct", async () => {
  const w = boot(); await tick();
  const { GF } = w;
  await tick(150);
  // Synthetic test-only data; no private screenshot values enter the test.
  const d = GF.emptyData();
  d.accounts = [
    { id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false },
    { id: "test_bank", name: "Test Bank", type: "bank", icon: "◇", color: "#888", opening: 0, archived: false },
  ];
  d.categories = [...GF.DEFAULT_CATEGORIES, ...GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  d.settings = { ...d.settings, lastAccountId: "test_cash", haptics: false, theme: "light" };
  GF.store.data = d;
  GF.openAdd({ type: "expense" });
  const sheet = w.document.querySelector(".sheet");
  const body = sheet.querySelector(".sbody");
  const fields = body.querySelector("#qa-type-fields");
  const catsec = body.querySelector("#qa-catsec");
  const tosec = body.querySelector("#qa-tosec");
  const expenseGrid = body.querySelector('[data-cat-for="expense"]');
  const incomeGrid = body.querySelector('[data-cat-for="income"]');
  const accLabel = body.querySelector("#qa-acc-label");
  const firstChip = body.querySelector('[data-acc="accountId"] .chip');
  const firstCat = body.querySelector('[data-cat-for="expense"] [data-cat]');
  assert.ok(fields && catsec && tosec && expenseGrid && incomeGrid && accLabel && firstChip && firstCat);
  assert.equal(expenseGrid.hidden, false);
  assert.equal(incomeGrid.hidden, true);
  assert.equal(tosec.hidden, true);
  assert.equal(accLabel.textContent, "Account");
  const choose = (selector) => { const node = body.querySelector(selector); assert.ok(node, selector); node.click(); };

  // Account tap: pressed state moves in place; nothing is rebuilt.
  choose('[data-acc="accountId"] .chip[data-v="test_bank"]');
  assert.equal(body.querySelector("#qa-type-fields"), fields);
  assert.equal(body.querySelector('[data-cat-for="expense"]'), expenseGrid);
  assert.equal(body.querySelector('[data-acc="accountId"] .chip'), firstChip);
  assert.equal(body.querySelector('[data-cat-for="expense"] [data-cat]'), firstCat);
  assert.equal(body.querySelector('[data-acc="accountId"] .chip[data-v="test_bank"]').getAttribute("aria-pressed"), "true");
  assert.equal(body.querySelector('[data-acc="accountId"] .chip[data-v="test_cash"]').getAttribute("aria-pressed"), "false");
  assert.equal(body.querySelector('#qa-pm .chip[aria-pressed="true"]').textContent, "UPI");

  // Transfer: category section hides, From/To rows show, To excludes From — same nodes.
  choose('.seg.type button[data-v="transfer"]');
  assert.equal(body.querySelector("#qa-type-fields"), fields);
  assert.equal(body.querySelector("#qa-catsec"), catsec);
  assert.equal(body.querySelector("#qa-tosec"), tosec);
  assert.equal(catsec.hidden, true);
  assert.equal(tosec.hidden, false);
  assert.equal(body.querySelectorAll("[data-acc]").length, 2);
  assert.equal(accLabel.textContent, "From");
  const toCash = body.querySelector('[data-acc="toAccountId"] .chip[data-v="test_cash"]');
  const toBank = body.querySelector('[data-acc="toAccountId"] .chip[data-v="test_bank"]');
  assert.equal(toCash.getAttribute("aria-pressed"), "true");
  assert.equal(toBank.getAttribute("aria-disabled"), "true");
  assert.equal(toBank.getAttribute("aria-pressed"), "false");

  // Back to expense, then income: only visibility and pressed states change.
  choose('.seg.type button[data-v="expense"]');
  assert.equal(body.querySelector('[data-cat-for="expense"]'), expenseGrid);
  assert.equal(catsec.hidden, false);
  assert.equal(tosec.hidden, true);
  assert.equal(accLabel.textContent, "Account");
  // The hidden To row still excludes the current From account, ready for transfer.
  assert.equal(body.querySelector('[data-acc="toAccountId"] .chip[data-v="test_bank"]').getAttribute("aria-disabled"), "true");
  choose('.seg.type button[data-v="income"]');
  assert.equal(body.querySelector('[data-cat-for="income"]'), incomeGrid);
  assert.equal(incomeGrid.hidden, false);
  assert.equal(expenseGrid.hidden, true);
  choose('[data-cat-for="income"] [data-cat="cat_salary"]');
  assert.equal(body.querySelector('[data-cat-for="income"] [data-cat="cat_salary"]').getAttribute("aria-pressed"), "true");
  assert.equal(body.querySelector("#qa-merchant-label").textContent, "Source");
});

test("v6.11 static tab selection is clear, neutral, motionless and available in both themes", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const tabStyles = css.slice(css.indexOf("/* v6.11: tab selection"), css.indexOf("/* v6.11 add-income/expense"));
  assert.match(tabStyles, /\.tabbar a\{[^}]*transition:none!important;transform:none!important/);
  assert.match(tabStyles, /\.tabbar a\[aria-current=page\][^}]*background-color:rgba\(255,255,255,\.88\)!important[^}]*color:#0a0a0c!important;font-weight:800/);
  assert.match(tabStyles, /:root\[data-theme=dark\] \.tabbar a\[aria-current=page\][^}]*color:#fff!important/);
  assert.match(tabStyles, /\.seg-tabs button\[aria-pressed=true\][^}]*background-color:rgba\(255,255,255,\.92\)!important[^}]*font-weight:800/);
  assert.match(tabStyles, /:root\[data-theme=dark\] \.seg-tabs button\[aria-pressed=true\][^}]*color:#fff!important/);
  assert.match(tabStyles, /min-width:44px;min-height:44px/);
  assert.match(tabStyles, /prefers-reduced-transparency:reduce/);
  assert.doesNotMatch(tabStyles, /purple|violet|indigo|79,\s*92,\s*240|139,\s*92,\s*246|var\(--accent|linear-gradient/i);
  assert.doesNotMatch(css, /\.tab-pill|\.seg-lens-pill|data-glass-traveling|tab-under-lens|seg-under-lens/);
});

test("v6.11 no tab motion engine or lens remains; sheet fields still update without rebuild", () => {
  const app = readFileSync("web/src/app.js", "utf8");
  const bills = readFileSync("web/src/screens-bills.js", "utf8");
  const analytics = readFileSync("web/src/screens-analytics.js", "utf8");
  const sheetAdd = readFileSync("web/src/sheet-add.js", "utf8");
  for (const source of [app, bills, analytics]) assert.doesNotMatch(source, /seg-lens|GlassTabsLens|segLens\(|syncGlassTabs|glassTraveling|seg-under-lens|tab-under-lens/);
  assert.doesNotMatch(sheetAdd, /fields\.innerHTML = typeFields\(\)/, "sheet type fields are never rebuilt after first draw");
  assert.match(sheetAdd, /data-cat-for="income"/);
  assert.match(sheetAdd, /id="qa-acc-label"/);
  assert.doesNotMatch(app, /omega: 14, zeta: 0\.75|TRAVEL_W = 0\.12|data-glass-traveling/);
});
