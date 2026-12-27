// v7.5 tap-to-save (updated for v8.1): no arrow droplet on submit buttons. From v8.1 the Add sheet also
// carries GlassSlideToConfirm (Sami's v8 spec); the plain tap Save stays as the fallback, and turning
// "Slide to save" off in Settings returns to the 7.5 tap-only sheet, which these tests still check.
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
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  const data = w.GF.emptyData();
  data.accounts = [{ id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }];
  data.categories = [...w.GF.DEFAULT_CATEGORIES, ...w.GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  data.settings = { ...data.settings, lastAccountId: "test_cash", theme: "light", haptics: false };
  w.GF.store.data = data;
  return w;
}

test("sources keep no arrow droplet; the old 6.11 slide-confirm code is not back", () => {
  const sheetAdd = readFileSync("web/src/sheet-add.js", "utf8");
  const glass = readFileSync("web/src/glass.js", "utf8");
  const css = readFileSync("web/src/styles.css", "utf8");
  for (const src of [sheetAdd, glass, css]) {
    assert.doesNotMatch(src, /slide-confirm|bindSlideConfirm/);
    assert.doesNotMatch(src, /ga-drop|ga-div/);
  }
  assert.doesNotMatch(glass, /M4 12h14/, "arrow icon path removed");
  assert.match(sheetAdd, /id="qa-save"/, "plain tap save button remains");
  assert.match(sheetAdd, /if \(saving\) return false;/, "exactly-once guard remains");
});

test("with Slide to save off, Add expense/income sheets show a plain tap button and no slide control", async () => {
  const w = boot(), { GF } = w;
  GF.store.data.settings.saveSlide = false;
  const tick = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const type of ["expense", "income"]) {
    GF.store.data.settings.saveSlide = false;
    GF.openAdd({ type });
    const bodies = w.document.querySelectorAll(".sheet .sbody");
    const body = bodies[bodies.length - 1];
    assert.equal(body.querySelector("#qa-slide"), null, `${type}: no slide control`);
    assert.equal(body.querySelector(".slide-confirm"), null, `${type}: no slide markup`);
    const btn = body.querySelector("#qa-save");
    assert.ok(btn, `${type}: tap button present`);
    assert.equal(btn.hidden, false, `${type}: tap button visible`);
    assert.equal(btn.querySelector(".ga-drop"), null, `${type}: no arrow droplet`);
    assert.equal(btn.querySelector(".ga-div"), null, `${type}: no divider`);
    assert.doesNotMatch(btn.textContent, /→/, `${type}: no arrow character`);
    assert.match(btn.textContent.trim(), /^(Save|Save anyway)$/, `${type}: plain text label`);
    assert.doesNotMatch(body.textContent, /slide|drag the handle/i, `${type}: no slide hint text`);
    GF.closeAll();
    await tick(400);
  }
});

test("every glass-action submit button id renders plain text with no arrow", () => {
  const w = boot(), { GF } = w;
  const ids = ["qa-save", "ac-save", "ab-s", "be-save", "gl-save", "ga-save", "bl-save", "bp-ok", "re-save"];
  for (const id of ids) {
    const btn = w.document.createElement("button");
    btn.className = "btn primary block"; btn.id = id; btn.textContent = "Add bill";
    w.document.body.appendChild(btn);
    GF.glassAction(btn);
    assert.equal(btn.dataset.gaBound, "1", `${id}: bound`);
    assert.equal(btn.querySelector(".ga-drop"), null, `${id}: no droplet`);
    assert.equal(btn.querySelector(".ga-div"), null, `${id}: no divider`);
    assert.equal(btn.querySelector("svg"), null, `${id}: no arrow icon`);
    assert.equal(btn.classList.contains("glass-action"), false, `${id}: no glass-action class`);
    assert.equal(btn.textContent.trim(), "Add bill", `${id}: plain centred text only`);
    btn.remove();
  }
});
