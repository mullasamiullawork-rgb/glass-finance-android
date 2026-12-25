// v7.3: MTF-style neutral frost, instant amount keypad, and one main-nav-only moving lens.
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
const tick = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));

function setupFinance(w) {
  const d = w.GF.emptyData();
  d.accounts = [{ id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }];
  d.categories = [...w.GF.DEFAULT_CATEGORIES, ...w.GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  d.settings = { ...d.settings, lastAccountId: "test_cash", haptics: true, theme: "light" };
  w.GF.store.data = d;
}

test("v7.3 rapidly types amount digits in place with no redraw, save, per-key vibration or spring", async () => {
  const w = boot(); await tick(160); setupFinance(w);
  const { GF } = w;
  GF.openAdd({ type: "expense" });
  const sheet = w.document.querySelector(".sheet"), body = sheet.querySelector(".sbody");
  const amount = body.querySelector("#qa-amt"), keypad = body.querySelector(".keypad");
  let renders = 0, haptics = 0;
  const render = GF.render; GF.render = (...args) => { renders++; return render(...args); };
  GF.haptic = () => { haptics++; };
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const start = performance.now();
  for (const digit of digits) {
    const button = keypad.querySelector(`[data-k="${digit}"]`);
    button.click();
    assert.equal(body.querySelector("#qa-amt"), amount, "the amount display remains the same DOM node");
  }
  const elapsed = performance.now() - start;
  assert.equal(amount.textContent, "−₹12,34,56,789");
  assert.ok(elapsed < 100, `nine synthetic keypad taps should update immediately (took ${elapsed.toFixed(1)}ms)`);
  assert.equal(body.querySelector(".keypad"), keypad);
  assert.equal(renders, 0, "no screen render per digit");
  assert.equal(haptics, 0, "digit input does not wait on per-key vibration");
  assert.equal(GF.store.data.transactions.length, 0, "typing does not save");

  body.querySelector('[data-k="⌫"]').click();
  assert.equal(amount.textContent, "−₹1,23,45,678");
  body.querySelector('[data-k="."]').click();
  body.querySelector('[data-k="5"]').click();
  assert.equal(amount.textContent, "−₹1,23,45,678.5", "decimal entry preserves fractional digits");
  assert.equal(renders, 0);
  assert.equal(haptics, 0);
});

test("v7.3 creates one spring lens for main navigation only; sub-tabs stay static", async () => {
  const w = boot(); await tick(170);
  const app = readFileSync("web/src/app.js", "utf8");
  const css = readFileSync("web/src/styles.css", "utf8");
  const style = css.slice(css.lastIndexOf("v7.3: Groww MTF-inspired"));
  const nav = w.document.querySelector("#tabbar");
  const lens = nav.querySelector(":scope > .nav-glass-lens");
  assert.ok(lens, "one lens is owned by the main bottom navigation");
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1);
  assert.match(style, /\.tabbar \.nav-glass-lens\{[\s\S]*?transition:transform \.48s cubic-bezier\(\.22,1\.48,\.36,1\)/);
  assert.match(style, /:root\[data-theme=dark\] \.tabbar \.nav-glass-lens\{[\s\S]*?rgba\(255,255,255,\.20\)/);
  assert.doesNotMatch(style, /\.seg[^{}]*nav-glass-lens|\.seg-lens|tab-under-lens|data-glass-traveling/i);
  assert.match(style, /\.seg button\{[\s\S]*?background-color:transparent!important;background-image:none!important;[\s\S]*?box-shadow:none!important/);
  assert.match(style, /\.seg button\[aria-pressed=true\]\{[\s\S]*?background-color:rgba\(255,255,255,\.82\)!important/);
  assert.match(style, /\.seg button:before,\.seg button:after\{display:none!important;content:none!important\}/);
  assert.doesNotMatch(style.slice(style.indexOf(".seg{"), style.indexOf("/* One neutral spring-glass lens")), /nav-glass-lens|requestAnimationFrame|translate3d/);
  assert.match(app, /bar\.insertBefore\(lens, bar\.firstChild\)/);
  assert.match(app, /GF\.hooks\.afterRender\.push\(sync\)/);

  // Give jsdom stable viewport boxes so the runtime's only lens movement is testable.
  nav.getBoundingClientRect = () => ({ left: 10, top: 600, width: 340, height: 64, right: 350, bottom: 664 });
  const links = [...nav.querySelectorAll("a[data-tab]")];
  links.forEach((link, i) => { link.getBoundingClientRect = () => ({ left: 10 + i * 68, top: 606, width: 68, height: 52, right: 78 + i * 68, bottom: 658 }); });
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  assert.ok(pill, "one resting pill is owned by the main bottom navigation");
  assert.equal(nav.querySelectorAll(".nav-rest-pill").length, 1);
  w.GF.render();
  // v7.0.55 GlassTabBar motion: at rest the pill sits under the selected tab,
  // reaching 4px past each side of it and 4px in from the bar's top/bottom.
  assert.equal(pill.style.left, "-4px", "Home pill starts 4px before the Home tab");
  assert.equal(pill.style.width, "76px", "Home pill covers the tab plus 4px overhang each side");
  assert.equal(pill.style.top, "4px", "Home pill is inset 4px from the bar top");
  assert.equal(pill.style.opacity, "1", "resting pill is fully shown");
  assert.equal(lens.style.opacity, "0", "lifted lens stays hidden at rest");
  assert.equal(links[0].getAttribute("aria-selected"), "true");
  links[3].click();
  for (let i = 0; i < 120 && pill.style.left !== "200px"; i++) await tick(50);
  assert.equal(links[3].getAttribute("aria-current"), "page");
  assert.equal(links[3].getAttribute("aria-selected"), "true");
  assert.equal(pill.style.left, "200px", "the same pill glides to Analytics and settles there");
  assert.equal(pill.style.opacity, "1", "settled pill is fully shown again");
  assert.equal(lens.style.opacity, "0", "lifted lens hands back to the pill once settled");
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1, "navigation never duplicates its lens");

  w.GF.store.data.bills = [{ id: "b1", name: "Test bill", amount: 1000, dueDate: w.GF.D.today(), paid: false, repeat: "none", categoryId: "cat_bills" }];
  w.location.hash = "#/bills"; w.GF.render();
  let segment = w.document.querySelector('.seg-tabs[aria-label="Bill status"]');
  assert.ok(segment);
  segment.querySelector('button[data-v="due"]').click();
  assert.equal(segment.querySelectorAll(".nav-glass-lens,.seg-lens-pill,[data-glass-traveling]").length, 0, "Bills status has no moving lens");
  assert.equal(segment.querySelectorAll('button[aria-pressed="true"]').length, 1);
  w.location.hash = "#/analytics"; w.GF.render();
  segment = w.document.querySelector('.seg-tabs[aria-label="Range"]');
  segment.querySelector('button[data-k="year"]').click();
  assert.equal(segment.querySelectorAll(".nav-glass-lens,.seg-lens-pill,[data-glass-traveling]").length, 0, "Analytics range stays static");
  assert.equal(segment.querySelectorAll('button[aria-pressed="true"]').length, 1);
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1, "only main navigation keeps a lens across routes");
});

test("v7.3 frosted cards match the soft MTF glass reference and have solid fallbacks", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const style = css.slice(css.lastIndexOf("v7.3: Groww MTF-inspired"));
  assert.match(style, /--glass-card-radius:26px/);
  assert.match(style, /--glass-card-bg:rgba\(248,249,247,\.84\)/);
  assert.match(style, /--glass-card-shadow:0 9px 24px rgba\(28,34,30,\.085\),0 2px 7px rgba\(28,34,30,\.045\)/);
  assert.match(style, /background-image:linear-gradient\(155deg,rgba\(255,255,255,\.42\)/);
  assert.match(style, /saturate\(135%\) blur\(var\(--glass-card-blur\)\)/);
  assert.match(style, /:root\[data-theme=dark\]\{[\s\S]*?--glass-card-solid:#2b2e2d/);
  assert.match(style, /prefers-reduced-transparency:reduce[\s\S]*?background-image:none/);
  assert.doesNotMatch(style, /radial-gradient\([^)]*var\(--mx\)|filter:url\(#[^)]*refraction/i);
});

test("v7.3 display name changes without changing install identity", () => {
  const config = JSON.parse(readFileSync("capacitor.config.json", "utf8"));
  const strings = readFileSync("android/app/src/main/res/values/strings.xml", "utf8");
  const gradle = readFileSync("android/app/build.gradle", "utf8");
  const workflow = readFileSync(".github/workflows/android-build.yml", "utf8");
  const html = readFileSync("web/index.template.html", "utf8");
  assert.equal(config.appName, "Finance Tracker");
  assert.equal(config.appId, "com.samiulla.glassfinance");
  assert.match(strings, /<string name="app_name">Finance Tracker<\/string>/);
  assert.match(strings, /<string name="title_activity_main">Finance Tracker<\/string>/);
  assert.match(html, /<title>Finance Tracker<\/title>/);
  assert.match(gradle, /applicationId "com\.samiulla\.glassfinance"/);
  assert.match(workflow, /\[ "\$VC" -gt 30053 \]/); // v7.0.53 guard: must stay above the previous build (30053)
  assert.match(workflow, /application-label:'Finance Tracker'/);
  assert.match(workflow, /package: name='com\.samiulla\.glassfinance'/);
  assert.match(workflow, /--title "Finance Tracker \$PKG_VERSION \(debug build #/); // release title follows the package.json version
});
