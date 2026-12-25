// v7.3 regression: keep the spring lens exclusive to the main bottom navigation.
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

test("v7.3 retains one main-nav lens and no in-app segmented-control lens", () => {
  const app = readFileSync("web/src/app.js", "utf8");
  const bills = readFileSync("web/src/screens-bills.js", "utf8");
  const analytics = readFileSync("web/src/screens-analytics.js", "utf8");
  const template = readFileSync("web/index.template.html", "utf8");
  const css = readFileSync("web/src/styles.css", "utf8");
  for (const [name, source] of [["app", app], ["Bills", bills], ["Analytics", analytics], ["template", template], ["CSS", css]]) {
    assert.doesNotMatch(source, /seg-lens-pill|data-seg-lens|seg-under-lens|tab-under-lens|data-glass-traveling|data-glass-moving|syncGlassTabs/, name);
  }
  assert.match(app, /lens\.className = "nav-glass-lens"/);
  assert.match(css, /\.tabbar \.nav-glass-lens\{/);
  assert.doesNotMatch(bills + analytics, /nav-glass-lens|seg-lens-pill|data-glass-traveling/);
  // v7.0.55: the main bottom nav now legitimately runs its own spring frame
  // loop (upstream GlassTabBar motion); in-app segmented controls still must not.
  assert.doesNotMatch(app, /function segLens\(|function glassTabsLens\(/);
  assert.doesNotMatch(template, /id="gf-glass-refraction"/);
  assert.match(template, /id="gf-glass-button-refraction"/, "button refraction remains independent");
});

test("v7.3 uses a neutral moving main-nav lens and static in-app glass selections", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const nav = css.slice(css.indexOf("/* v6.11: tab selection"), css.indexOf("/* v7.5: Add transaction"));
  assert.match(nav, /\.tabbar a\[aria-current=page\][^}]*background-color:rgba\(255,255,255,\.88\)!important/);
  assert.match(nav, /\.tabbar a\[aria-current=page\][^}]*color:#0a0a0c!important;font-weight:800/);
  assert.match(nav, /\.tabbar a\[aria-current=page\] svg\{transform:none!important;transition:none!important\}/);
  assert.match(nav, /:root\[data-theme=dark\] \.tabbar a\[aria-current=page\][^}]*background-color:rgba\(255,255,255,\.20\)!important[^}]*color:#fff!important/);
  assert.match(nav, /\.seg-tabs button\[aria-pressed=true\][^}]*background-color:rgba\(255,255,255,\.92\)!important[^}]*color:#0a0a0c!important;font-weight:800/);
  assert.match(nav, /:root\[data-theme=dark\] \.seg-tabs button\[aria-pressed=true\][^}]*color:#fff!important;font-weight:800/);
  assert.match(nav, /min-width:44px;min-height:44px/);
  assert.match(nav, /transition:none!important;transform:none!important/);
  assert.match(nav, /prefers-reduced-transparency:reduce/);
  assert.doesNotMatch(nav, /purple|violet|indigo|79,\s*92,\s*240|139,\s*92,\s*246|var\(--accent|linear-gradient/i);
  assert.match(nav, /\.seg-tabs button:before,\.seg-tabs button:after\{filter:none!important\}/);
  const v73 = css.slice(css.indexOf("v7.3: Groww MTF-inspired"));
  assert.match(v73, /\.tabbar \.nav-glass-lens\{[\s\S]*?transition:transform \.48s cubic-bezier/);
  assert.match(v73, /:root\[data-theme=dark\] \.tabbar \.nav-glass-lens\{[\s\S]*?rgba\(255,255,255,\.20\)/);
  assert.match(v73, /\.seg button\[aria-pressed=true\]\{[\s\S]*?box-shadow:0 3px 10px/);
});

test("v7.3 navigation lens is unique while Bills and Analytics selection stays static", async () => {
  const w = boot(); await tick(150);
  const { GF } = w;
  const data = GF.emptyData();
  data.accounts = [{ id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }];
  data.categories = [...GF.DEFAULT_CATEGORIES, ...GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  data.settings = { ...data.settings, lastAccountId: "test_cash", theme: "light" };
  const today = GF.D.today(), billCat = data.categories.find((c) => c.id === "cat_bills");
  data.bills = [
    { id: "test-upcoming", name: "Test Upcoming", amount: 1000, dueDate: GF.D.addDays(today, 5), paid: false, repeat: "none", categoryId: billCat.id },
    { id: "test-due", name: "Test Due", amount: 2000, dueDate: today, paid: false, repeat: "none", categoryId: billCat.id },
    { id: "test-overdue", name: "Test Overdue", amount: 3000, dueDate: GF.D.addDays(today, -3), paid: false, repeat: "none", categoryId: billCat.id },
    { id: "test-paid", name: "Test Paid", amount: 4000, dueDate: GF.D.addDays(today, -1), paid: true, paidOn: GF.D.addDays(today, -1), repeat: "none", categoryId: billCat.id },
  ];
  GF.store.data = data;

  w.location.hash = "#/analytics"; GF.render(); await tick(20);
  let nav = w.document.querySelector("#tabbar");
  assert.ok(nav.querySelector('a[aria-current="page"]'));
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1);
  assert.equal(nav.querySelectorAll("[data-glass-traveling]").length, 0);

  let range = w.document.querySelector('.seg-tabs[aria-label="Range"]');
  assert.ok(range);
  range.querySelector('button[data-k="year"]').click();
  await tick(20);
  range = w.document.querySelector('.seg-tabs[aria-label="Range"]');
  assert.equal(range.querySelector('button[data-k="year"]').getAttribute("aria-pressed"), "true");
  assert.equal(range.querySelectorAll('button[aria-pressed="true"]').length, 1);
  assert.equal(range.querySelectorAll(".seg-lens-pill").length, 0);
  range.querySelector('button[data-k="custom"]').click();
  await tick(20);
  assert.ok(w.document.querySelector("#an-from") && w.document.querySelector("#an-to"), "Custom still opens date controls");

  w.location.hash = "#/bills"; GF.render(); await tick(20);
  let bills = w.document.querySelector('.seg-tabs[aria-label="Bill status"]');
  const content = w.document.querySelector("#bills-content");
  assert.ok(bills && content);
  bills.querySelector('button[data-v="overdue"]').click();
  assert.equal(w.document.querySelector("#bills-content"), content, "only list content changes in place");
  assert.match(content.textContent, /Test Overdue/);
  bills = w.document.querySelector('.seg-tabs[aria-label="Bill status"]');
  assert.equal(bills.querySelectorAll('button[aria-pressed="true"]').length, 1);
  assert.equal(bills.querySelector('button[data-v="overdue"]').getAttribute("aria-pressed"), "true");
  assert.equal(bills.querySelectorAll(".seg-lens-pill").length, 0);
});
