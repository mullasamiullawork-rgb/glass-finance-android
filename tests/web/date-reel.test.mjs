// v6.2: GlassDateReel + GlassActionButton behaviour in the vanilla-JS app.
// Reel drags never write to the field; only Confirm does. Cancel preserves.
// Month lengths/leap years clamp (no 31 Feb). Action button locks re-entry while pending.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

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
// The reel settles on animation frames; under a loaded CI box a fixed wait can be too short, so poll.
async function settle(w, re, max = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < max) { const s = w.document.querySelector("#dr-summary"); if (s && re.test(s.textContent)) return; await tick(50); }
}
function pointer(w, el, type, y) {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientY: y });
  el.dispatchEvent(e);
  return e;
}

test("date helpers: month lengths and leap years clamp, format round-trips", async () => {
  const w = boot(); await tick();
  const R = w.GF.dateReel;
  assert.equal(R.daysInMonth(2026, 2), 28);
  assert.equal(R.daysInMonth(2028, 2), 29);
  assert.equal(R.daysInMonth(2026, 4), 30);
  const feb = R.clampParts({ y: 2026, m: 2, d: 31, h: 9, mi: 15 }, { y: 1900, m: 1, d: 1, h: 0, mi: 0 }, { y: 2100, m: 12, d: 31, h: 23, mi: 59 });
  assert.equal(R.formatParts(feb, "datetime"), "2026-02-28T09:15");
  const leap = R.clampParts({ y: 2028, m: 2, d: 31, h: 0, mi: 0 }, null, null);
  assert.equal(R.formatParts(leap, "date"), "2028-02-29");
});

test("reel opens with the field value, drag clamps Feb and writes only on Confirm", async () => {
  const w = boot(); await tick();
  const { GF } = w;
  const inp = w.document.createElement("input");
  inp.type = "datetime-local"; inp.value = "2026-01-31T10:30"; inp.id = "t-dt";
  w.document.body.appendChild(inp);
  await tick();
  inp.click(); await tick(120);
  const picker = w.document.querySelector(".dr-picker");
  assert.ok(picker, "picker opened");
  const wheels = w.document.querySelectorAll(".dr-wheel");
  assert.equal(wheels.length, 5, "day/month/year/hour/minute wheels");
  assert.match(w.driver?.summary?.textContent || w.document.querySelector("#dr-summary").textContent, /31 Jan.*2026/);
  const monthWheel = wheels[1];
  // drag up one row (42px) -> February; Jan 31 clamps to Feb 28 (2026 is not a leap year)
  pointer(w, monthWheel, "pointerdown", 200);
  pointer(w, monthWheel, "pointermove", 158);
  pointer(w, monthWheel, "pointerup", 158);
  await settle(w, /28 Feb.*2026/);
  assert.match(w.document.querySelector("#dr-summary").textContent, /28 Feb.*2026/, "clamped to Feb 28");
  assert.equal(inp.value, "2026-01-31T10:30", "drag alone never writes the field");
  w.document.querySelector("#dr-confirm").click();
  await tick(120);
  assert.equal(inp.value, "2026-02-28T10:30", "confirm writes exact datetime");
});

test("cancel preserves the field value after keyboard changes", async () => {
  const w = boot(); await tick();
  const inp = w.document.createElement("input");
  inp.type = "date"; inp.value = "2026-12-12"; inp.id = "t-date";
  w.document.body.appendChild(inp);
  await tick();
  inp.click(); await tick(120);
  const dayWheel = w.document.querySelector(".dr-wheel");
  dayWheel.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  await settle(w, /11 Dec.*2026/);
  assert.match(w.document.querySelector("#dr-summary").textContent, /11 Dec.*2026/);
  w.document.querySelector("#dr-cancel").click();
  await tick(120);
  assert.equal(inp.value, "2026-12-12", "cancel left the value unchanged");
});

test("manual exact entry in the picker writes the typed value on confirm", async () => {
  const w = boot(); await tick();
  const inp = w.document.createElement("input");
  inp.type = "datetime-local"; inp.value = "2026-12-12T08:00"; inp.id = "t-manual";
  w.document.body.appendChild(inp);
  await tick();
  inp.click(); await tick(120);
  w.document.querySelector("#dr-toggle").click();
  const mi = w.document.querySelector("#dr-manual");
  mi.value = "2026-02-28T09:15";
  w.document.querySelector("#dr-confirm").click();
  await tick(120);
  assert.equal(inp.value, "2026-02-28T09:15");
});

test("action button: pending locks re-entry, error label shows until next press", async () => {
  const w = boot(); await tick();
  const { GF } = w;
  let calls = 0;
  GF.sheet({
    title: "Test action",
    body: '<div class="errbox" id="t-err" hidden></div><button class="btn primary" id="t-save">Save</button>',
    mount(el) {
      const btn = w.document.querySelector("#t-save", el) || el.querySelector("#t-save");
      GF.glassAction(btn, { pendingLabel: "Saving", successLabel: "Saved", errorLabel: "Check details" });
      btn.onclick = () => {
        calls++;
        const e = el.querySelector("#t-err");
        e.hidden = false; e.textContent = "Enter an amount above ₹0.";
      };
    },
  });
  await tick(50);
  const btn = w.document.querySelector("#t-save");
  assert.equal(btn.classList.contains("glass-action"), false, "v7.5: no glass-action arrow button");
  assert.equal(btn.querySelector(".ga-drop"), null, "v7.5: no arrow droplet");
  assert.equal(btn.querySelector(".ga-div"), null, "v7.5: no divider");
  btn.click(); btn.click();
  assert.equal(calls, 1, "second press while pending did not run the handler");
  await tick(200);
  assert.match(btn.textContent, /Check details/, "error label after failed validation");
  btn.click();
  assert.equal(calls, 2, "handler runs again after the failed press");
  await tick(200);
});
