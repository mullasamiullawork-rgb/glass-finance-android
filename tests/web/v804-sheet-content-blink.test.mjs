// v8.0.4: on-device (8.0.3) the tapped pill/tile itself blanked: its
// icon and label vanished for a few frames while the new selected
// background/border showed, in both the New bill sheet and the Add
// transaction category grid. Handlers only toggle aria-pressed in
// place, so the tapped element's repaint was the cause: background
// presented first, content late. A held-press probe of 8.0.3 found
// four paint changes still active on that one element at tap time
// (font-weight swap, gradient swap, outer blur shadow, and the
// ::before press-light fading over 250ms across the click). The
// v8.0.4 sheets-only layer removes all four for selector controls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const persist = readFileSync("web/src/persist.js", "utf8");
const v804 = css.slice(css.indexOf("v8.0.4:"), css.indexOf("===== v8.1") > 0 ? css.indexOf("===== v8.1") : undefined);

test("v8.x version follows package.json (code above 8.0.4 = 80004 by derivation)", () => {
  const [major, minor, patch] = pkg.version.split(".").map(Number);
  assert.equal(major, 8);
  assert.ok(major * 10000 + minor * 100 + patch >= 80004);
  assert.match(persist, /8\.0\.4: tapping a category no longer blanks the pill/);
});

test("v8.0.4 selector controls in sheets: one font weight in both states, no transition", () => {
  assert.match(v804, /\.sheet \.chip,\.sheet \.catgrid button,\.sheet \.seg button\{font-weight:700!important;transition:none!important/);
  assert.match(v804, /\.sheet \.chip:not\(\[aria-pressed=true\]\),\.sheet \.catgrid button:not\(\[aria-pressed=true\]\)\{background-image:none!important;font-weight:700!important/);
  assert.match(v804, /\.sheet \.chip\[aria-pressed=true\],\.sheet \.catgrid button\[aria-pressed=true\]\{background-color:#ffffff;background-image:none!important;font-weight:700!important/);
  assert.match(v804, /\.sheet \.seg button\[aria-pressed=true\]\{background-color:#ffffff!important;background-image:none!important;font-weight:700!important/);
});

test("v8.0.4 flat cheap paint in sheets: no gradient image, no outer blur shadow, no pseudo layers, no active scale", () => {
  assert.doesNotMatch(v804, /8px 18px/, "outer blur shadow dropped in v8.0.4 layer");
  assert.match(v804, /\.sheet \.chip:before,\.sheet \.chip:after,\.sheet \.catgrid button:before,\.sheet \.catgrid button:after,\.sheet \.seg button:before,\.sheet \.seg button:after\{display:none!important\}/);
  assert.match(v804, /\.sheet \.chip:active,\.sheet \.catgrid button:active,\.sheet \.seg button:active\{transform:none!important\}/);
  assert.match(v804, /box-shadow:0 0 0 1px rgba\(20,22,26,\.40\),inset 0 1px 0 #ffffff/);
  assert.match(v804, /:root\[data-theme=dark\] \.sheet \.chip\[aria-pressed=true\]/);
  assert.match(v804, /background-image:none!important/);
});

test("v8.0.4 scope: sheets-only selector controls, neutral colours only", () => {
  assert.doesNotMatch(v804, /purple|violet|indigo|magenta|fuchsia|lavender/i);
  // The layer must not restyle the liked bottom bar / seg-tabs outside sheets.
  assert.doesNotMatch(v804, /\.tabbar|seg-tabs/);
  // v8.0.3 foundations it builds on stay in place.
  assert.match(css, /v8\.0\.3: no blink when a tab\/chip selection changes/);
});
