// v6.11 slide-to-confirm: only a validated complete slide creates a new transaction.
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
function openAdd(w, type = "expense", category = true) {
  const { GF } = w;
  GF.openAdd({ type });
  const sheet = w.document.querySelector(".sheet"), body = sheet.querySelector(".sbody");
  body.querySelector('#qa-quick [data-q="100"]').click();
  if (category) body.querySelector(`[data-cat-for="${type}"] [data-cat]`).click();
  body.querySelector("#qa-merchant").value = type === "income" ? "Test income" : "Test expense";
  const root = body.querySelector("#qa-slide");
  assert.ok(root && !root.hidden);
  return { sheet, body, root, thumb: root.querySelector(".slide-confirm-thumb") };
}
function pointer(w, target, type, clientX, timeStamp) {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX });
  Object.defineProperty(e, "pointerId", { value: 7 });
  if (timeStamp !== undefined) Object.defineProperty(e, "timeStamp", { value: timeStamp });
  target.dispatchEvent(e);
}
function dragTo(w, root, thumb, pct, up = true) {
  const width = root.clientWidth || root.getBoundingClientRect().width || 320;
  const thumbWidth = thumb.offsetWidth || 48;
  const travel = Math.max(1, width - thumbWidth - 8);
  const start = 24;
  pointer(w, thumb, "pointerdown", start, 100);
  pointer(w, root, "pointermove", start + travel * pct, 140);
  if (up) pointer(w, root, "pointerup", start + travel * pct, 180);
}
const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("an incomplete drag springs back, saves nothing and gives no success haptic", () => {
  const w = boot(), { GF } = w;
  const haptics = []; GF.haptic = (n) => haptics.push(n);
  const { root, thumb } = openAdd(w, "expense");
  assert.equal(w.document.querySelector("#qa-save").hidden, true, "new income/expense has no ordinary Save route");
  dragTo(w, root, thumb, 0.42);
  assert.equal(GF.store.data.transactions.length, 0);
  assert.equal(root.dataset.state, "idle");
  assert.equal(root.getAttribute("aria-valuenow"), "0");
  assert.equal(root.getAttribute("aria-disabled"), "false");
  assert.equal(haptics.includes(12), false);
});

test("a completed expense slide saves exactly once, guards repeats and resets after feedback", async () => {
  const w = boot(), { GF } = w;
  const haptics = []; GF.haptic = (n) => haptics.push(n);
  const { root, thumb } = openAdd(w, "expense");
  dragTo(w, root, thumb, 0.95);
  assert.equal(GF.store.data.transactions.length, 1);
  assert.equal(GF.store.data.transactions[0].type, "expense");
  assert.equal(root.dataset.state, "success");
  assert.equal(root.getAttribute("aria-valuenow"), "100");
  assert.equal(root.getAttribute("aria-valuetext"), "Saved");
  assert.equal(root.querySelector("#qa-slide-status").textContent, "Saved");
  assert.equal(haptics.filter((x) => x === 12).length, 1, "haptic only after successful persistence");
  // A racing pointer or keyboard completion cannot invoke a second save.
  pointer(w, thumb, "pointerdown", 24, 200);
  pointer(w, root, "pointermove", 300, 220);
  pointer(w, root, "pointerup", 300, 240);
  root.dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
  assert.equal(GF.store.data.transactions.length, 1);
  await tick(560);
  assert.equal(GF.store.data.transactions.length, 1);
  assert.equal(root.style.getPropertyValue("--slide-x"), "0px", "success feedback resets the handle before the sheet closes");
});

test("invalid category blocks slide save and keeps the existing validation message", () => {
  const w = boot(), { GF } = w;
  const haptics = []; GF.haptic = (n) => haptics.push(n);
  const { root, thumb, body } = openAdd(w, "expense", false);
  dragTo(w, root, thumb, 0.95);
  assert.equal(GF.store.data.transactions.length, 0);
  assert.equal(root.dataset.state, "idle");
  assert.equal(body.querySelector(".errbox").textContent, "Choose a category.");
  assert.equal(haptics.includes(12), false);
});

test("invalid amount or account blocks slide saving with the existing messages", () => {
  {
    const w = boot(), { GF } = w;
    const haptics = []; GF.haptic = (n) => haptics.push(n);
    const { root, thumb, body } = openAdd(w, "income");
    for (let i = 0; i < 4; i++) body.querySelector('[data-k="⌫"]').click();
    dragTo(w, root, thumb, 0.95);
    assert.equal(GF.store.data.transactions.length, 0);
    assert.equal(body.querySelector(".errbox").textContent, "Enter an amount above ₹0.");
    assert.equal(haptics.includes(12), false);
  }
  {
    const w = boot(), { GF } = w;
    GF.haptic = () => {};
    const { root, thumb, body } = openAdd(w, "expense");
    GF.store.data.accounts = [];
    dragTo(w, root, thumb, 0.95);
    assert.equal(GF.store.data.transactions.length, 0);
    assert.equal(body.querySelector(".errbox").textContent, "Choose an account.");
  }
});

test("hidden ordinary Save is really not rendered for slide-to-confirm types", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /#qa-save\[hidden\]\{display:none!important\}/);
  assert.match(css, /\.grid2>\*\{min-width:0\}/); // date fields can shrink to 360px columns
});

test("keyboard End confirms accessibly; Edit and Transfer keep the ordinary Save button", async () => {
  const w = boot(), { GF } = w;
  GF.haptic = () => {};
  const { root } = openAdd(w, "income");
  assert.equal(root.getAttribute("role"), "slider");
  assert.equal(root.getAttribute("aria-orientation"), "horizontal");
  assert.match(root.getAttribute("aria-label"), /Slide to save income/i);
  root.focus();
  root.dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
  assert.equal(GF.store.data.transactions.length, 1);
  assert.equal(GF.store.data.transactions[0].type, "income");
  assert.equal(root.dataset.state, "success");
  await tick(560);

  // The success sheet closes after its feedback animation; close any remaining stack and let its DOM settle before opening Edit.
  GF.closeAll();
  await tick(360);
  const existing = { id: "test_edit", type: "expense", amount: 10000, accountId: "test_cash", categoryId: "cat_food", dateTime: GF.D.isoDT(new Date()), merchant: "Old", note: "", paymentMethod: "Cash" };
  GF.store.data.transactions.push(existing);
  GF.openAdd({ id: existing.id });
  let body = GF.sheetStack.at(-1).el.querySelector(".sbody");
  assert.equal(body.querySelector("#qa-slide"), null, "editing does not switch to slide save");
  assert.equal(body.querySelector("#qa-save").hidden, false);
  assert.equal(body.querySelector("#qa-save").textContent, "Save changes");

  GF.closeAll(); await tick(360);
  GF.openAdd({ type: "expense" });
  body = GF.sheetStack.at(-1).el.querySelector(".sbody");
  body.querySelector('.seg.type button[data-v="transfer"]').click();
  assert.equal(body.querySelector("#qa-slide").hidden, true);
  assert.equal(body.querySelector("#qa-save").hidden, false);
});
