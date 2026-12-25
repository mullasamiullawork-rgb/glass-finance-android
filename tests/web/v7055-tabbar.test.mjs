// v7.0.55: bottom tab bar upgraded to the upstream GlassTabBar motion
// (bilalgursen/liquid-glass glass-tab-bar + glass-tab-bar-motion), adapted for
// the Capacitor WebView: press lifts the selection into a travelling glass
// lens, drag follows longer/thinner with speed, the bar swells under the
// finger and stretches past its ends before springing back. Five existing
// tabs, existing hash routing, Add entry untouched, reduced-motion pill-only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const app = readFileSync("web/src/app.js", "utf8");
const css = readFileSync("web/src/styles.css", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const v55css = css.slice(css.indexOf("v7.0.55: bottom tab bar"));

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
function stubRects(w) {
  const nav = w.document.querySelector("#tabbar");
  nav.getBoundingClientRect = () => ({ left: 10, top: 600, width: 340, height: 64, right: 350, bottom: 664 });
  const links = [...nav.querySelectorAll("a[data-tab]")];
  links.forEach((link, i) => { link.getBoundingClientRect = () => ({ left: 10 + i * 68, top: 606, width: 68, height: 52, right: 78 + i * 68, bottom: 658 }); });
  return { nav, links };
}
function pointer(w, type, x, y = 632, id = 7) {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(e, "pointerId", { value: id });
  return e;
}

test("v7.0.55 single-source version follows package.json (7.0.62, code 30062 by derivation)", () => {
  assert.match(pkg.version, /^8\.\d+\.\d+$/, "v8.0: package.json is the single version source (8.x)");
  const wf = readFileSync(".github/workflows/android-build.yml", "utf8");
  assert.match(wf, /8\.0\.0 -> 80000, 8\.0\.3 -> 80003, 8\.1\.0 -> 80100\), name 8\.0\.0-debug/);
});

test("upstream TAB_BAR periods and constants are ported as they stand", () => {
  assert.match(app, /settle: \{ response: 0\.4, damping: 0\.85 \}/);
  assert.match(app, /follow: \{ response: 0\.2, damping: 0\.85 \}/);
  assert.match(app, /size: \{ response: 0\.25, damping: 1 \}/);
  assert.match(app, /rise: \{ response: 0\.25, damping: 1 \}/);
  assert.match(app, /fade: \{ response: 0\.4, damping: 1 \}/);
  assert.match(app, /lift: 16, magnify: 0\.16/);
  assert.match(app, /hang: 0\.22, near: 8, pull: 32/);
  assert.match(app, /const PILL_OVER = 4, COVERS = 0\.25/);
});

test("weigh, flex and spring laws keep their upstream numbers", () => {
  assert.match(app, /threshold: small \? 2000 : 6000 \+ 18000 \* t/);
  assert.match(app, /scale: long > 0 \? 1 \+ \(16 - 12 \* t\) \/ long : 1/);
  assert.match(app, /const room = 10 \+ 90 \* t/);
  assert.match(app, /since >= 0\.4 \/ 120/);
  assert.match(app, /atP \+ 0\.3 \* \(drawn - atP\)/);
  assert.match(app, /\(2 \* Math\.PI\) \/ period\.response/);
});

test("press, drag, release and click suppression follow the upstream behaviour", () => {
  assert.match(app, /bar\.style\.translate = /);
  assert.match(app, /bar\.style\.scale = /);
  assert.match(app, /pill\.style\.opacity = \(1 - f\.up\)\.toFixed\(3\)/);
  assert.match(app, /Math\.min\(1, f\.up \/ COVERS\)/);
  assert.match(app, /const chose = e\.type === "pointerup"/);
  assert.match(app, /performance\.now\(\) - letGoAt > 500/);
  assert.match(app, /tab\.click\(\)/);
  assert.match(app, /1 \+ TAB_BAR\.magnify \* f\.up \* f\.size \* influence/);
  assert.match(css, /\.tabbar\{touch-action:pan-y/); // vertical scroll still cancels a press
});

test("v7.0.55 CSS: margin centering, JS-driven lens, neutral pill, frosted top line", () => {
  assert.match(css, /\.tabbar\{position:fixed;left:0;right:0;margin-left:auto;margin-right:auto;/);
  assert.match(v55css, /\.tabbar \.nav-rest-pill\{[^}]*border-radius:999px/);
  assert.match(v55css, /\.tabbar \.nav-rest-pill\{[^}]*opacity:0/);
  assert.match(v55css, /\.tabbar \.nav-glass-lens\{transition:none\}/);
  assert.match(v55css, /\.tabbar \.nav-glass-lens:before\{[^}]*rgba\(255,255,255,\.85\)/);
  assert.match(v55css, /prefers-reduced-transparency:reduce\)\{[\s\S]*?\.tabbar \.nav-rest-pill\{background:#e7e9e7/);
  assert.doesNotMatch(v55css, /purple|violet|indigo|#3291FF|#0055b3|79,192,255/i);
});

test("bottom bar owns exactly one pill and one lens, in order, over the five tabs", async () => {
  const w = boot(); await tick(170);
  const { nav, links } = stubRects(w);
  assert.equal(links.length, 5);
  assert.deepEqual(links.map((a) => a.dataset.tab), ["home", "tx", "budget", "analytics", "more"]);
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  const lens = nav.querySelector(":scope > .nav-glass-lens");
  assert.ok(pill && lens);
  assert.equal(nav.querySelectorAll(".nav-rest-pill").length, 1);
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1);
  assert.equal(nav.children[0], pill, "resting pill is the first bar child");
  assert.equal(nav.children[1], lens, "lifted lens sits above the pill");
  assert.equal(nav.getAttribute("role"), "tablist");
  w.GF.render();
  assert.equal(pill.style.left, "-4px");
  assert.equal(pill.style.width, "76px");
  assert.equal(pill.style.top, "4px");
  assert.equal(lens.style.opacity, "0");
});

test("keyboard arrows move the selection and settle the pill on the new tab", async () => {
  const w = boot(); await tick(170);
  const { nav, links } = stubRects(w);
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  w.GF.render();
  links[0].focus();
  links[0].dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  assert.ok(await until(() => pill.style.left === "64px"), "pill settles under Transactions after ArrowRight");
  assert.equal(links[1].getAttribute("aria-current"), "page");
  assert.equal(links[1].getAttribute("aria-selected"), "true");
  assert.equal(links[1].tabIndex, 0, "one tab stop follows the selected tab");
});

test("reduced motion: pill simply moves, lens never lifts, bar never transforms", async () => {
  const w = boot({ reducedMotion: true }); await tick(170);
  const { nav, links } = stubRects(w);
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  const lens = nav.querySelector(":scope > .nav-glass-lens");
  w.GF.render();
  assert.equal(pill.style.left, "-4px");
  links[2].click(); await tick(120);
  assert.equal(links[2].getAttribute("aria-current"), "page");
  assert.equal(pill.style.left, "132px", "pill lands instantly on Budget");
  assert.equal(pill.style.opacity, "1");
  assert.equal(lens.style.opacity, "0");
  assert.equal(nav.style.translate || "", "");
  assert.equal(nav.style.scale || "", "");
});

test("press lifts the lens and swells the bar; drag to Analytics settles there", async () => {
  const w = boot(); await tick(170);
  const { nav, links } = stubRects(w);
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  const lens = nav.querySelector(":scope > .nav-glass-lens");
  w.GF.render();
  assert.equal(pill.style.left, "-4px");
  // Press on Home: local x = 34 -> clientX = bar left (10) + 34.
  links[0].dispatchEvent(pointer(w, "pointerdown", 44));
  assert.ok(await until(() => Number(lens.style.opacity || 0) > 0), "lens lifts under a press");
  assert.ok(String(nav.style.scale || "").length > 0, "bar swells while held");
  // Drag to Analytics: local centre 238 -> clientX 248.
  w.dispatchEvent(pointer(w, "pointermove", 248));
  await tick(120);
  w.dispatchEvent(pointer(w, "pointerup", 248));
  assert.ok(await until(() => pill.style.left === "200px"), "selection settles on Analytics after drag");
  assert.equal(links[3].getAttribute("aria-current"), "page");
  assert.equal(lens.style.opacity, "0", "lens hands back to the pill after settling");
  assert.equal(nav.querySelectorAll(".nav-glass-lens").length, 1);
  assert.equal(nav.querySelectorAll(".nav-rest-pill").length, 1);
});

test("cancelled drag returns to the previous tab without navigating", async () => {
  const w = boot(); await tick(170);
  const { nav, links } = stubRects(w);
  const pill = nav.querySelector(":scope > .nav-rest-pill");
  w.GF.render();
  links[0].dispatchEvent(pointer(w, "pointerdown", 44));
  await tick(80);
  w.dispatchEvent(pointer(w, "pointermove", 180));
  await tick(80);
  w.dispatchEvent(pointer(w, "pointercancel", 180));
  assert.ok(await until(() => pill.style.left === "-4px" && !String(nav.style.scale || "").includes("px")), "pill returns Home after cancel");
  assert.equal(links[0].getAttribute("aria-current"), "page");
  assert.notEqual(links[2].getAttribute("aria-current"), "page");
});

test("existing Add entry point is untouched by the tab bar upgrade", () => {
  const src = readFileSync("web/src/screens-home.js", "utf8") + readFileSync("web/src/sheet-add.js", "utf8");
  assert.match(src, /openAdd/);
  assert.doesNotMatch(app, /nav-glass-lens[^;]*openAdd|openAdd[^;]*nav-glass-lens/);
});
