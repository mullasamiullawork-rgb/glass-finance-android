// v8.0.3: on-device blink when selecting tabs/chips in sheets, plus a
// smoother date reel. On the Poco the lower half of the New bill sheet
// went blank for a few frames after each category tap (video frames show
// the tiles vanishing, then returning). Root causes were repaint cost at
// tap time, not the handlers: animated paint transitions on the changing
// controls, the JS press spring scaling controls with filtered sheen
// layers, and the sheet pane recompositing its live backdrop blur every
// repaint frame. The v8.0.3 CSS layer removes all three inside sheets
// (and the paint transitions / sheen filter for the same controls
// everywhere), app.js skips the press spring for selector controls in
// sheets, and the date reel now paints only visible rows, wraps without
// a jump, and never snaps columns that are still moving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const css = readFileSync("web/src/styles.css", "utf8");
const app = readFileSync("web/src/app.js", "utf8");
const glass = readFileSync("web/src/glass.js", "utf8");
const v803 = css.slice(css.indexOf("v8.0.3:"));

test("v8.0.3 sheet pane: still frosted tint, no live backdrop blur to recomposite", () => {
  assert.match(v803, /\.sheet\{-webkit-backdrop-filter:none;backdrop-filter:none;background-color:rgba\(248,249,250,\.92\)\}/);
  assert.match(v803, /:root\[data-theme=dark\] \.sheet\{-webkit-backdrop-filter:none;backdrop-filter:none;background-color:rgba\(39,41,45,\.94\)\}/);
});

test("v8.0.3 selector controls swap instantly: no paint transitions, no sheen SVG filter", () => {
  // Outside sheets only a short transform/opacity ease remains.
  assert.match(v803, /\.chip,\.catgrid button,\.seg button\{transition:transform \.15s var\(--ease\),opacity \.15s var\(--ease\)\}/);
  assert.match(v803, /\.chip\[aria-pressed=true\],\.catgrid button\[aria-pressed=true\],\.seg button\[aria-pressed=true\]\{transition:transform \.15s var\(--ease\),opacity \.15s var\(--ease\)\}/);
  // Inside sheets nothing animates: one repaint, straight to the new state.
  assert.match(v803, /\.sheet \.chip,\.sheet \.catgrid button,\.sheet \.seg button\{transition:none!important\}/);
  for (const sel of [".chip:before", ".chip:after", ".catgrid button:before", ".catgrid button:after", ".seg button:before", ".seg button:after"])
    assert.ok(v803.includes(sel), sel + " sheen filter dropped in v8.0.3 layer");
  assert.match(v803, /filter:none!important/);
});

test("v8.0.3 keeps the v8.0.2 selected look (neutral lens, rim, heavier label)", () => {
  const v802 = css.slice(css.indexOf("v8.0.2:"), css.indexOf("v8.0.3:"));
  assert.match(v802, /\.sheet \.chip\[aria-pressed=true\]/);
  assert.match(v802, /font-weight:800/);
  assert.match(v802, /rgba\(20,22,26,\.48\)!important/);
  assert.doesNotMatch(v802, /purple|violet|indigo/i);
});

test("v8.0.3 app.js: press spring skipped for selector controls inside sheets only", () => {
  assert.match(app, /el\.closest\("\.sheet"\) && !el\.closest\("\.btn,\.fab"\) && el\.closest\("\.chip,\.catgrid button,\.seg button"\)/);
  // The spring itself (buttons appwide, the liked 7.0.56 feel) stays.
  assert.match(app, /BUTTON_SPRING = \{ omega: 16, zeta: 0\.6 \}/);
});

test("v8.0.3 date reel: visible-row painting, seamless wrap copies, no teleport on settle", () => {
  assert.match(glass, /const copies = isWrapped\(col\) \? \[-1, 0, 1\] : \[0\];/);
  assert.match(glass, /el\.dataset\.vi = String\(i \+ copy \* n\);/);
  assert.match(glass, /Math\.abs\(o\) > DR\.RADIUS_ROWS \+ 1/);
  assert.match(glass, /if \(col !== dayCol && col\.mode !== "idle"\) return;/);
  assert.match(v803, /\.dr-item\{opacity:0\}/);
  assert.match(v803, /\.dr-item\.dr-centre\{font-weight:700\}/);
});

function boot(storage = {}) {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const pointer = (w, el, type, y) => {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientY: y });
  el.dispatchEvent(e);
  return e;
};

test("date reel: wrapped month column has seamless copies, centre row painted, Dec wraps to Jan on confirm", async () => {
  const w = boot(); await tick();
  const inp = w.document.createElement("input");
  inp.type = "date"; inp.value = "2026-12-15"; inp.id = "t-wrap";
  w.document.body.appendChild(inp);
  await tick();
  inp.click(); await tick(120);
  const wheels = w.document.querySelectorAll(".dr-wheel");
  assert.equal(wheels.length, 3, "day/month/year wheels");
  const monthTrack = wheels[1].querySelector(".dr-track");
  assert.equal(monthTrack.children.length, 36, "month rows in three seamless copies");
  const centre = [...monthTrack.children].find((el) => el.dataset.vi === "11");
  assert.ok(centre, "December copy for the centre exists");
  assert.equal(centre.style.opacity, "1", "centre row fully painted");
  assert.equal(centre.classList.contains("dr-centre"), true, "centre row marked");
  const far = [...monthTrack.children].find((el) => el.dataset.vi === "-6");
  assert.equal(far.style.opacity, "0", "rows outside the visible window stay unpainted");
  // Drag up one row past December: wraps to January with no missing rows.
  pointer(w, wheels[1], "pointerdown", 200);
  pointer(w, wheels[1], "pointermove", 158);
  pointer(w, wheels[1], "pointerup", 158);
  await tick(1200);
  assert.match(w.document.querySelector("#dr-summary").textContent, /15 Jan.*2026/, "wrapped Dec to Jan");
  w.document.querySelector("#dr-confirm").click();
  await tick(120);
  assert.equal(inp.value, "2026-01-15", "confirm writes the wrapped month");
});
