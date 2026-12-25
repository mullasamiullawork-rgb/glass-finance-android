// Liquid Glass regression coverage for stable screens and static tab controls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const app = readFileSync("web/src/app.js", "utf8");
const template = readFileSync("web/index.template.html", "utf8");
const allSrc = ["app.js", "ui.js", "calc.js", "store.js", "screens-home.js", "screens-v5.js"]
  .map((f) => readFileSync(`web/src/${f}`, "utf8")).join("\n");

test("v6 glass material: layered translucent surfaces with rim light and sheen", () => {
  assert.match(css, /v6: Premium Liquid Glass refresh/);
  assert.match(css, /--rim-top/);
  assert.match(css, /--sheen-diag/);
  assert.match(css, /radial-gradient\(420px circle at var\(--mx\) var\(--my\)/);
  assert.match(css, /backdrop-filter:var\(--blur\)/);
});

test("v7.3 bottom navigation alone owns the moving neutral lens; segmented tabs stay selected-only", () => {
  const tabCss = css.slice(css.indexOf("/* v6.11: tab selection"), css.indexOf("/* v6.11 add-income/expense"));
  assert.match(css, /\.tabbar \.nav-glass-lens\{[\s\S]*?transition:transform \.48s/);
  assert.match(css, /\.seg button\[aria-pressed=true\]\{[\s\S]*?box-shadow:0 3px 10px/);
  assert.match(css, /\.seg button:before,\.seg button:after\{display:none!important/);
  assert.doesNotMatch(css + app + template, /seg-lens-pill|data-seg-lens|seg-under-lens|tab-under-lens|data-glass-traveling|id="gf-glass-refraction"/);
  assert.match(css, /\.tabbar a\[aria-current=page\]\{color:var\(--text\)!important;opacity:1;background:transparent!important/);
  assert.match(template, /id="gf-glass-button-refraction"/);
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

test("package id and data format stay unchanged for the UI refresh", () => {
  const cap = JSON.parse(readFileSync("capacitor.config.json", "utf8"));
  assert.equal(cap.appId, "com.samiulla.glassfinance");
  assert.equal(cap.appName, "Finance Tracker");
  const store = readFileSync("web/src/store.js", "utf8");
  // v7.0.53: the version is single-sourced from package.json via the build injection — never hardcoded here.
  assert.match(store, /GF\.VERSION = window\.GF_BUILD_VERSION/);
  assert.doesNotMatch(store, /GF\.VERSION = "/);
});

test("GlassButton keeps its Android tap sizes and adapted spring press/release", () => {
  assert.match(css, /v6\.1: GlassButton/);
  assert.match(css, /\.btn\{position:relative[^}]*min-height:48px;padding:0 24px/);
  assert.match(css, /rgba\(255,255,255,\.60\)/);
  assert.match(css, /:root\[data-theme=dark\] \.btn\{background-color:rgba\(255,255,255,\.10\)/);
  assert.match(css, /\.btn\.sm\{min-height:44px;padding:0 16px;gap:6px;font-size:13px\}/);
  assert.match(app, /BUTTON_SPRING = \{ omega: 16, zeta: 0\.6 \}/);
  assert.match(css, /\.glass-spring-motion\{will-change:transform;transition:none!important\}/);
  assert.match(template, /id="gf-glass-button-refraction"[\s\S]*?feDisplacementMap/);
});

test("GlassActionButton and GlassDateReel remain available", () => {
  const glass = readFileSync("web/src/glass.js", "utf8");
  assert.match(css, /v6\.2: GlassActionButton \+ GlassDateReel/);
  assert.doesNotMatch(css, /\.ga-drop\{/, "v7.5: arrow droplet CSS removed");
  assert.doesNotMatch(css, /\.glass-action\{padding-right/, "v7.5: no reserved space for arrow");
  assert.doesNotMatch(css, /\.slide-confirm\{/, "v7.5: slide-to-confirm CSS removed");
  assert.match(css, /\.dr-wheel\{[^}]*height:180px/);
  assert.match(css, /\.dr-band\{/);
  assert.match(glass, /ROW: 36/);
  assert.match(glass, /DRAG_PX: 42/);
  assert.match(glass, /FRICTION: 3/);
  assert.match(glass, /openDateReel/);
  assert.match(glass, /glassAction/);
});

test("five navigation destinations retain tab semantics with motion isolated to one bottom-nav lens", () => {
  for (const [href, label] of [["#/home", "Home"], ["#/tx", "Transactions"], ["#/budget", "Budget"], ["#/analytics", "Analytics"], ["#/more", "More"]]) {
    assert.ok(app.includes(`"${href}"`) && app.includes(`"${label}"`), label + " destination present");
  }
  assert.match(app, /role="tab"/);
  assert.match(app, /aria-selected/);
  assert.match(app, /ArrowRight/);
  assert.match(app, /GF\.hooks\.afterRender\.push\(sync\)/);
  assert.match(css, /\.tabbar a\[aria-current=page\]/);
  assert.match(app, /lens\.className = "nav-glass-lens"/);
  assert.match(app, /placeLens/);
  assert.doesNotMatch(app, /omega: 14|tab-under-lens|tab-pill|glassTraveling/);
});
