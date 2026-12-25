// v4 data-safety tests: data from older versions carries over, the native copy is used when WebView storage
// is gone, demo data never overwrites real data, automatic backups, restore, and stored-data migrations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

/** A fake of the native AutoTrack plugin: an in-memory Room "ledger" row and backup files. */
function fakeNative({ state = null, loadFails = false, backups = [] } = {}) {
  const n = {
    state, saves: [], backupsMade: [], preMigrations: [], backups: [...backups],
    addListener() { return { remove() {} }; },
    async list() { return { items: [], now: 0 }; },
    async getStatus() { return { apps: [] }; },
    async update() {},
    async loadState() { if (loadFails) throw new Error("db locked"); return { json: n.state, updatedAt: 1 }; },
    async saveState({ json }) { n.saves.push(json); n.state = json; },
    async autoBackup({ json, documents }) { n.backupsMade.push({ json, documents }); return { internal: "auto-x.json", documents, at: Date.now() }; },
    async preMigrationBackup({ json, label }) { n.preMigrations.push({ json, label }); return { name: "premigration-" + label }; },
    async listBackups() { return { items: n.backups.map(({ json, ...it }) => it) }; },
    async readBackup({ id }) { const b = n.backups.find((x) => x.id === id); if (!b) throw new Error("not found"); return { json: b.json }; },
  };
  return n;
}

function boot({ storage = {}, native = null } = {}) {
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
  if (native) w.Capacitor = { isNativePlatform: () => true, registerPlugin: (name) => (name === "AutoTrack" ? native : null), Plugins: {} };
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));

/** A ledger as Finance Tracker v2 stored it (schema 2), with the user's own data. */
function v2Ledger(merchant = "Chai with Rahul", savedAt = "2026-11-28T10:00:00.000Z") {
  return {
    schema: 2,
    accounts: [{ id: "acc_me", name: "SBI", type: "bank", icon: "🏦", color: "#2563eb", opening: 500000, archived: false }],
    categories: [{ id: "cat_food", name: "Food", icon: "🍔", kind: "expense", color: "#ff8a5b" }, { id: "cat_other", name: "Other", icon: "🧩", kind: "both", color: "#94a3b8", system: true }],
    transactions: [
      { id: "tx1", type: "expense", amount: 2000, accountId: "acc_me", categoryId: "cat_food", dateTime: "2026-11-27T09:30", merchant, note: "", paymentMethod: "UPI" },
      { id: "tx2", type: "income", amount: 500000, accountId: "acc_me", categoryId: "cat_other", dateTime: "2026-11-01T09:00", merchant: "Allowance", note: "", paymentMethod: "Net Banking" },
    ],
    budgets: [{ id: "b1", month: "2026-11", categoryId: null, amount: 1000000 }],
    goals: [{ id: "g1", name: "Laptop", icon: "💻", color: "#4f5cf0", target: 8000000, deadline: null, contributions: [] }],
    recurring: [], bills: [{ id: "bill1", name: "Jio", amount: 29900, dueDate: "2026-12-04", paid: false, repeat: "monthly" }],
    settings: { name: "Sami", theme: "dark", haptics: true, hideBalances: true, currency: "INR", pin: "abc123hash" },
    meta: { created: "2026-11-24T13:00:00.000Z", sampleBannerDismissed: true, seeded: true, savedAt },
  };
}

test("v2 data in the app carries over to v5 untouched (and is upgraded, not replaced)", async () => {
  const native = fakeNative();
  const w = boot({ storage: { "glassfinance.v1": JSON.stringify(v2Ledger()) }, native }); await tick();
  const d = w.GF.store.data;
  assert.equal(d.schema, 5);
  assert.deepEqual(["assets","liabilities","investments","loans","invTx","watchlist"].map(k => Array.isArray(d[k])), [true,true,true,true,true,true]);
  assert.equal(w.GF.store.freshInstall, false, "not treated as a fresh install");
  assert.equal(d.transactions.map((t) => t.merchant).sort().join("|"), "Allowance|Chai with Rahul");
  assert.equal(d.accounts.length, 1); assert.equal(d.budgets.length, 1); assert.equal(d.goals.length, 1); assert.equal(d.bills.length, 1);
  assert.equal(d.settings.pin, "abc123hash", "PIN kept"); assert.equal(d.settings.theme, "dark"); assert.equal(d.settings.hideBalances, true);
  assert.equal(d.settings.autoBackup, true); assert.equal(d.settings.backupToDocuments, true);
  assert.ok(!w.GF.store.hasSample(), "no demo data mixed in");
  // An untouched copy of the old format is kept before upgrading
  assert.equal(JSON.parse(w.localStorage.getItem("glassfinance.v1.pre-v5")).schema, 2);
  assert.equal(native.preMigrations.length, 1); assert.equal(native.preMigrations[0].label, "schema2-to-5");
  // …and written back to every store
  assert.equal(JSON.parse(w.localStorage.getItem("glassfinance.v1")).schema, 5);
});

test("when WebView storage is empty, the native database copy is loaded (no demo data, no overwrite)", async () => {
  const native = fakeNative({ state: JSON.stringify(v2Ledger("Native only")) });
  const w = boot({ native }); await tick();
  const d = w.GF.store.data;
  assert.equal(w.GF.store.loadedFrom, "native");
  assert.ok(d.transactions.some((t) => t.merchant === "Native only"));
  assert.ok(!w.GF.store.hasSample());
  assert.ok(JSON.parse(w.localStorage.getItem("glassfinance.v1")).transactions.some((t) => t.merchant === "Native only"), "copied back to localStorage");
  w.GF.persist.flush(); await tick();
  for (const s of native.saves) assert.ok(JSON.parse(s).transactions.some((t) => t.merchant === "Native only"), "native copy never replaced by demo data");
});

test("demo data never beats real data, and the most recently saved real copy wins", async () => {
  const { GF } = boot(); await tick();
  const real = v2Ledger("Real", "2026-11-01T00:00:00.000Z");
  const demo = { ...GF.emptyData(), meta: { savedAt: "2026-12-01T00:00:00.000Z" } };
  demo.transactions = [{ id: "s1", type: "expense", amount: 1, accountId: "a", isSample: true }];
  assert.equal(GF.pickBest([{ name: "local", obj: demo }, { name: "native", obj: real }]).name, "native");
  const newer = v2Ledger("Newer", "2026-11-30T00:00:00.000Z");
  assert.equal(GF.pickBest([{ name: "local", obj: real }, { name: "native", obj: newer }]).name, "native");
  assert.equal(GF.pickBest([{ name: "local", obj: newer }, { name: "native", obj: real }]).name, "local");
});

test("newest copy wins between localStorage and the native database", async () => {
  const native = fakeNative({ state: JSON.stringify(v2Ledger("From native", "2026-11-30T12:00:00.000Z")) });
  const w = boot({ storage: { "glassfinance.v1": JSON.stringify(v2Ledger("From local", "2026-11-29T12:00:00.000Z")) }, native }); await tick();
  assert.ok(w.GF.store.data.transactions.some((t) => t.merchant === "From native"));
});

test("if the native copy can't be read, demo data is never written over it", async () => {
  const native = fakeNative({ state: JSON.stringify(v2Ledger()), loadFails: true });
  const w = boot({ native }); await tick();
  assert.ok(w.GF.store.freshInstall);
  w.GF.persist.flush(); await tick(400);
  assert.equal(native.saves.length, 0, "saveState not called with demo data");
  assert.equal(native.backupsMade.length, 0, "demo data is never backed up");
});

test("unreadable stored data is kept aside, never silently overwritten", async () => {
  const native = fakeNative({ state: JSON.stringify(v2Ledger("Safe copy")) });
  const w = boot({ storage: { "glassfinance.v1": "{broken json" }, native }); await tick();
  assert.ok(w.GF.store.data.transactions.some((t) => t.merchant === "Safe copy"));
  const kept = Object.keys(w.localStorage).filter((k) => k.startsWith("glassfinance.v1.unreadable.local."));
  assert.equal(kept.length, 1); assert.equal(w.localStorage.getItem(kept[0]), "{broken json");
});

test("every change is saved to the native database and backed up automatically", async () => {
  const native = fakeNative();
  const w = boot({ storage: { "glassfinance.v1": JSON.stringify(v2Ledger()) }, native }); await tick();
  w.GF.store.upsert("transactions", { type: "expense", amount: 9900, accountId: "acc_me", categoryId: "cat_food", dateTime: "2026-12-01T19:00", merchant: "Backup me" });
  w.GF.persist.flush(); await tick();
  assert.ok(native.saves.some((s) => JSON.parse(s).transactions.some((t) => t.merchant === "Backup me")), "native durable copy");
  const last = native.backupsMade.at(-1);
  assert.ok(last && JSON.parse(last.json).transactions.some((t) => t.merchant === "Backup me"), "automatic backup");
  assert.equal(last.documents, true, "Documents copy on by default");
  w.GF.store.setSettings({ backupToDocuments: false });
  w.GF.persist.flush(); await tick();
  assert.equal(native.backupsMade.at(-1).documents, false);
  w.GF.store.setSettings({ autoBackup: false });
  const n = native.backupsMade.length;
  w.GF.persist.flush(); await tick();
  assert.equal(native.backupsMade.length, n, "automatic backups can be turned off");
});

test("fresh start finds the newest backup with real data and restores it", async () => {
  const demoOnly = JSON.stringify({ schema: 4, accounts: [{ id: "a", isSample: true }], transactions: [] });
  const native = fakeNative({ backups: [
    { id: "internal:auto-2.json", source: "internal", name: "auto-2.json", modified: 3, size: 10, json: demoOnly },
    { id: "documents:7", source: "documents", name: "FinanceTracker-backup-2026-11-30.json", modified: 2, size: 10, json: JSON.stringify(v2Ledger("From backup")) },
    { id: "internal:daily-1.json", source: "internal", name: "daily-1.json", modified: 1, size: 10, json: JSON.stringify(v2Ledger("Older")) },
  ] });
  const w = boot({ native }); await tick();
  const { GF } = w;
  assert.ok(GF.store.freshInstall && GF.store.hasSample());
  const items = (await native.listBackups()).items;
  const found = await GF.persist.chooseRestore(items, async (it) => (await native.readBackup({ id: it.id })).json);
  assert.equal(found.item.id, "documents:7");
  await GF.persist.restore(found.obj);
  assert.ok(GF.store.data.transactions.some((t) => t.merchant === "From backup"));
  assert.ok(!GF.store.hasSample());
  assert.equal(GF.store.data.schema, 5);
});

test("encrypted and plain backup files both restore; wrong password is reported", async () => {
  const { GF } = boot(); await tick();
  const plain = await GF.persist.parseBackupText(JSON.stringify(v2Ledger("Plain")));
  assert.equal(plain.transactions[0].merchant, "Plain");
  const enc = await GF.encryptBackup(v2Ledger("Secret"), "hunter22");
  const dec = await GF.persist.parseBackupText(enc, async () => "hunter22");
  assert.equal(dec.transactions[0].merchant, "Secret");
  await assert.rejects(GF.persist.parseBackupText(enc, async () => "wrong"), /Wrong password/);
  await assert.rejects(GF.persist.parseBackupText("not json"), /isn't a Finance Tracker backup/);
  assert.equal(GF.store.validate(dec), null);
});

test("stored-data migrations run in order from the oldest format and keep everything", async () => {
  const { GF } = boot(); await tick();
  const old = v2Ledger("Ancient"); delete old.schema; old.categories = [];
  GF.store.replaceAll(old);
  const d = GF.store.data;
  assert.equal(d.schema, GF.SCHEMA);
  assert.ok(d.transactions.some((t) => t.merchant === "Ancient"));
  assert.ok(d.categories.some((c) => c.id === "cat_other"));
  assert.equal(typeof d.meta.rev, "number");
  for (let v = 1; v <= GF.SCHEMA; v++) if (v >= 2) assert.equal(typeof GF.migrations[v], "function", "migration to v" + v + " exists");
  // A backup from a newer version is refused instead of being mangled
  assert.match(GF.store.validate({ ...v2Ledger(), schema: GF.SCHEMA + 1 }), /newer version/);
});

test("save counter and app version are stamped on every save; settings show Backups & updates", async () => {
  const native = fakeNative();
  const w = boot({ storage: { "glassfinance.v1": JSON.stringify(v2Ledger()) }, native }); await tick();
  const r0 = w.GF.store.data.meta.rev;
  w.GF.store.setSettings({ name: "Sami" });
  assert.equal(w.GF.store.data.meta.rev, r0 + 1);
  assert.equal(w.GF.store.data.meta.appVersion, w.GF.VERSION);
  assert.notEqual(w.GF.store.data.meta.appVersion, "6.11"); // the stale hardcoded label is gone
  w.location.hash = "#/settings"; w.GF.render();
  const html = w.document.getElementById("view").innerHTML;
  assert.match(html, /Backups &amp; updates/); assert.match(html, /Automatic backups/); assert.match(html, /Restore from a backup file/);
});
