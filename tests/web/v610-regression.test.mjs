// v6.10 controls remain stable after v6.11 removes tab travel.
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
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

test("Settings switches persist without screen rebuild, blanking, scroll or focus replacement", async () => {
  const w = boot(); await tick(160);
  const { GF } = w;
  w.location.hash = "#/settings"; GF.render(); await tick(30);
  const ids = ["st-hap", "st-hide", "st-billrem", "st-budal"];
  const switches = ids.map((id) => w.document.getElementById(id));
  assert.ok(switches.every(Boolean), "all four visible Settings switches exist");
  const beforeScroll = w.document.documentElement.scrollTop;
  let renderCalls = 0;
  const render = GF.render;
  GF.render = (...args) => { renderCalls++; return render(...args); };
  const expected = [["haptics", false], ["hideBalances", true], ["billReminders", true], ["budgetAlerts", false]];
  for (let i = 0; i < switches.length; i++) {
    const el = switches[i]; el.focus(); el.click(); await tick(20);
    assert.equal(w.document.getElementById(ids[i]), el, ids[i] + " DOM node stays mounted");
    assert.equal(el.getAttribute("aria-checked"), String(expected[i][1]), ids[i] + " accessibility state updates");
    assert.equal(GF.store.data.settings[expected[i][0]], expected[i][1], ids[i] + " saves the exact value");
    const stored = JSON.parse(w.localStorage.getItem("glassfinance.v1"));
    assert.equal(stored.settings[expected[i][0]], expected[i][1], ids[i] + " persists to local storage");
  }
  assert.equal(renderCalls, 0, "Settings switches do not call the global screen renderer");
  assert.equal(w.document.documentElement.scrollTop, beforeScroll, "scroll position is unchanged");
  assert.equal(w.document.activeElement, switches[3], "last toggled control remains focused");
  assert.equal(GF.hidden, true, "Hide balances updates the app's visibility state");
});

test("Bills and Analytics segments stay static and preserve filters/date controls, apart from main-nav lens", async () => {
  const w = boot(); await tick(160);
  const { GF } = w;
  const today = GF.D.today(), cat = GF.DEFAULT_CATEGORIES.find((c) => c.id === "cat_bills");
  GF.store.data.bills = [{ id: "test_bill", name: "Test Bill", amount: 1000, dueDate: today, paid: false, repeat: "none", categoryId: cat.id }];
  w.location.hash = "#/bills"; GF.render(); await tick(20);
  let track = w.document.querySelector('.seg-tabs[aria-label="Bill status"]');
  track.querySelector('button[data-v="due"]').click();
  assert.equal(track.querySelector('button[data-v="due"]').getAttribute("aria-pressed"), "true");
  assert.equal(track.querySelectorAll('button[aria-pressed="true"]').length, 1);
  assert.equal(track.querySelectorAll(".seg-lens-pill,.nav-glass-lens,[data-glass-traveling]").length, 0);

  w.location.hash = "#/analytics"; GF.render(); await tick(20);
  track = w.document.querySelector('.seg-tabs[aria-label="Range"]');
  track.querySelector('button[data-k="custom"]').click(); await tick(20);
  assert.equal(track.querySelector('button[data-k="custom"]').getAttribute("aria-pressed"), "true");
  assert.ok(w.document.querySelector("#an-from") && w.document.querySelector("#an-to"));
  assert.equal(track.querySelectorAll(".seg-lens-pill,.nav-glass-lens,[data-glass-traveling]").length, 0);
});

test("adapted button spring remains; main-nav lens stays separate from in-app segments", async () => {
  const w = boot(); await tick(160);
  const template = readFileSync("web/index.template.html", "utf8");
  const css = readFileSync("web/src/styles.css", "utf8");
  const app = readFileSync("web/src/app.js", "utf8");
  assert.doesNotMatch(template, /id="gf-glass-refraction"/);
  assert.match(template, /id="gf-glass-button-refraction"[\s\S]*?feDisplacementMap/);
  assert.match(app, /BUTTON_SPRING = \{ omega: 16, zeta: 0\.6 \}/);
  assert.match(css, /\.glass-spring-motion\{will-change:transform;transition:none!important\}/);
  assert.match(css, /\.btn\.primary\{color:#14161a/);
  assert.match(css, /:root\[data-theme=dark\] \.btn\.primary\{color:#fff/);
  assert.doesNotMatch(css.slice(css.indexOf("v6.10: neutral")), /79,\s*92,\s*240|139,\s*92,\s*246|purple|violet|indigo/i);

  const button = w.document.createElement("button");
  button.className = "btn primary"; button.type = "button"; button.textContent = "Synthetic action";
  let clicks = 0; button.addEventListener("click", () => clicks++); w.document.body.appendChild(button);
  button.dispatchEvent(new w.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 40, clientY: 20 }));
  await tick(80);
  assert.notEqual(button.style.transform, "", "press uses the spring transform");
  button.dispatchEvent(new w.MouseEvent("pointerup", { bubbles: true, button: 0, clientX: 40, clientY: 20 }));
  button.click(); await tick(900);
  assert.equal(button.style.transform, "", "released button returns exactly to rest");
  assert.equal(clicks, 1, "spring animation does not duplicate activation");
});
