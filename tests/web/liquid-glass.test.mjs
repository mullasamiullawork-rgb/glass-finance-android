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
  assert.match(store, /GF\.VERSION = "5\.0"/);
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
