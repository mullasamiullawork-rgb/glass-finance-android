// v7.0.54: complete liquid-glass v4 design system — one neutral material
// system across cards, buttons, fields, segmented controls, sheets, menus,
// toasts, banners and chart surfaces, with the moving lens kept in the main
// bottom navigation only and honest CSS/WebView fallbacks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const v4 = css.slice(css.indexOf("v7.0.54: complete liquid glass v4"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

test("v4 single-source version follows package.json (7.0.62) and the workflow guard stays above 7.0.53", () => {
  assert.match(pkg.version, /^8\.\d+\.\d+$/, "v8.0: package.json is the single version source (8.x)");
  const wf = readFileSync(".github/workflows/android-build.yml", "utf8");
  assert.match(wf, /8\.0\.0 -> 80000/);
  assert.match(wf, /\[ "\$VC" -gt 30062 \]/);
});

test("upstream optical constants are present as CSS tokens", () => {
  assert.match(v4, /--lg-card-bg:rgba\(255,255,255,\.85\)/);
  assert.match(v4, /--lg-card-blur:3px/);
  assert.match(v4, /--lg-card-sat:150%/);
  assert.match(v4, /--lg-field-bg:rgba\(255,255,255,\.74\)/);
  assert.match(v4, /--lg-field-blur:3\.5px/);
  assert.match(v4, /--lg-pane-bg:rgba\(255,255,255,\.62\)/);
  assert.match(v4, /--lg-pane-blur:10\.25px/);
  assert.match(v4, /--lg-radius-card:28px/);
  assert.match(v4, /rgba\(40,40,40,\.62\)/); // dark card tint .62 of #282828
});

test("every glass surface class shares the v4 material", () => {
  for (const sel of [".card.glass", ".acard.glass", ".list.glass", ".hero.glass", ".empty.glass", ".tile.glass", ".qa.glass", ".chartbox.card.glass", ".glass-menu", ".sheet", ".toast"]) {
    assert.ok(v4.includes(sel), sel + " styled in v4 section");
  }
  assert.match(v4, /\.sheet\{[\s\S]*?border-radius:var\(--lg-radius-card\) var\(--lg-radius-card\) 0 0/);
  assert.match(v4, /\.toast\{[\s\S]*?border-radius:22px/);
});

test("fields, select chevron, checkbox and range fallbacks are styled", () => {
  assert.match(v4, /\.input,textarea\.input,select\.input\{/);
  assert.match(v4, /select\.input\{[\s\S]*?appearance:none/);
  assert.match(v4, /select\.input\{[\s\S]*?data:image\/svg/);
  assert.match(v4, /input\[type=checkbox\]\{/);
  assert.match(v4, /input\[type=range\]::-webkit-slider-thumb\{/);
  assert.match(v4, /input\[type=range\]::-moz-range-thumb\{/);
});

test("neutral focus rings and no saturated accent colours in the v4 section", () => {
  assert.match(v4, /--lg-focus:#404040/);
  assert.match(v4, /--lg-focus:#e5e5e5/);
  assert.doesNotMatch(v4, /purple|violet|indigo|79,\s*92,\s*240|139,\s*92,\s*246|#3291FF|#4f5cf0|#8b5cf6/i);
});

test("moving lens stays in the main bottom navigation only; in-app segments stay static", () => {
  assert.match(v4, /\.tabbar \.nav-glass-lens\{transition:none!important\}/);
  assert.match(v4, /\.seg button\{transition:background-color/);
  assert.doesNotMatch(v4, /\.seg[^{]*\{[^}]*nav-glass-lens/);
});

test("reduced transparency and reduced motion guards cover the v4 surfaces", () => {
  assert.match(v4, /@media\(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.sheet/);
  assert.match(v4, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*?\.toast/);
});

test("keypad speed rules from earlier releases are untouched", () => {
  assert.match(css, /\.keypad button\{touch-action:manipulation;transition:none!important;box-shadow:none!important\}/);
  assert.match(css, /\.keypad button:before,\.keypad button:after\{display:none!important/);
});

test("finance behaviour is unchanged: v8.1 slide-to-confirm (only save control from v8.2.5 when on; tap Save only when slide is off) shares one guarded save()", () => {
  const sheet = readFileSync("web/src/sheet-add.js", "utf8");
  assert.match(sheet, /GlassSlideToConfirm saves/);
  assert.match(sheet, /when slide is on it is the only save control/);
  assert.match(sheet, /if \(saving\) return false;/);
});

test("THIRD_PARTY notice records the v4 adaptation and its fallbacks honestly", () => {
  const notice = readFileSync("THIRD_PARTY_NOTICE-liquid-glass.md", "utf8");
  assert.match(notice, /v4\.0 complete application-wide adaptation \(7\.0\.54\)/);
  assert.match(notice, /cannot\s+run inside this vanilla Capacitor WebView/);
  assert.match(notice, /GlassSlideToConfirm: used for saving from v8\.1/);
});
