// v6 Liquid Glass refresh: the CSS material and the pointer specular are present,
// and no incompatible web-only engine (React/WebGL2/shader) was copied into the WebView app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const app = readFileSync("web/src/app.js", "utf8");
const allSrc = ["app.js", "ui.js", "calc.js", "store.js", "screens-home.js", "screens-v5.js"]
  .map((f) => readFileSync(`web/src/${f}`, "utf8")).join("\n");

test("v6 glass material: layered translucent surfaces with rim light and sheen", () => {
  assert.match(css, /v6: Premium Liquid Glass refresh/);
  assert.match(css, /--rim-top/);
  assert.match(css, /--sheen-diag/);
  assert.match(css, /radial-gradient\(420px circle at var\(--mx\) var\(--my\)/);
  assert.match(css, /backdrop-filter:var\(--blur\)/);
});

test("floating tab lens and sheet glass are styled", () => {
  assert.match(css, /\.tab-pill\{[^}]*--lens/);
  assert.match(css, /\.sheet \.grab i/);
  assert.match(css, /\.fab\{/);
});

test("pointer specular is mouse/pen only and respects reduced motion", () => {
  assert.match(app, /pointermove/);
  assert.match(app, /pointerType !== "mouse" && e\.pointerType !== "pen"/);
  assert.match(app, /prefers-reduced-motion: reduce/);
  assert.match(css, /prefers-reduced-transparency:reduce/);
});

test("no React/WebGL2 engine copied into the Capacitor web app", () => {
  assert.doesNotMatch(allSrc, /WebGL2|react/i);
  assert.doesNotMatch(css, /@import/);
});

test("package id and data format are unchanged by the UI refresh", () => {
  const cap = JSON.parse(readFileSync("capacitor.config.json", "utf8"));
  assert.equal(cap.appId, "com.samiulla.glassfinance");
  assert.equal(cap.appName, "Glass Finance");
  const store = readFileSync("web/src/store.js", "utf8");
  assert.match(store, /GF\.VERSION = "6\.9"/);
});

test("v6.1 GlassButton: source sizes/materials adapted for Android tap targets", () => {
  assert.match(css, /v6\.1: GlassButton/);
  assert.match(css, /\.btn\{position:relative[^}]*min-height:48px;padding:0 24px/);
  assert.match(css, /rgba\(255,255,255,\.60\)/); // clear glass, light (source fallback)
  assert.match(css, /:root\[data-theme=dark\] \.btn\{background-color:rgba\(255,255,255,\.10\)/);
  assert.match(css, /\.btn\.sm\{min-height:44px;padding:0 16px;gap:6px;font-size:13px\}/);
  assert.match(css, /#3291FF/); // source focus ring
  assert.match(css, /\.btn:disabled\{opacity:\.4/);
});

test("v6.1 GlassButton: press grows to 1.08 with springy overshoot, hover swells to 1.04", () => {
  assert.match(css, /\(hover:hover\) and \(pointer:fine\)/);
  assert.match(css, /\.btn:hover[^{]*\{transform:scale\(1\.04\)\}/);
  assert.match(css, /\.btn:active[^{]*\{transform:scale\(1\.08\)/);
  assert.match(css, /cubic-bezier\(\.34,1\.56,\.64,1\)/);
  assert.match(css, /\.btn:active:before/); // press glow layer
});

test("v6.1 GlassButton: hold-and-pull is clamped, touch-safe and reduced-motion guarded", () => {
  assert.match(app, /pointerdown/);
  assert.match(app, /glass-pulling/);
  assert.match(app, /Math\.max\(-10, Math\.min\(10, dx \* 0\.35\)\)/);
  assert.match(app, /Math\.min\(Math\.hypot\(dx, dy\), 48\)/);
  assert.match(app, /pointercancel/);
  assert.match(app, /\.btn,\.chip,\.iconbtn,\.fab/); // specular now reaches buttons too
  assert.match(css, /\.glass-pulling\{transition:none!important\}/);
});

test("v6.1 keeps the travelling bottom-nav pill working and unchanged", () => {
  assert.match(css, /\.tabbar a\[aria-current=page\]\{background:transparent/);
  assert.match(css, /\.tab-pill\{/);
});

test("v6.2 GlassActionButton + GlassDateReel: source geometry/timings adapted in glass.js", () => {
  const glass = readFileSync("web/src/glass.js", "utf8");
  assert.match(css, /v6\.2: GlassActionButton \+ GlassDateReel/);
  assert.match(css, /\.ga-drop\{/); // action droplet
  assert.match(css, /\.dr-wheel\{[^}]*height:180px/); // 5 visible drum rows
  assert.match(css, /\.dr-band\{/); // one band across the wheels
  assert.match(glass, /ROW: 36/);
  assert.match(glass, /DRAG_PX: 42/);
  assert.match(glass, /FRICTION: 3/);
  assert.match(glass, /omega: 17\.5, zeta: 1\.04/);
  assert.match(glass, /WHEEL_PX: 60/);
  assert.match(glass, /openDateReel/);
  assert.match(glass, /glassAction/);
  assert.doesNotMatch(glass, /import\s|require\(|WebGL2RenderingContext|createElement\(\"canvas\"/);
});

test("v6.3 GlassTabs: upstream lens springs/swell/press behaviour in app.js", () => {
  assert.match(app, /omega: 18, zeta: 0\.85/); // slide spring (v6.9: faster than upstream so Poco switching settles quickly)
  assert.match(app, /omega: 20, zeta: 0\.7/); // press spring (v6.9)
  assert.match(app, /omega: 40, zeta: 0\.999/); // drag spring
  assert.match(app, /TRAVEL_W = 0\.12, TRAVEL_H = 0\.35/); // travel swell
  assert.match(app, /HOLD_MS = 100, GRACE_MS = 80/); // hold-to-appear / grace
  assert.match(app, /glassTraveling/);
  assert.match(app, /tab-under-lens/);
  assert.match(app, /aria-selected/);
  assert.match(app, /ArrowRight/);
  assert.match(app, /byKey = true/); // keyboard picks snap (upstream byKey rule)
  assert.match(app, /role="tab"/);
  assert.doesNotMatch(app, /WebGL2|react/i);
});

test("v6.3 GlassTabs: JS-driven pill, label colour states, focus ring, phone widths", () => {
  assert.match(css, /v6\.3: Glass Tabs/);
  assert.match(css, /\.tab-pill\{left:0;top:6px;bottom:6px;width:0;transform-origin:left center/);
  assert.match(css, /\.tabbar\[data-glass-traveling\] a\[aria-current=page\]\{color:var\(--text2\);opacity:\.78\}/);
  assert.match(css, /\.tabbar a\.tab-under-lens\{color:var\(--accent\);opacity:1\}/);
  assert.match(css, /\.tabbar a:focus-visible\{outline:2px solid #3291FF/);
  assert.match(css, /@media \(max-width:430px\)\{[\s\S]*?\.tabbar\{padding:5px;gap:0\}/);
  assert.match(css, /\.tabbar a\{min-height:50px;font-size:11px/);
  assert.match(css, /@media \(max-width:360px\)\{\.tabbar a\{font-size:10\.5px/);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{[\s\S]*?\.tab-pill\{background:var\(--glass-2\)/);
  assert.match(css, /\.tabbar\{touch-action:pan-y/);
});

test("v6.3 GlassTabs: five destinations unchanged, tap targets stay >=48px", () => {
  for (const [href, label] of [["#/home", "Home"], ["#/tx", "Transactions"], ["#/budget", "Budget"], ["#/analytics", "Analytics"], ["#/more", "More"]]) {
    assert.ok(app.includes(`"${href}"`) && app.includes(`"${label}"`), label + " destination present");
  }
  assert.match(css, /\.tabbar a\{flex:1[^}]*min-height:52px/); // base rule (source md 40px adapted up)
});

test("v6.3 GlassTabs behaviour: one selected tab, roving tabindex, arrows move selection and focus", async () => {
  const { JSDOM } = await import("jsdom");
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await new Promise((r) => setTimeout(r, 80));
  const bar = w.document.getElementById("tabbar");
  const links = [...bar.querySelectorAll("a[data-tab]")];
  assert.deepEqual(links.map((a) => a.dataset.tab), ["home", "tx", "budget", "analytics", "more"]);
  assert.equal(bar.getAttribute("role"), "tablist");
  const sel = () => links.filter((a) => a.getAttribute("aria-selected") === "true");
  assert.equal(sel().length, 1);
  assert.equal(sel()[0].dataset.tab, "home");
  assert.equal(sel()[0].tabIndex, 0);
  assert.ok(links.filter((a) => a !== sel()[0]).every((a) => a.tabIndex === -1));
  sel()[0].dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(w.document.activeElement.dataset.tab, "tx");
  assert.equal(sel().length, 1);
  assert.equal(sel()[0].dataset.tab, "tx");
  assert.equal(w.location.hash, "#/tx");
});

test("v6.4 Frosted Glass Cards: source tint, blur, radius and shadow constants", () => {
  assert.match(css, /v6\.4: Frosted Glass Cards/);
  assert.match(css, /glass-card\.tsx/);
  assert.match(css, /--glass-card-radius:28px/);
  assert.match(css, /--glass-card-tint:\.85/);
  assert.match(css, /--glass-card-tint-dark:\.62/);
  assert.match(css, /--glass-card-bg:rgba\(255,255,255,\.85\)/);
  assert.match(css, /--glass-card-bg:rgba\(40,40,40,\.62\)/);
  assert.match(css, /--glass-card-shadow:0 16\.5px 36px rgba\(0,0,0,\.08\),0 26\.4px 55\.9px rgba\(0,0,0,\.08\)/);
  assert.match(css, /--glass-card-line:rgba\(255,255,255,\.45\)/);
  assert.match(css, /--glass-card-outline:rgba\(0,0,0,\.17\)/);
  assert.match(css, /saturate\(150%\) blur\(var\(--glass-card-blur\)\)/);
  assert.match(css, /@media \(max-width:480px\)\{:root\{--glass-card-blur:3px\}\}/);
  const notice = readFileSync("THIRD_PARTY_NOTICE-liquid-glass.md", "utf8");
  assert.match(notice, /glass-card\.tsx/);
  assert.match(notice, /v6\.4/);
});

test("v6.4 Frosted Glass Cards: applied to balance, income, expenses, savings, accounts, portfolio, budget, goals, recent transactions and analytics", () => {
  assert.match(css, /\.card\.glass,\.acard\.glass,\.list\.glass,\.daygroup\.glass\{/);
  assert.match(css, /border-radius:var\(--glass-card-radius\)/);
  assert.match(css, /background-color:var\(--glass-card-bg\)/);
  assert.match(css, /\.hero\.glass\{background-color:var\(--glass-card-bg\);border-radius:var\(--r-xl\)/);
  assert.match(css, /\.acard\.glass:active\{transform:none/);
  assert.match(css, /\.kpi\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
  const home = readFileSync("web/src/screens-home.js", "utf8");
  for (const needle of ['class="hero glass"', "card glass", "acard glass", "list glass"]) {
    assert.ok(home.includes(needle), "home markup keeps " + needle);
  }
  const analytics = readFileSync("web/src/screens-analytics.js", "utf8");
  assert.ok(analytics.includes("card glass"), "analytics cards present");
  const goals = readFileSync("web/src/screens-goals.js", "utf8");
  assert.ok(goals.includes("card glass") && goals.includes("hero glass"), "goal cards present");
  const v5 = readFileSync("web/src/screens-v5.js", "utf8");
  assert.ok(v5.includes("Portfolio value") && v5.includes("hero glass"), "portfolio hero present");
});

test("v6.4 Frosted Glass Cards: reduced transparency uses the solid source face, reduced motion stills cards", () => {
  assert.match(css, /--glass-card-solid:#fff/);
  assert.match(css, /--glass-card-solid:#282828/);
  assert.match(css, /@media \(prefers-reduced-transparency:reduce\)\{\s*\.card\.glass,\.acard\.glass,\.list\.glass,\.daygroup\.glass,\.hero\.glass\{-webkit-backdrop-filter:none;backdrop-filter:none;background-color:var\(--glass-card-solid\)\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\s*\.card\.glass,\.acard\.glass,\.list\.glass,\.daygroup\.glass,\.hero\.glass\{transition:none\}/);
});
