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

test("selected vs unselected tabs are unmistakable in both themes, strictly neutral", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const v69 = css.slice(css.indexOf("v6.9: fast switching"));
  assert.ok(v69.length > 500, "v6.9 section present at end of stylesheet");
  // Main nav: bold near-black selected vs muted 500 unselected, dark mirrored.
  assert.match(v69, /\.tabbar a\{color:#6f6f6f;font-weight:500;opacity:\.85\}/);
  assert.match(v69, /\.tabbar a\[aria-current=page\][^}]*\{color:#0a0a0c;font-weight:800;opacity:1\}/);
  assert.match(v69, /:root\[data-theme=dark\] \.tabbar a\{color:#a3a3a3;font-weight:500\}/);
  assert.match(v69, /:root\[data-theme=dark\] \.tabbar a\[aria-current=page\][^}]*\{color:#ffffff;font-weight:800\}/);
  // Segmented controls (Bills / Analytics incl. Custom) share the same separation.
  assert.match(v69, /\.seg-lens button\{color:#6f6f6f;font-weight:500\}/);
  assert.match(v69, /\.seg-lens button\[aria-pressed=true\][^}]*\{color:#0a0a0c;font-weight:800\}/);
  assert.match(v69, /:root\[data-theme=dark\] \.seg-lens button\[aria-pressed=true\][^}]*\{color:#ffffff;font-weight:800\}/);
  assert.match(v69, /\.seg\{background-color:rgba\(28,30,36,\.10\)\}/);
  assert.match(v69, /\.seg:not\(\.seg-lens\) button\[aria-pressed=true\][^}]*box-shadow:0 0 0 1px rgba\(28,30,36,\.20\)/);
  // Lens material: near-solid frosted white + neutral rim ring vs the muted track.
  assert.match(v69, /\.tab-pill,\.seg-lens-pill\{background-color:rgba\(255,255,255,\.95\)/);
  assert.match(v69, /:root\[data-theme=dark\] \.tab-pill,:root\[data-theme=dark\] \.seg-lens-pill\{background-color:rgba\(255,255,255,\.30\)[^}]*border-color:rgba\(255,255,255,\.5\)/);
  // Blur pauses while the lens travels, so the move composites instead of repainting.
  assert.match(v69, /\.tabbar\[data-glass-traveling\] \.tab-pill,\.seg-lens\[data-glass-traveling\] \.seg-lens-pill\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
  // Add-sheet selectors mirror the separation (muted 500 vs solid-ring 800).
  assert.match(v69, /\.sheet #qa-type-fields \[data-acc\] \.chip,\.sheet #qa-days \.chip,\.sheet #qa-pm \.chip\{color:#5f5f5f;font-weight:500\}/);
  assert.match(v69, /\.sheet #qa-type-fields \.catgrid button\{color:#555555;font-weight:500\}/);
  assert.match(v69, /\.sheet #qa-type-fields \[data-acc\] \.chip\[aria-pressed=true\][^}]*color:#0a0a0c;font-weight:800[^}]*box-shadow:0 0 0 1px rgba\(28,30,36,\.20\)/);
  assert.match(v69, /:root\[data-theme=dark\] \.sheet #qa-type-fields \[data-acc\] \.chip\[aria-pressed=true\][^}]*color:#ffffff;font-weight:800/);
  assert.match(v69, /\.sheet #qa-type-fields \.catgrid\[hidden\]\{display:none!important\}/);
  // Reduced transparency: solid fills keep the selected tab identifiable.
  const rt = v69.slice(v69.indexOf("prefers-reduced-transparency:reduce"));
  assert.match(rt, /\.tab-pill,\.seg-lens-pill\{[^}]*background-color:#ffffff/);
  assert.match(rt, /:root\[data-theme=dark\] \.tab-pill,:root\[data-theme=dark\] \.seg-lens-pill\{background-color:#4a4d55/);
  assert.match(rt, /\.sheet #qa-type-fields \[data-acc\] \.chip\[aria-pressed=true\][^}]*background-color:#ffffff[^}]*font-weight:800/);
  assert.doesNotMatch(v69, /purple|violet|indigo|79,\s*92,\s*240|139,\s*92,\s*246|var\(--accent|#3291ff/i);
});

test("lens motion is compositor-only: cached boxes, width writes stay outside animation frames", () => {
  const app = readFileSync("web/src/app.js", "utf8");
  const ui = readFileSync("web/src/ui.js", "utf8");
  assert.equal((app.match(/slide: \{ omega: 14, zeta: 0\.75 \}/g) || []).length, 2, "both lenses use the upstream slide spring");
  assert.match(app, /let boxCache = \[\]/);
  assert.match(app, /const measureBoxes = /);
  assert.equal((app.match(/pill\.style\.transform = `translate3d\(/g) || []).length, 2, "both lens renderers move via translate3d; button motion is checked separately");
  assert.equal((app.match(/const setPillWidth = /g) || []).length, 2);
  assert.equal((app.match(/\.style\.width = v;/g) || []).length, 2, "pill width written only inside setPillWidth helpers");
  assert.doesNotMatch(app, /pill\.style\.width = baseW/);
  assert.match(ui, /dur = GF\.reducedMotion\(\) \? 0 : 450;/, "Home count-up shortened so returning Home does not feel laggy");
  const sheetAdd = readFileSync("web/src/sheet-add.js", "utf8");
  assert.doesNotMatch(sheetAdd, /fields\.innerHTML = typeFields\(\)/, "sheet type fields are never rebuilt after first draw");
  assert.match(sheetAdd, /data-cat-for="income"/);
  assert.match(sheetAdd, /id="qa-acc-label"/);
});
