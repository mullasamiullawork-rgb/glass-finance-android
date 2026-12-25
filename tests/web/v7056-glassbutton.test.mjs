// v7.0.56: app-wide buttons upgraded to the upstream GlassButton material and
// GlassLayer/engine press+pull laws (bilalgursen/liquid-glass, MIT), adapted
// for the Capacitor WebView: clear glass fallback material, neutral frosted
// primary, tinted expense danger, press scale 1.08 / hover 1.04, rubber-band
// pull with stretch for .btn/.fab only, leading icons added at enhance time
// without touching any handler. Reduced motion/transparency fall back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const app = readFileSync("web/src/app.js", "utf8");
const css = readFileSync("web/src/styles.css", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const v56css = css.slice(css.indexOf("v7.0.56: GlassButton"));

function boot({ reducedMotion = false } = {}) {
  const html = readFileSync("web/index.template.html", "utf8");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = (q) => ({
    matches: reducedMotion && String(q).includes("prefers-reduced-motion"),
    addEventListener() {}, addListener() {},
  });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, tries = 160) {
  for (let i = 0; i < tries; i++) { if (fn()) return true; await tick(50); }
  return fn();
}
function pointer(w, type, x, y, id = 7) {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(e, "pointerId", { value: id });
  return e;
}
function stubRect(el, left, top, width, height) {
  el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height });
}

test("v7.0.56 single-source version is 7.0.62 (code 30062 by derivation)", () => {
  assert.match(pkg.version, /^8\.\d+\.\d+$/, "v8.0: package.json is the single version source (8.x)");
  const wf = readFileSync(".github/workflows/android-build.yml", "utf8");
  assert.match(wf, /8\.0\.0 -> 80000, 8\.0\.3 -> 80003, 8\.1\.0 -> 80100\), name 8\.0\.0-debug/);
});

test("upstream GlassButton springs, scales and PULL numbers are ported as they stand", () => {
  assert.match(app, /const BUTTON_SPRING = \{ omega: 16, zeta: 0\.6 \}/);
  assert.match(app, /hoverX: \{ omega: 17, zeta: 0\.42 \}/);
  assert.match(app, /hoverY: \{ omega: 12, zeta: 0\.34 \}/);
  assert.match(app, /BUTTON_PRESS_SCALE = 1\.08/);
  assert.match(app, /BUTTON_HOVER_SCALE = 1\.04/);
  assert.match(app, /smallUntil: 72/);
  assert.match(app, /smallReach: 4, smallReachPerPx: 0\.15/);
  assert.match(app, /reach: 3, reachPerPx: 0\.04, reachMax: 10, resistance: 0\.55/);
  assert.match(app, /follow: 0\.18, followPerPx: 5e-4, release: 0\.5, releaseBounce: 0\.42/);
  assert.match(app, /stretch: 0\.5, stretchPerSpeed: 7e-5, stretchPerDrift: 5e-5/);
  assert.match(app, /smallStretchMax: 0\.2, stretchMax: 0\.12, driftIn: 12, driftOut: 10/);
});

test("rubber band, follow/release springs and stretch law keep their upstream form", () => {
  assert.match(app, /Math\.sign\(offset\) \* limit \* \(1 - 1 \/ \(\(Math\.abs\(offset\) \* resistance\) \/ limit \+ 1\)\)/);
  assert.match(app, /\(2 \* Math\.PI\) \/ \(PULL\.follow \+ PULL\.followPerPx \* m\.size\), zeta: 1/);
  assert.match(app, /\(2 \* Math\.PI\) \/ PULL\.release, zeta: 1 - PULL\.releaseBounce/);
  assert.match(app, /PULL\.stretch \* Math\.abs\(pull\.x\)/);
  assert.match(app, /\(1 \+ kx\) \/ Math\.sqrt\(1 \+ ky\)/);
  assert.match(app, /zeta > 0\.9995/);
  assert.match(app, /pullable \? BUTTON_PRESS_SCALE : BUTTON_HOVER_SCALE/);
  assert.match(app, /closest\("\.btn,\.fab"\)/);
});

test("v7.0.56 CSS: clear/tinted material, tinted danger, xl size, neutral focus, no demo grid", () => {
  assert.match(v56css, /\.btn\.xl\{min-height:64px;padding:0 32px;font-size:18px\}/);
  assert.match(v56css, /\.btn\.xl svg\{width:20px;height:20px\}/);
  assert.match(v56css, /\.btn\.sm svg\{width:14px;height:14px\}/);
  assert.match(v56css, /\.btn\.danger\{background-color:var\(--expense-bg\);color:var\(--expense\)/);
  assert.match(v56css, /\.btn\.primary\{color:#14161a;background-color:rgba\(255,255,255,\.86\)/);
  assert.match(v56css, /\.btn:focus-visible\{outline:2px solid #404040/);
  assert.match(v56css, /prefers-reduced-transparency:reduce/);
  assert.match(v56css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(v56css, /purple|violet|indigo|#3291FF|repeat\(13/i);
});

test("leading icons are added by action, once only, and cancel-like buttons stay bare", async () => {
  const w = boot(); await tick(120);
  const d = w.document;
  const mk = (html) => { const holder = d.createElement("div"); holder.innerHTML = html; d.body.appendChild(holder); return holder.firstElementChild; };
  const save = mk('<button class="btn primary block" id="qa-save">Save</button>');
  const del = mk('<button class="btn danger block">Delete</button>');
  const csv = mk('<button class="btn primary" id="ex-csv">Download CSV</button>');
  const cancel = mk('<button class="btn">Cancel</button>');
  const already = mk(`<button class="btn">${w.GF.icon("plus")} Add money</button>`);
  for (const b of [save, del, csv, cancel, already]) w.GF.enhanceButtons(b);
  assert.equal(save.querySelectorAll("svg").length, 0, "v7.0.62: Save is plain text, no tick icon");
  assert.equal(save.dataset.glassBtnIcon, undefined);
  assert.equal(del.dataset.glassBtnIcon, "trash");
  assert.equal(csv.dataset.glassBtnIcon, "download");
  assert.equal(cancel.querySelectorAll("svg").length, 0);
  assert.equal(already.querySelectorAll("svg").length, 1);
  w.GF.enhanceButtons(save); w.GF.enhanceButtons(save);
  assert.equal(save.querySelectorAll("svg").length, 0, "enhance is idempotent and Save stays plain");
});

test("glassAction pending/success label swaps stay plain text on Save (no tick)", async () => {
  const w = boot(); await tick(120);
  const d = w.document;
  const holder = d.createElement("div");
  holder.innerHTML = '<button class="btn primary block" id="qa-save">Save</button>';
  d.body.appendChild(holder);
  const btn = holder.firstElementChild;
  w.GF.enhanceButtons(btn);
  const api = w.GF.glassAction(btn);
  assert.ok(api);
  api.setLabel("Saving");
  assert.ok(!btn.querySelector(".ga-label svg"), "no tick icon in the pending label");
  assert.match(btn.textContent, /Saving/);
  api.setLabel("Saved");
  assert.ok(!btn.querySelector(".ga-label svg"), "no tick icon in the success label");
});

test("press then drag past the edge pulls a .btn, release springs it back to rest", async () => {
  const w = boot(); await tick(120);
  const d = w.document;
  const holder = d.createElement("div");
  holder.innerHTML = '<button class="btn primary" style="position:absolute;left:10px;top:100px">Save</button>';
  d.body.appendChild(holder);
  const btn = holder.firstElementChild;
  stubRect(btn, 10, 100, 200, 48);
  btn.dispatchEvent(pointer(w, "pointerdown", 110, 124));
  await tick(80);
  btn.dispatchEvent(pointer(w, "pointermove", 300, 124));
  const pulled = await until(() => /translate3d\(([0-9.]+)px/.test(btn.style.transform || "") && parseFloat(RegExp.$1) > 0.5);
  assert.ok(pulled, "button follows the pointer past its edge: " + btn.style.transform);
  btn.dispatchEvent(pointer(w, "pointerup", 300, 124));
  const rested = await until(() => !btn.style.transform);
  assert.ok(rested, "button returns to exact rest and clears its transform");
});

test("chips grow on press but never pull (scroll is never hijacked)", async () => {
  const w = boot(); await tick(120);
  const d = w.document;
  const holder = d.createElement("div");
  holder.innerHTML = '<button class="chip" style="position:absolute;left:10px;top:100px">All</button>';
  d.body.appendChild(holder);
  const btn = holder.firstElementChild;
  stubRect(btn, 10, 100, 120, 44);
  btn.dispatchEvent(pointer(w, "pointerdown", 60, 122));
  btn.dispatchEvent(pointer(w, "pointermove", 320, 122));
  await tick(220);
  assert.match(btn.style.transform || "", /translate3d\(0\.00px,0\.00px,0\)/);
  btn.dispatchEvent(pointer(w, "pointerup", 320, 122));
  await until(() => !btn.style.transform);
});

test("reduced motion: press and drag leave the button untouched", async () => {
  const w = boot({ reducedMotion: true }); await tick(120);
  const d = w.document;
  const holder = d.createElement("div");
  holder.innerHTML = '<button class="btn primary" style="position:absolute;left:10px;top:100px">Save</button>';
  d.body.appendChild(holder);
  const btn = holder.firstElementChild;
  stubRect(btn, 10, 100, 200, 48);
  btn.dispatchEvent(pointer(w, "pointerdown", 110, 124));
  btn.dispatchEvent(pointer(w, "pointermove", 300, 124));
  await tick(180);
  assert.ok(!btn.style.transform, "no transform under reduced motion");
  btn.dispatchEvent(pointer(w, "pointerup", 300, 124));
});
