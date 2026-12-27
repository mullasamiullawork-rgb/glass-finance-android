// v8.1 Liquid Glass controls: GlassTabs on Transactions, GlassSlideToConfirm (exactly-once save),
// GlassPopover, GlassSelect, GlassSlider, GlassAccordion, GlassToast, and their Settings switches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const tick = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot(settings = {}) {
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
  data.accounts = [{ id: "a1", name: "Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }, { id: "a2", name: "Bank", type: "bank", icon: "◇", color: "#777", opening: 0, archived: false }];
  data.categories = [...w.GF.DEFAULT_CATEGORIES, ...w.GF.EXTRA_CATEGORIES].map((c) => ({ ...c }));
  data.settings = { ...data.settings, lastAccountId: "a1", theme: "light", haptics: false, ...settings };
  data.transactions = [
    { id: "t1", type: "income", amount: 50000, accountId: "a1", categoryId: data.categories.find((c) => c.kind !== "expense").id, dateTime: "2026-12-20T10:00", merchant: "Allowance", note: "", paymentMethod: "UPI" },
    { id: "t2", type: "expense", amount: 12000, accountId: "a1", categoryId: data.categories.find((c) => c.kind !== "income").id, dateTime: "2026-12-21T10:00", merchant: "Swiggy", note: "", paymentMethod: "UPI" },
    { id: "t3", type: "transfer", amount: 7000, accountId: "a1", toAccountId: "a2", categoryId: null, dateTime: "2026-12-22T10:00", merchant: "", note: "", paymentMethod: "UPI" },
  ];
  w.GF.store.data = data;
  return w;
}
const goTx = async (w) => { w.location.hash = "#/tx"; w.GF.render(); await tick(30); return w.document.querySelector(".tx-tabs"); };

test("Transactions screen has All / Income / Expense / Transfers GlassTabs that filter in place", async () => {
  const w = await boot(), { GF } = w, doc = w.document;
  const tabs = await goTx(w);
  assert.ok(tabs, "tabs on the screen itself");
  assert.deepEqual([...tabs.querySelectorAll("button")].map((b) => b.textContent), ["All", "Income", "Expense", "Transfers"]);
  assert.equal(tabs.querySelector('[aria-pressed="true"]').dataset.v, "all");
  assert.equal(tabs.querySelectorAll(".gt-lens").length, 1, "one gliding lens");
  assert.ok(tabs.classList.contains("gt-host"));
  const list = doc.querySelector("#txlist");
  tabs.querySelector('[data-v="income"]').click();
  assert.equal(GF.txState.type, "income");
  assert.equal(GF.filterTx().length, 1);
  assert.match(list.textContent, /1 transaction\b/);
  assert.equal(doc.querySelector(".tx-tabs"), tabs, "list refreshed in place; tabs not rebuilt");
  tabs.querySelector('[data-v="transfer"]').click();
  assert.equal(GF.filterTx().length, 1);
  assert.equal(GF.filterTx()[0].id, "t3");
  assert.equal(tabs.querySelectorAll('[aria-pressed="true"]').length, 1);
  tabs.querySelector('[data-v="all"]').click();
  assert.equal(GF.filterTx().length, 3);
});

test("gliding lens can be switched off (static pill path)", async () => {
  const w = await boot({ tabGlide: false });
  const tabs = await goTx(w);
  assert.equal(tabs.querySelectorAll(".gt-lens").length, 0);
  assert.ok(!tabs.classList.contains("gt-host"));
});

test("analytics and bills segmented tabs use the same GlassTabs lens", async () => {
  const w = await boot();
  w.location.hash = "#/analytics"; w.GF.render(); await tick(30);
  const t = w.document.querySelector(".seg-tabs");
  assert.ok(t && t.querySelector(".gt-lens"));
});

async function openAddWithAmount(w, type = "expense") {
  const { GF } = w, doc = w.document;
  GF.openAdd({ type });
  await tick(20);
  const sheets = doc.querySelectorAll(".sheet"); const el = sheets[sheets.length - 1];
  ["2", "5", "0"].forEach((k) => el.querySelector(`[data-k="${k}"]`).click());
  el.querySelector(`.catgrid[data-cat-for="${type}"] [data-cat]`).click();
  return el;
}

test("GlassSlideToConfirm on Add transaction saves exactly once (slide + repeat + tap fallback)", async () => {
  const w = await boot(), { GF } = w;
  const before = GF.store.data.transactions.length;
  let upserts = 0; const orig = GF.store.upsert.bind(GF.store);
  GF.store.upsert = (k, v, q) => { if (k === "transactions") upserts++; return orig(k, v, q); };
  const el = await openAddWithAmount(w);
  const slide = el.querySelector("#qa-slide.gsc");
  assert.ok(slide, "slide control present");
  const tap = el.querySelector("#qa-save");
  assert.ok(tap && !tap.hidden && tap.textContent.trim() === "Save", "tap Save fallback present");
  const range = slide.querySelector(".gsc-range");
  assert.equal(range.getAttribute("aria-label"), "Slide to save");
  const ev = (k) => new w.KeyboardEvent("keydown", { key: k, bubbles: true });
  range.dispatchEvent(ev("End"));
  range.dispatchEvent(ev("End"));
  await tick(900);
  tap.click(); tap.click();
  assert.ok(slide._gsc.fired, "confirm fired");
  slide._gsc.confirmNow();
  await tick(800);
  assert.equal(upserts, 1, "exactly one save");
  assert.equal(GF.store.data.transactions.length, before + 1);
  const saved = GF.store.data.transactions.find((t) => !["t1", "t2", "t3"].includes(t.id));
  assert.equal(saved.amount, 25000);
  assert.equal(saved.type, "expense");
});

test("slide with invalid input springs back, saves nothing, and can be armed again", async () => {
  const w = await boot(), { GF } = w, doc = w.document;
  GF.openAdd({ type: "expense" });
  await tick(20);
  const el = [...doc.querySelectorAll(".sheet")].at(-1);
  const slide = el.querySelector("#qa-slide");
  slide._gsc.confirmNow();
  await tick(900);
  assert.equal(GF.store.data.transactions.length, 3, "nothing saved");
  assert.equal(slide.dataset.state, "idle");
  assert.equal(slide._gsc.fired, false, "re-armed");
  assert.match(el.querySelector(".errbox").textContent, /amount/);
});

test("Slide to save off → tap-only sheet", async () => {
  const w = await boot({ saveSlide: false });
  const el = await openAddWithAmount(w);
  assert.equal(el.querySelector("#qa-slide"), null);
  assert.ok(el.querySelector("#qa-save").classList.contains("primary"));
});

test("slide-to-confirm keeps the upstream constants", async () => {
  const w = await boot(), c = w.GF.slideConsts;
  assert.equal(c.THRESHOLD, 0.9);
  assert.deepEqual({ ...c.FLICK }, { speed: 0.6, from: 0.5, window: 80 });
  assert.deepEqual({ ...c.TAIL }, { omega: 17, zeta: 0.8 });
  assert.deepEqual({ ...w.GF.lgSprings.slide }, { omega: 14, zeta: 0.75 });
  assert.deepEqual({ ...w.GF.lgSprings.drag }, { omega: 40, zeta: 0.999 });
});

test("GlassPopover shows the totals breakdown as a dialog", async () => {
  const w = await boot(), doc = w.document;
  await goTx(w);
  doc.querySelector('[data-act="txSummaryInfo"]').click();
  const pop = doc.querySelector(".glass-menu.glass-popover");
  assert.ok(pop);
  assert.equal(pop.getAttribute("role"), "dialog");
  assert.match(pop.textContent, /Income \(1\)/);
  assert.match(pop.textContent, /Transfers \(1\)/);
});

test("Filters sheet groups Category / Account / Payment method in a GlassAccordion", async () => {
  const w = await boot(), doc = w.document;
  await goTx(w);
  w.GF.acts.txFilter();
  await tick(10);
  const acc = [...doc.querySelectorAll(".sheet")].at(-1).querySelector(".g-acc");
  const triggers = acc.querySelectorAll(".g-acc-trigger");
  assert.equal(triggers.length, 3);
  assert.equal(triggers[0].getAttribute("aria-expanded"), "false");
  triggers[0].click();
  assert.equal(triggers[0].getAttribute("aria-expanded"), "true");
  assert.equal(triggers[0].closest(".g-acc-item").querySelector(".g-acc-panel").hasAttribute("inert"), false);
  const chip = triggers[0].closest(".g-acc-item").querySelector(".chip");
  chip.click();
  assert.equal(triggers[0].querySelector(".g-acc-badge").textContent, "1");
  triggers[0].click();
  assert.equal(triggers[0].getAttribute("aria-expanded"), "false");
});

test("GlassSelect wraps native selects and keeps value + change event", async () => {
  const w = await boot(), doc = w.document;
  const lab = doc.createElement("label"); lab.innerHTML = '<span>Column</span><select class="input" id="sx"><option value="-1">— ignore —</option><option value="0">Date</option><option value="1">Amount</option></select>';
  doc.body.appendChild(lab);
  await tick(5);
  const sel = doc.getElementById("sx"), btn = lab.querySelector(".gselect");
  assert.ok(btn, "glass trigger");
  let changed = 0; sel.addEventListener("change", () => changed++);
  btn.click();
  const rows = [...doc.querySelectorAll(".glass-menu .gm-row")];
  assert.equal(rows.length, 3);
  rows[2].click();
  assert.equal(sel.value, "1");
  assert.equal(changed, 1);
  assert.match(btn.textContent, /Amount/);
});

test("GlassSlider paints its fill and holds the lens state", async () => {
  const w = await boot(), doc = w.document;
  const inp = doc.createElement("input"); inp.type = "range"; inp.className = "g-slider"; inp.min = "0"; inp.max = "10"; inp.value = "5";
  doc.body.appendChild(inp); await tick(5);
  assert.equal(inp.style.getPropertyValue("--p"), "50.00%");
  inp.value = "10"; inp.dispatchEvent(new w.Event("input"));
  assert.equal(inp.style.getPropertyValue("--p"), "100.00%");
});

test("GlassToast shows a typed icon, action and close", async () => {
  const w = await boot(), doc = w.document, { GF } = w;
  let undone = 0;
  GF.toast("Transaction deleted", { undo: () => undone++ });
  const t = doc.getElementById("toast");
  assert.equal(t.dataset.type, "success");
  assert.ok(t.querySelector(".t-ic") && t.querySelector(".t-close"));
  t.querySelector(".t-act").click();
  assert.equal(undone, 1);
  assert.ok(!t.classList.contains("on"));
  GF.toast("That backup couldn't be read");
  assert.equal(t.dataset.type, "error");
  assert.equal(t.getAttribute("role"), "alert");
});

test("Settings has switches for the gliding lens and slide to save", async () => {
  const w = await boot(), doc = w.document;
  w.location.hash = "#/settings"; w.GF.render(); await tick(20);
  const g = doc.getElementById("st-glide"), s = doc.getElementById("st-slide");
  assert.equal(g.getAttribute("aria-checked"), "true");
  g.click();
  assert.equal(w.GF.store.data.settings.tabGlide, false);
  s.click();
  assert.equal(w.GF.store.data.settings.saveSlide, false);
});
