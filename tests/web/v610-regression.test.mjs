// v6.10 regression coverage: Settings saves remain in place, Bills/Analytics retain their glass tracks,
// and the adapted button spring returns to rest without changing selection semantics.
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

function setSegmentGeometry(track) {
  [...track.querySelectorAll("button")].forEach((button, i) => {
    Object.defineProperty(button, "offsetLeft", { configurable: true, get: () => i * 80 });
    Object.defineProperty(button, "offsetWidth", { configurable: true, get: () => 80 });
    Object.defineProperty(button, "offsetHeight", { configurable: true, get: () => 44 });
  });
}

async function clickTabAndMeasure(w, track, pill, selector) {
  const before = pill.style.transform;
  const button = track.querySelector(selector);
  assert.ok(button, selector);
  button.click();
  const samples = new Set([before, pill.style.transform]);
  const start = Date.now();
  let frames = 0;
  do {
    await tick(16);
    samples.add(pill.style.transform);
    frames++;
  } while (track.hasAttribute("data-glass-traveling") && frames < 60);
  const elapsedMs = Date.now() - start;
  assert.ok(frames > 0, "tab switch starts lens travel");
  assert.ok(samples.size > 1, "lens transform visibly changes while travelling");
  assert.equal(track.querySelector(".seg-lens-pill"), pill, "same lens node remains mounted");
  assert.equal(track.querySelector(selector).getAttribute("aria-pressed"), "true");
  assert.equal(track.hasAttribute("data-glass-traveling"), false, "lens settles and clears traveling state");
  return { elapsedMs, samples: samples.size };
}

test("v6.10 Settings switches persist without screen rebuild, blanking, scroll or focus replacement", async () => {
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
  const expected = [
    ["haptics", false], ["hideBalances", true], ["billReminders", true], ["budgetAlerts", false],
  ];
  for (let i = 0; i < switches.length; i++) {
    const el = switches[i];
    el.focus();
    el.click();
    await tick(20);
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

test("v6.10 Bills lens stays mounted, visibly travels and settles across all four statuses", async () => {
  const w = boot(); await tick(160);
  const { GF } = w;
  const today = GF.D.today();
  const cat = GF.DEFAULT_CATEGORIES.find((c) => c.id === "cat_bills");
  GF.store.data.bills = [
    { id: "test-upcoming", name: "Test Upcoming", amount: 1000, dueDate: GF.D.addDays(today, 5), paid: false, repeat: "none", categoryId: cat.id },
    { id: "test-due", name: "Test Due", amount: 2000, dueDate: today, paid: false, repeat: "none", categoryId: cat.id },
    { id: "test-overdue", name: "Test Overdue", amount: 3000, dueDate: GF.D.addDays(today, -3), paid: false, repeat: "none", categoryId: cat.id },
    { id: "test-paid", name: "Test Paid", amount: 4000, dueDate: GF.D.addDays(today, -1), paid: true, paidOn: today, repeat: "none", categoryId: cat.id },
  ];
  GF.store.save(true);
  w.location.hash = "#/bills"; GF.render(); await tick(30);
  const track = w.document.querySelector('[data-seg-lens="bills"]');
  const pill = track && track.querySelector(".seg-lens-pill");
  const content = w.document.getElementById("bills-content");
  assert.ok(track && pill && content, "Bills track, lens and content mount");
  setSegmentGeometry(track);
  GF.syncGlassTabs("bills", false);
  assert.match(content.textContent, /Test Upcoming/);
  const timings = [];
  for (const [selector, name] of [
    ['button[data-v="due"]', "Test Due"],
    ['button[data-v="overdue"]', "Test Overdue"],
    ['button[data-v="paid"]', "Test Paid"],
    ['button[data-v="upcoming"]', "Test Upcoming"],
  ]) {
    timings.push(await clickTabAndMeasure(w, track, pill, selector));
    assert.equal(w.document.querySelector('[data-seg-lens="bills"]'), track, "Bills track node stays mounted");
    assert.equal(w.document.getElementById("bills-content"), content, "Bills content container stays mounted");
    assert.match(content.textContent, new RegExp(name));
    assert.equal(parseFloat(pill.style.width), 80, "lens width remains aligned to its selected tab");
  }
  assert.ok(timings.every((x) => x.elapsedMs > 0 && x.elapsedMs < 1200), "each travel settles promptly in the synthetic DOM");
});

test("v6.10 Analytics date/range updates preserve the segmented lens and date controls", async () => {
  const w = boot(); await tick(160);
  const { GF } = w;
  w.location.hash = "#/analytics"; GF.render(); await tick(30);
  const track = w.document.querySelector('[data-seg-lens="analytics"]');
  const pill = track && track.querySelector(".seg-lens-pill");
  const dates = w.document.getElementById("analytics-custom-dates");
  const dashboard = w.document.getElementById("analytics-dashboard");
  assert.ok(track && pill && dates && dashboard);
  setSegmentGeometry(track);
  GF.syncGlassTabs("analytics", false);
  track.querySelector('button[data-k="custom"]').click();
  await tick(30);
  assert.equal(dates.hidden, false);
  const from = w.document.getElementById("an-from"), to = w.document.getElementById("an-to");
  assert.ok(from && to);
  const fromValue = "2026-10-01", toValue = "2026-10-31";
  from.value = fromValue; to.value = toValue;
  from.dispatchEvent(new w.Event("change", { bubbles: true }));
  await tick(25);
  assert.equal(w.document.getElementById("an-from"), from);
  assert.equal(w.document.getElementById("an-to"), to);
  assert.equal(w.document.querySelector('[data-seg-lens="analytics"]'), track);
  assert.equal(track.querySelector(".seg-lens-pill"), pill);
  assert.equal(w.document.getElementById("analytics-dashboard"), dashboard);
  assert.equal(GF.an.from, fromValue);
  assert.equal(GF.an.to, toValue);
});

test("v6.10 glass button uses neutral layered glass and a transform-only spring returning exactly to rest", async () => {
  const w = boot(); await tick(160);
  const template = readFileSync("web/index.template.html", "utf8");
  const css = readFileSync("web/src/styles.css", "utf8");
  const app = readFileSync("web/src/app.js", "utf8");
  assert.match(template, /id="gf-glass-refraction"[\s\S]*?feDisplacementMap/);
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
  button.click();
  await tick(900);
  assert.equal(button.style.transform, "", "released button returns exactly to its untransformed rest state");
  assert.equal(clicks, 1, "spring animation does not synthesize or duplicate activation");
});
