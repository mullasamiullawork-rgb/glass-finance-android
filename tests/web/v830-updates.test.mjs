import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { audit } from "../../scripts/audit-purple.mjs";

const modules = JSON.parse(readFileSync("web/modules.json", "utf8"));
const tpl = readFileSync("web/index.template.html", "utf8");
const sources = modules.map((f) => readFileSync("web/src/" + f, "utf8"));

async function boot() {
  const dom = new JSDOM(tpl.replace("<!--SCRIPTS-->", ""), { url: "https://app.local/", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.GF_BUILD_VERSION = "8.3.0";
  for (const s of sources) w.eval(s);
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  await new Promise((r) => setTimeout(r, 40));
  return w;
}

test("v8.3.0: no purple colour literals introduced", () => {
  assert.deepEqual(audit(), []);
});

test("v8.3.0: single-pass C.balances matches accountBalance across all types", async () => {
  const w = await boot(), GF = w.GF, C = GF.calc;
  const d = GF.emptyData();
  d.accounts = [
    { id: "a", name: "SBI", opening: 100000, archived: false },
    { id: "b", name: "Cash", opening: 50000, archived: false },
    { id: "c", name: "Old", opening: 20000, archived: true },
  ];
  d.transactions = [
    { id: "1", type: "income", amount: 250000, accountId: "a", dateTime: "2026-12-01T10:00" },
    { id: "2", type: "expense", amount: 80000, accountId: "a", dateTime: "2026-12-02T10:00" },
    { id: "3", type: "transfer", amount: 30000, accountId: "a", toAccountId: "b", dateTime: "2026-12-03T10:00" },
    { id: "4", type: "expense", amount: 5000, accountId: "b", dateTime: "2026-12-04T10:00" },
  ];
  const bal = C.balances(d);
  for (const a of d.accounts) assert.equal(bal[a.id], C.accountBalance(a, d.transactions));
  assert.equal(C.totalBalance(d, bal), bal.a + bal.b);
});

test("v8.3.0: healthScore cash buffer is computed in months, not days", async () => {
  const w = await boot(), GF = w.GF, D = GF.D;
  const d = GF.emptyData();
  const today = D.today(), day = +today.slice(8, 10);
  d.accounts = [{ id: "a", name: "Bank", opening: 300000, archived: false }]; // ₹3,000
  // Spend ₹3,000 so far this month → monthly spend is ₹3,000 * (30 / day)
  d.transactions = Array.from({ length: 5 }, (_, i) => ({
    id: "t" + i, type: "expense", amount: 60000, accountId: "a", categoryId: "cat_food", dateTime: today + "T10:0" + i,
  }));
  const h = GF.healthScore(d);
  const buf = h.parts.find((p) => p.k === "Cash buffer");
  const expectedMonths = 300000 / ((300000 / Math.max(1, day)) * 30);
  assert.equal(buf.pts, Math.round(Math.min(30, expectedMonths * 10)));
});

test("v8.3.0: store.validate rejects malformed transactions and serialize caches per rev", async () => {
  const w = await boot(), GF = w.GF;
  const bad1 = GF.emptyData();
  bad1.transactions.push({ id: "t1", type: "expense", amount: 100 }); // missing dateTime
  assert.match(GF.store.validate(bad1), /malformed/);
  const bad2 = GF.emptyData();
  bad2.transactions.push({ id: "t2", type: "expense", amount: -100, dateTime: "2026-12-01T10:00" });
  assert.match(GF.store.validate(bad2), /malformed/);
  const s1 = GF.store.serialize();
  const s2 = GF.store.serialize();
  assert.equal(s1, s2);
  GF.store.save(true);
  assert.notEqual(GF.store._lastJsonRev, 0);
});

test("v8.3.0: Net Worth, Loans, and Calendar have no stray '>' and fix 'Earlier' label", async () => {
  const w = await boot(), GF = w.GF;
  w.location.hash = "#/networth"; GF.render();
  assert.ok(!w.document.querySelector("#view").innerHTML.includes("</header>>"), "Net Worth has no stray '>'");
  w.location.hash = "#/loans"; GF.render();
  assert.ok(!w.document.querySelector("#view").innerHTML.includes("</header>>"), "Loans has no stray '>'");
  GF.store.upsert("loans", { id: "ln1", name: "Bike & Gear", principal: 5000000, remaining: 3000000, emi: 500000, rate: 10, tenureMonths: 12, startDate: "2025-01-31", nextPaymentDate: "2025-02-28" });
  w.location.hash = "#/loan/ln1"; GF.render();
  const html = w.document.querySelector("#view").innerHTML;
  assert.ok(!html.includes("</header>>"), "Loan detail has no stray '>'");
  assert.ok(!html.includes("&amp;amp;"), "Loan detail title is not double-escaped");
  GF.store.upsert("bills", { id: "b_old", name: "Old Bill", amount: 50000, dueDate: "2025-01-01", repeat: "none", paid: false });
  w.location.hash = "#/calendar"; GF.render();
  assert.match(w.document.querySelector("#view").textContent, /Earlier \(past due\)/);
  assert.ok(!w.document.querySelector("#view").textContent.includes("Later"));
});

test("v8.3.0: invTxAdd tab switching works without ReferenceError and rejects overselling", async () => {
  const w = await boot(), GF = w.GF;
  GF.store.upsert("investments", { id: "inv1", name: "TCS", symbol: "TCS", category: "stock", qty: 5, avgPrice: 300000, invested: 1500000 });
  GF.acts.invTxAdd({ dataset: { id: "inv1", kind: "buy" } });
  await new Promise((r) => setTimeout(r, 20));
  const sh = [...w.document.querySelectorAll(".sheet")].at(-1);
  sh.querySelector('[data-v="sell"]').click();
  sh.querySelector("#t-qty").value = "10";
  sh.querySelector("#t-price").value = "3500";
  sh.querySelector("#t-save").click();
  assert.match(sh.querySelector("#t-err").textContent, /only hold 5/);
  sh.querySelector('[data-v="dividend"]').click();
  assert.ok(sh.querySelector("#t-amt"), "Dividend tab rendered cleanly");
});

test("v8.3.0: Analytics shows Avg/day and Top merchants; assistant answers balance without 'money' false match", async () => {
  const w = await boot(), GF = w.GF, D = GF.D;
  const today = D.today();
  GF.store.upsert("transactions", { type: "expense", amount: 50000, accountId: GF.store.data.accounts[0].id, categoryId: "cat_food", merchant: "Chai Point", dateTime: today + "T09:00" });
  w.location.hash = "#/analytics"; GF.render();
  const txt = w.document.querySelector("#view").textContent;
  assert.match(txt, /Avg .*\/day/);
  assert.match(txt, /Top merchants/);
  assert.match(txt, /Chai Point/);
  const ans = GF.assistant.answer("How much money do I have?");
  assert.match(ans.data[0], /Total ledger balance/);
});

test("v8.3.0: importRows does not create ghost accounts for skipped rows", async () => {
  const w = await boot(), GF = w.GF;
  const before = GF.store.data.accounts.length;
  GF.importRows([
    { type: "expense", date: "bad-date", amount: "100", account: "Ghost Bank" },
    { type: "expense", date: "2026-13-45", amount: "100", account: "Ghost Bank 2" },
    { type: "expense", date: "2026-12-01", amount: "0", account: "Ghost Bank 3" },
  ]);
  assert.equal(GF.store.data.accounts.length, before);
});

test("v8.3.0: billPay supports Undo restoring bill and removing tx; txDuplicate prefills Add sheet", async () => {
  const w = await boot(), GF = w.GF;
  const accId = GF.store.data.accounts[0].id;
  GF.store.upsert("bills", { id: "bl_u", name: "WiFi & Fiber", amount: 79900, dueDate: "2026-12-20", repeat: "monthly", categoryId: "cat_bills", accountId: accId, paid: false });
  const txCountBefore = GF.store.data.transactions.length;
  GF.acts.billPay({ dataset: { id: "bl_u" } });
  await new Promise((r) => setTimeout(r, 20));
  [...w.document.querySelectorAll(".sheet")].at(-1).querySelector("#bp-ok").click();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(GF.store.data.transactions.length, txCountBefore + 1);
  assert.equal(GF.store.get("bills", "bl_u").dueDate, "2027-01-20");
  w.document.querySelector("#toast button").click();
  assert.equal(GF.store.data.transactions.length, txCountBefore);
  assert.equal(GF.store.get("bills", "bl_u").dueDate, "2026-12-20");
  const tx0 = GF.store.data.transactions[0];
  GF.acts.txDuplicate({ dataset: { id: tx0.id } });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal([...w.document.querySelectorAll(".sheet")].at(-1).querySelector(".shead h3").textContent, "Add transaction");
});
