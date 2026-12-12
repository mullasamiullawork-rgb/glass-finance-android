// v6.8: avoid sheet-wide redraws and scroll/fade flashes; neutral glass FAB.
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

test("Quick Add selection changes keep the sheet, keypad, amount and date field mounted", async () => {
  const w = boot(); await tick();
  const { GF } = w;
  await tick(150);
  // Use synthetic test-only finance data; no private screenshot values enter the test.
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
  const keypad = body.querySelector(".keypad");
  const amount = body.querySelector("#qa-amt");
  const date = body.querySelector("#qa-dt");
  const choose = (selector) => { const node = body.querySelector(selector); assert.ok(node, selector + "; sheet=" + sheet.textContent.slice(0, 180)); node.click(); };

  choose('.seg.type button[data-v="income"]');
  assert.equal(sheet.querySelector(".sbody"), body);
  assert.equal(body.querySelector(".keypad"), keypad);
  assert.equal(body.querySelector("#qa-amt"), amount);
  assert.equal(body.querySelector("#qa-dt"), date);
  assert.equal(body.querySelector('#qa-merchant-label').textContent, "Source");
  assert.equal(body.querySelector('.seg.type button[data-v="income"]').getAttribute("aria-pressed"), "true");

  choose('[data-cat="cat_salary"]');
  const selectedCategory = body.querySelector('[data-cat="cat_salary"]');
  assert.equal(selectedCategory.getAttribute("aria-pressed"), "true");
  choose('[data-acc="accountId"] .chip[data-v="test_bank"]');
  assert.equal(sheet.querySelector(".sbody"), body);
  assert.equal(body.querySelector("#qa-dt"), date);
  assert.equal(body.querySelector('#qa-pm .chip[aria-pressed="true"]').textContent, "UPI");
  choose('[data-day]');
  assert.equal(body.querySelector("#qa-dt"), date);
  assert.equal(date.value.slice(11), GF.D.isoDT(new Date()).slice(11));

  choose('.seg.type button[data-v="transfer"]');
  assert.equal(body.querySelector("#qa-dt"), date);
  assert.equal(body.querySelector('#qa-merchant-label').textContent, "Description");
  assert.equal(body.querySelectorAll('[data-acc]').length, 2);
  choose('.seg.type button[data-v="expense"]');
  assert.equal(body.querySelector("#qa-dt"), date);
  assert.equal(body.querySelector('#qa-merchant-label').textContent, "Merchant");
});

test("base text palette is neutral grey, so selected-label transitions never pass through slate blue", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /--text:#191919;--text2:#6b6b6b;--text3:#8c8c8c;/);
  assert.match(css, /--text:#f5f5f5;--text2:#a8a8a8;--text3:#7a7a7a;/);
  assert.doesNotMatch(css, /--text:#0d1222|--text2:#5b6478|--text2:#a3abbe/);
});

test("route changes scroll instantly and tabs stay static with accessible selection", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const ui = readFileSync("web/src/ui.js", "utf8");
  const v68 = css.slice(css.indexOf("v6.8: stable Android tab changes"));
  assert.match(ui, /root\.style\.scrollBehavior = "auto";[\s\S]*?window\.scrollTo\(0, same \? y : 0\)/);
  assert.match(v68, /\.view,\.view \.list\.glass,\.view \.card,\.view \.hero,\.view > \*\{animation:none!important\}/);
  assert.match(v68, /\.chips\[hidden\]\{display:none!important\}/); // CSS must preserve the hidden recent-merchants state
  assert.match(css, /\.tabbar a\[aria-current=page\][^}]*background-color:rgba\(255,255,255,\.88\)!important/);
  assert.match(css, /\.seg-tabs button\[aria-pressed=true\][^}]*font-weight:800/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css, /\.tab-pill|\.seg-lens-pill|data-glass-traveling/);
});

test("Home FAB uses neutral frosted glass and a contrasting dark plus in both themes", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const v68 = css.slice(css.indexOf("v6.8: stable Android tab changes"));
  assert.match(v68, /\.fab\{[\s\S]*?color:#202127;background-color:rgba\(255,255,255,\.82\)/);
  assert.match(v68, /\.fab svg\{stroke:currentColor\}/);
  assert.match(v68, /:root\[data-theme=dark\] \.fab\{[\s\S]*?color:#fff/);
  assert.match(v68, /@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.fab\{[^}]*background-color:#fff/);
  assert.doesNotMatch(v68, /purple|violet|indigo|79,\s*92,\s*240|139,\s*92,\s*246/i);
});

test("Quick Add selected type, category, account, date and payment states are neutral in both themes", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const sheetAdd = readFileSync("web/src/sheet-add.js", "utf8");
  const neutral = css.slice(css.indexOf("v6.8: selectors highlighted in the transaction sheet"));
  assert.match(sheetAdd, /id="qa-days"/);
  for (const placement of [
    /\.sheet #qa-type-fields \[data-acc\] \.chip\[aria-pressed=true\]/,
    /\.sheet #qa-days \.chip\[aria-pressed=true\]/,
    /\.sheet #qa-pm \.chip\[aria-pressed=true\]/,
    /\.sheet #qa-type-fields \.catgrid button\[aria-pressed=true\]/,
    /\.sheet \.seg\.type button\[aria-pressed=true\]/,
  ]) assert.match(neutral, placement);
  assert.match(neutral, /:root\[data-theme=dark\] \.sheet #qa-type-fields \.catgrid button\[aria-pressed=true\]/);
  assert.match(neutral, /:root\[data-theme=dark\] \.sheet #qa-pm \.chip\[aria-pressed=true\]/);
  assert.match(neutral, /prefers-reduced-transparency:reduce/);
  assert.match(neutral, /\.sheet #qa-type-fields \.catgrid button:focus-visible/);
  assert.doesNotMatch(neutral, /var\(--accent\)|var\(--accent-2\)|79,\s*92,\s*240|139,\s*92,\s*246|#3291ff/i);
});
