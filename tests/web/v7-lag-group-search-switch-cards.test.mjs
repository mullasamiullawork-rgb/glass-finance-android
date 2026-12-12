// v7: instant money entry, top glass button group, layered glass search,
// refreshed switches (label/description, neutral ON), refreshed frosted cards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

function boot(storage = {}, empty = false) {
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  if (empty) {
    const data = w.GF.emptyData();
    data.accounts = [{ id: "test_cash", name: "Test Cash", type: "cash", icon: "◇", color: "#777", opening: 0, archived: false }];
    data.categories = [...w.GF.DEFAULT_CATEGORIES, ...(w.GF.EXTRA_CATEGORIES || [])].map((c) => ({ ...c }));
    data.settings = { ...data.settings, lastAccountId: "test_cash", theme: "light", haptics: false };
    w.GF.store.data = data;
  }
  return w;
}
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
function spyRender(w) {
  const GF = w.GF, orig = GF.render; let n = 0;
  GF.render = (...a) => { n++; return orig(...a); };
  return { get count() { return n; }, reset() { n = 0; }, restore() { GF.render = orig; } };
}

test("money entry: keypad typing updates amount in place, no rebuild, no save", async () => {
  const w = boot({}, true);
  const { GF } = w; GF.haptic = () => {};
  GF.openAdd({ type: "expense" });
  const body = w.document.querySelector(".sheet .sbody");
  assert.ok(body && body.querySelector("#qa-amt"), "add sheet open with amount");
  assert.equal(body.querySelector(".amountbox").getAttribute("aria-live"), null, "amount display is not a live region");
  const amt = body.querySelector("#qa-amt");
  const spy = spyRender(w);
  for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "⌫", "5"]) {
    body.querySelector(`[data-k="${k}"]`).click();
    assert.equal(body.querySelector("#qa-amt"), amt, "same amount node survives keystroke " + k);
  }
  assert.match(amt.textContent, /₹/, "amount text updated in place: " + amt.textContent);
  assert.equal(spy.count, 0, "keystrokes never trigger GF.render()");
  assert.equal(GF.store.data.transactions.length, 0, "typing alone saves nothing (count after synchronous keypad clicks)");
  assert.ok(body.isConnected, "sheet stays mounted");
  spy.restore();
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /\.sheet button:before,\.sheet button:after,\.keypad button:before,\.keypad button:after\{filter:none!important\}/, "no SVG displacement repaint inside sheet");
  assert.match(css, /\.amountbox\{contain:paint\}/);
});

test("top button group: nested shared body + stand-apart plus, actions intact, no FAB", async () => {
  const w = boot(); await tick(120);
  const { GF } = w;
  w.location.hash = "#/home"; GF.render();
  const doc = w.document;
  assert.equal(doc.querySelector("#fab"), null, "floating plus button removed");
  const group = doc.querySelector(".glass-bgroup");
  assert.ok(group, "one top button group");
  assert.equal(group.getAttribute("role"), "group");
  const bodyEl = group.querySelector(".glass-bgroup-body");
  assert.ok(bodyEl, "shared glass body exists");
  const items = [...bodyEl.querySelectorAll(".glass-bgroup-item")];
  assert.deepEqual(items.map((i) => i.getAttribute("href") || i.dataset.act), ["#/settings", "focusSearch", "toggleHide"], "settings/search/eye share one body in order");
  const plus = group.querySelector(".glass-bgroup-plus");
  assert.ok(plus && plus.parentElement === group && !bodyEl.contains(plus), "plus stands apart from the shared body");
  assert.equal(plus.dataset.act, "add");
  assert.equal(plus.getAttribute("aria-label"), "Add transaction");
  const labels = [...group.querySelectorAll(".glass-bgroup-label")];
  assert.deepEqual(labels.map((l) => l.textContent), ["Settings", "Search", "Hide", "Add"]);
  assert.ok(labels.every((l) => l.getAttribute("aria-hidden") === "true"), "reveal labels are decorative; real labels on controls");
  const eye = bodyEl.querySelector('[data-act="toggleHide"]');
  assert.equal(eye.getAttribute("aria-pressed"), String(!!GF.hidden));
  eye.click(); await tick(80);
  assert.equal(GF.hidden, true, "eye hides balances");
  const eye2 = doc.querySelector('.glass-bgroup-body [data-act="toggleHide"]');
  assert.equal(eye2.getAttribute("aria-pressed"), "true");
  eye2.click(); await tick(80);
  assert.equal(GF.hidden, false, "eye shows balances again");
  doc.querySelector(".glass-bgroup-plus").click(); await tick(80);
  assert.ok(doc.querySelector(".sheet"), "plus opens the add sheet");
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /\.glass-bgroup-item\{min-width:44px;height:44px/, "targets at least 44px");
  assert.doesNotMatch(css, /\.glass-bgroup-item\{min-width:40px/, "targets stay 44px at 360px (spacing tightens, targets do not shrink)");
  const smallBlock = css.slice(css.lastIndexOf("@media(max-width:380px){"));
  assert.match(smallBlock, /\.glass-bgroup-item\{min-width:44px;height:44px/, "44px targets kept in the small-screen block");
  assert.doesNotMatch(smallBlock, /\.glass-bgroup-item\{min-width:40px/, "small-screen block does not shrink targets to 40px");
  assert.match(css, /@media\(min-width:400px\)\{[^}]*hover \.glass-bgroup-label/, "reveal labels only open where they fit");
  assert.doesNotMatch(css, /seg-lens-pill|\.lens/, "no travelling lens reintroduced");
});

test("glass search: finance layers only, in-place typing, droplets/scope, completion, stale guard", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  const acc = GF.store.data.accounts.find((a) => !a.archived);
  const catE = GF.store.data.categories.find((c) => c.kind === "expense");
  GF.store.upsert("transactions", { type: "expense", amount: 12345, accountId: acc.id, categoryId: catE.id, dateTime: "2026-09-05T12:00", merchant: "ZebraMartXyz", paymentMethod: "UPI" });
  GF.store.upsert("transactions", { type: "expense", amount: 77700, accountId: acc.id, categoryId: catE.id, dateTime: "2026-09-06T12:00", merchant: "Qamart Mart", paymentMethod: "UPI" });
  assert.equal(JSON.stringify(GF.glassSearchLayers().map((l) => l.label)), JSON.stringify(["Transactions", "Accounts", "Categories", "Bills", "Budgets", "Goals"]));
  const src = readFileSync("web/src/screens-extra.js", "utf8");
  const block = src.slice(src.indexOf("GF.glassSearchLayers"), src.indexOf("PIN LOCK"));
  assert.doesNotMatch(block, /Quran|khutbah|Istanbul/i, "demo Islamic-app/weather data does not ship");
  w.location.hash = "#/search"; GF.render(); await tick(120);
  const inp = doc.querySelector("#gs-q"), res = doc.querySelector("#gs-res");
  assert.ok(inp && res, "search field and results mount");
  assert.equal(doc.querySelectorAll(".gs-drop").length, 4, "first four layers bud as droplets");
  const spy = spyRender(w);
  inp.value = "ZebraMartXyz"; inp.dispatchEvent(new w.Event("input", { bubbles: true })); await tick(80);
  assert.equal(doc.querySelector("#gs-res"), res, "results paint into the same container");
  assert.equal(spy.count, 0, "typing never rebuilds the screen");
  assert.match(res.textContent, /ZebraMartXyz/);
  assert.match(res.textContent, /Transactions/);
  // Stale guard: a rapid newer query wins over the earlier one.
  inp.value = "Zebra"; inp.dispatchEvent(new w.Event("input", { bubbles: true }));
  inp.value = "Qamart"; inp.dispatchEvent(new w.Event("input", { bubbles: true })); await tick(80);
  assert.match(res.textContent, /Qamart Mart/);
  assert.doesNotMatch(res.textContent, /ZebraMartXyz/, "stale query results cannot overwrite the newer query");
  // Best-match completion + Tab accepts it.
  const ghost = doc.querySelector("#gs-ghost");
  assert.ok(ghost.querySelector(".gs-ghost-suffix"), "completion suffix offered: " + ghost.textContent);
  inp.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); await tick(40);
  assert.equal(inp.value, "Qamart Mart");
  // Droplet scope: empty field, focus buds droplets; tapping one scopes to that layer.
  inp.value = ""; inp.dispatchEvent(new w.Event("input", { bubbles: true }));
  inp.dispatchEvent(new w.FocusEvent("focus", { bubbles: true })); await tick(2150);
  assert.ok(doc.querySelector("#gs-drops").classList.contains("on"), "droplets bud off the field end when empty+focused");
  doc.querySelector('.gs-drop[data-layer="acc"]').click(); await tick(80);
  assert.equal(doc.querySelector("#gs-scope").hidden, false);
  assert.equal(doc.querySelector("#gs-scope-label").textContent, "Accounts");
  assert.equal(res.querySelector(".gs-sec"), null, "v7.2: one flat surface, no per-layer section headings");
  const scopedHrefs = [...res.querySelectorAll("a.item")].map((a) => a.getAttribute("href"));
  assert.ok(scopedHrefs.length > 0 && scopedHrefs.every((h) => h.startsWith("#/account/")), "scoped search shows only Accounts rows: " + scopedHrefs.join(","));
  assert.equal(res.querySelector(".gs-layer"), null, "scoped rows carry no layer suffix");
  assert.equal(doc.querySelector("#gs-chips").innerHTML, "", "no scope chips while scoped");
  assert.ok(res.querySelector(`a[href="#/account/${acc.id}"]`), "account selection navigates to the account");
  // Backspace in an empty scoped field releases the layer.
  inp.value = ""; inp.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true })); await tick(40);
  assert.equal(doc.querySelector("#gs-scope").hidden, true, "backspace releases scope");
  // Escape clears text first, then scope.
  doc.querySelector('.gs-drop[data-layer="cat"]').click(); await tick(40);
  inp.value = "Food"; inp.dispatchEvent(new w.Event("input", { bubbles: true })); await tick(80);
  inp.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await tick(40);
  assert.equal(inp.value, "");
  assert.equal(doc.querySelector("#gs-scope").hidden, false, "first Escape only empties the text");
  inp.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await tick(40);
  assert.equal(doc.querySelector("#gs-scope").hidden, true, "second Escape releases scope");
  spy.restore();
});

test("glass search: category selection scopes to its transactions", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  const catE = GF.store.data.categories.find((c) => c.kind === "expense");
  w.location.hash = "#/search"; GF.render(); await tick(120);
  const inp = doc.querySelector("#gs-q");
  inp.value = catE.name; inp.dispatchEvent(new w.Event("input", { bubbles: true })); await tick(80);
  const row = doc.querySelector("[data-gs-cat]");
  assert.ok(row, "category row offered for " + catE.name);
  row.click(); await tick(80);
  assert.equal(inp.value, catE.name);
  assert.equal(doc.querySelector("#gs-scope-label").textContent, "Transactions");
});

test("switch refresh: describedby help copy, exact key flips in place and persists", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  w.location.hash = "#/settings"; GF.render(); await tick(60);
  const hap = doc.querySelector("#st-hap"), hide = doc.querySelector("#st-hide");
  assert.ok(hap && hide, "settings switches render");
  assert.equal(hap.getAttribute("role"), "switch");
  assert.equal(hap.getAttribute("aria-describedby"), "st-hap-desc");
  assert.match(doc.querySelector("#st-hap-desc").textContent, /vibrations/i);
  assert.equal(hide.getAttribute("aria-describedby"), "st-hide-desc");
  assert.ok(doc.querySelector("#st-hide-desc"), "hide-balances help copy exists");
  const before = !!GF.store.data.settings.haptics;
  const spy = spyRender(w);
  hap.click(); await tick(40);
  assert.equal(!!GF.store.data.settings.haptics, !before, "exact haptics key flips");
  assert.equal(doc.querySelector("#st-hap"), hap, "same node: no rebuild/blink");
  assert.equal(hap.getAttribute("aria-checked"), String(!before));
  assert.equal(spy.count, 0, "toggle never triggers GF.render()");
  spy.restore();
  const saved = w.localStorage.getItem("glassfinance.v1");
  assert.ok(saved && JSON.parse(saved).settings.haptics === !before, "flipped value persisted under the same key");
  const w2 = boot({ "glassfinance.v1": saved }); await tick(120);
  w2.location.hash = "#/settings"; w2.GF.render(); await tick(60);
  assert.equal(w2.document.querySelector("#st-hap").getAttribute("aria-checked"), String(!before), "value survives reload");
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /:root\{--sw-accent:#2b2e33\}/, "neutral ON accent");
  assert.match(css, /:root\[data-theme=dark\]\{--sw-accent:#dcdcdc\}/);
  assert.match(css, /\.toggle:focus-visible\{outline-color:#404040\}/, "neutral focus ring");
  const swBlock = css.slice(css.indexOf("v7 switch refresh"));
  assert.doesNotMatch(swBlock, /3291ff/i, "upstream blue accent overridden");
});

test("card refresh: named frosted surfaces, neutral, no demo colours, reduced fallbacks", async () => {
  const w = boot(); await tick(120);
  const { GF } = w, doc = w.document;
  const routes = { home: ".hero.glass", accounts: ".list.glass", budget: ".card.glass", goals: ".card.glass", investments: ".hero.glass", analytics: ".card.glass", tx: ".daygroup" };
  for (const [r, sel] of Object.entries(routes)) {
    w.location.hash = "#/" + r; GF.render(); await tick(30);
    assert.ok(doc.querySelector(sel), r + " keeps its frosted card surface (" + sel + ")");
  }
  const css = readFileSync("web/src/styles.css", "utf8");
  const i = css.indexOf("v7: GlassCard refresh");
  assert.notEqual(i, -1, "v7 card refresh block present");
  const block = css.slice(i);
  assert.match(block, /prefers-reduced-transparency:reduce\)\{[^}]*--glass-card-solid/s, "solid fallback under reduced transparency");
  assert.match(block, /prefers-reduced-motion:reduce/, "no live animation under reduced motion");
  for (const hex of ["#0a84ff", "#ff6b3d", "#30d158", "#ff375f", "#ffd60a", "#bf5af2"])
    assert.ok(!block.toLowerCase().includes(hex), "demo colour " + hex + " not shipped");
  const codeOnly = block.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(codeOnly, /Istanbul|weather|marquee/i, "no demo weather/marquee code ships (comments may name what was excluded)");
  assert.doesNotMatch(block, /@keyframes\s+(marquee|card)/i, "no marquee/live repaint animation");
});
