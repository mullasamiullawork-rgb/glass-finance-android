// v8.2: GlassSlider on the prepayment calculator (#/prepay): sliders bound to the loan, slider → field,
// release refreshes results in place, typed amounts move the slider. Finance maths unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const tick = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot() {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await tick(150);
  const data = w.GF.emptyData();
  data.settings = { ...data.settings, theme: "light", haptics: false };
  data.loans = [{ id: "l1", name: "Bike loan", type: "Personal loan", principal: 10000000, remaining: 10000000, rate: 12, tenureMonths: 24, emi: 470735, startDate: "2026-01-05", nextPaymentDate: "2027-01-05", payments: [] }];
  w.GF.store.data = data;
  return w;
}

test("prepay screen has three GlassSliders sized from the loan, and sliding updates results on release", async () => {
  const w = await boot(), { GF } = w, doc = w.document;
  w.location.hash = "#/prepay/l1"; GF.render(); await tick(40);
  const m = doc.getElementById("pp-m-r"), o = doc.getElementById("pp-o-r"), at = doc.getElementById("pp-at-r");
  assert.ok(m && o && at, "three sliders");
  for (const s of [m, o, at]) assert.ok(s.classList.contains("gslider"), "mounted as GlassSlider");
  assert.ok(Number(m.max) >= 9000, "monthly max ≈ 2× EMI: " + m.max);
  assert.ok(Number(o.max) >= 100000, "one-time max ≥ outstanding principal: " + o.max);
  assert.equal(at.max, "24", "month max = remaining term");
  assert.match(doc.getElementById("pp-out").textContent, /Enter an extra amount/);
  m.value = "5000"; m.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(doc.getElementById("pp-m").value, "5000", "slider writes the field while dragging");
  m.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.equal(doc.getElementById("pp-m-r"), m, "no full re-render on release (slider keeps focus)");
  assert.match(doc.getElementById("pp-out").textContent, /Estimated interest saved/);
  const direct = GF.calc.prepayCompare(GF.store.data.loans[0], GF.toPaise("5000"), 0, 1);
  assert.ok(direct.interestSaved > 0);
  assert.ok(doc.getElementById("pp-out").textContent.includes(direct.revCount + " months"), "same maths as before");
  const f = doc.getElementById("pp-o"); f.value = "20000"; f.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(o.value, String(Math.min(Number(o.max), 20000)), "typing moves the slider");
});
