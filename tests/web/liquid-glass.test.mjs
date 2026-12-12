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
