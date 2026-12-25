import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const glass = readFileSync("web/src/glass.js", "utf8");
const tx = readFileSync("web/src/screens-tx.js", "utf8");
const money = readFileSync("web/src/screens-money.js", "utf8");
const settings = readFileSync("web/src/screens-settings.js", "utf8");
const notice = readFileSync("THIRD_PARTY_NOTICE-liquid-glass.md", "utf8");
const workflow = readFileSync(".github/workflows/android-build.yml", "utf8");

test("v6.5 Glass Switch: source geometry, colours and lens constants in CSS", () => {
  assert.match(css, /v6\.5: Glass Menu \+ Glass Switch/);
  assert.match(css, /glass-menu\.tsx/);
  assert.match(css, /controls\/Switch\.tsx/);
  // Track 137x60 units scaled to a 28px track on a 64x44px button; knob 81x51 -> 37.8x23.8px; travel 47 units -> 21.9px.
  assert.match(css, /\.toggle\{width:64px;height:44px;min-height:44px/);
  assert.match(css, /\.toggle:before\{[^}]*height:28px/);
  assert.match(css, /\.toggle:after\{[^}]*width:37\.8px;height:23\.8px/);
  assert.match(css, /translate\(calc\(var\(--sw-pos,1\)\*21\.9px\),-50%\) scale\(var\(--sw-lens,1\)\)/);
  assert.match(css, /--sw-track:#c6c5c9/);
  assert.match(css, /:root\[data-theme=dark\]\{--sw-track:#34353b\}/);
  assert.match(css, /--sw-accent:#3291FF/);
  assert.match(css, /--sw-lens-scale:1\.55/);
  assert.match(css, /radial-gradient\(ellipse at 50% 42%,#ffffff,#e9ebef 78%\)/); // resting frost knob, both themes
  assert.match(css, /\.toggle\[aria-checked=true\]\{background:transparent;--sw-pos:1\}/);
  assert.match(css, /\.toggle:focus-visible\{outline:2px solid #3291FF;outline-offset:2px\}/);
  assert.match(css, /\.toggle\.sw-travelling\{--sw-lens:var\(--sw-lens-scale\)\}/);
  assert.match(css, /@property --sw-pos\{syntax:"<number>"/);
});

test("v6.5 Glass Menu: pour surface, direction-aware FLIP and submenu CSS", () => {
  assert.match(css, /--glass-menu-radius:24px/);
  assert.match(css, /\.glass-menu\{position:fixed;z-index:1200/);
  assert.match(css, /min-width:176px/);
  assert.match(css, /transform-origin:var\(--gm-ox,50%\) var\(--gm-oy,50%\)/);
  assert.match(css, /\.glass-menu\[data-state=opening\]\{animation:gm-pour var\(--gm-open-dur\) cubic-bezier\(\.34,1\.4,\.64,1\) both\}/);
  assert.match(css, /\.glass-menu\[data-state=closing\]\{animation:gm-return var\(--gm-close-dur\) ease-in both/);
  assert.match(css, /@keyframes gm-pour\{from\{opacity:\.35;border-radius:var\(--gm-r0,999px\);transform:translate\(var\(--gm-dx,0px\),var\(--gm-dy,0px\)\) scale\(var\(--gm-sx,\.2\),var\(--gm-sy,\.2\)\)\}/);
  assert.match(css, /@keyframes gm-sub\{from\{opacity:0;transform:scale\(\.97\)\}to\{opacity:1;transform:scale\(1\)\}\}/);
  assert.match(css, /\.gm-row\{[^}]*min-height:44px[^}]*border-radius:16px[^}]*font-size:15px/);
  assert.match(css, /\.gm-danger\{color:#dc2626\}/);
  assert.match(css, /:root\[data-theme=dark\] \.gm-row\.gm-danger\{color:#f87171\}/);
  assert.match(css, /\.gm-open>\*\{opacity:\.25\}/); // trigger label fades as its glass pours away
});

test("v6.5 reduced motion snaps the pour and stills the lens; reduced transparency goes solid", () => {
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\s*\.glass-menu\[data-state=opening\],\.glass-menu\[data-state=closing\],\.glass-menu \.gm-items(?:,\.glass-menu:not\(\.gm-over-center\) \.gm-row)?,\.glass-submenu,\.glass-submenu\[data-state=closing\]\{animation:none\}/);
  assert.match(css, /\.toggle:active,\.toggle\.sw-dragging,\.toggle\.sw-pressed\{--sw-lens:1\}/);
  assert.match(css, /@media \(prefers-reduced-transparency:reduce\)\{\s*\.glass-menu\{[^}]*backdrop-filter:none[^}]*background-color:var\(--glass-card-solid\)\}/);
});

test("v6.5 glass.js: menu roles, keyboard, pour vars, switch drag/flick and store sync wiring", () => {
  assert.match(glass, /GF\.glassMenu = glassMenu/);
  assert.match(glass, /menuitemcheckbox/);
  assert.match(glass, /menuitemradio/);
  assert.match(glass, /aria-haspopup", "menu"/);
  assert.match(glass, /--gm-ox/);
  assert.match(glass, /--gm-dx/);
  assert.match(glass, /dataset\.side = above \? "above" : "below"/);
  assert.match(glass, /e\.key === "Escape"/);
  assert.match(glass, /e\.key === "ArrowRight"/);
  assert.match(glass, /e\.key === "ArrowLeft"/);
  assert.match(glass, /e\.key === "Home"/);
  assert.match(glass, /e\.key === "End"/);
  assert.match(glass, /SIDE_OFFSET: 8, SUB_SIDE_OFFSET: 8, SUB_ALIGN_OFFSET: -6/);
  assert.match(glass, /TRACK_W: 137, TRACK_H: 60, KNOB_W: 81, KNOB_H: 51/);
  assert.match(glass, /TRAVEL_UNITS = SW\.TRACK_W - SW\.KNOB_W - SW\.PAD \* 2/); // 47 units
  assert.match(glass, /FLICK_SPEED: 0\.11, FLICK_WINDOW: 80/);
  assert.match(glass, /LENS_SCALE: 1\.55/);
  assert.match(glass, /"st-hap": !!s\.haptics, "st-hide": !!s\.hideBalances, "st-billrem": !!s\.billReminders, "st-budal": s\.budgetAlerts !== false/);
  assert.match(glass, /GF\.store\.save = function/); // save wrapper re-syncs aria-checked from the store
  assert.match(glass, /syncSwitches\(\)/);
});

test("v6.5 integrations use real actions and real settings only", () => {
  // Transactions sort: radio group bound to GF.txState.sort.
  assert.match(tx, /group: "tx-sort"/);
  assert.match(tx, /GF\.refreshTxList\(\)/);
  // Accounts Manage: Add account, Hide balances checkbox, Theme radios, Export & backup submenu.
  assert.match(money, /data-act="accountsManage"/);
  assert.match(money, /label: "Hide balances"/);
  assert.match(money, /label: "Export & backup"/);
  assert.match(money, /GF\.acts\.exportSheet\(\)/);
  assert.match(money, /GF\.acts\.backup\(\)/);
  assert.match(money, /GF\.acts\.restore\(\)/);
  // Account actions menu reuses the existing account acts with the real id.
  assert.match(money, /data-act="accountMenu"/);
  assert.match(money, /label: "Delete account", danger: true/);
  assert.match(money, /GF\.acts\.accountActual\(\{ dataset: \{ id \} \}\)/);
  assert.match(money, /GF\.acts\.accountArchive\(\{ dataset: \{ id \} \}\)/);
  // Settings More actions: Theme radios + Hide balances + Your data submenu (opens above its row).
  assert.match(settings, /"settingsMore"/);
  assert.match(settings, /side: "top"/);
  assert.match(settings, /label: "Your data"/);
  assert.match(settings, /GF\.acts\.importFile\(\)/);
  // Attribution + version bump.
  assert.match(notice, /glass-menu\.tsx/);
  assert.match(notice, /controls\/Switch\.tsx/);
  assert.match(notice, /v6\.5/);
  // v7.0.53: versionCode/versionName derive from package.json (single source of truth), not the CI run number.
  assert.match(workflow, /PKG_VERSION=\$\(node -p "require\('\.\.\/package\.json'\)\.version"\)/);
  assert.match(workflow, /GF_VERSION_CODE=\$\(\(MAJOR \* 10000 \+ MINOR \* 100 \+ PATCH\)\)/);
  assert.match(workflow, /GF_VERSION_NAME="\$\{PKG_VERSION\}-debug"/);
});

async function bootApp() {
  const { JSDOM } = await import("jsdom");
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await new Promise((r) => setTimeout(r, 80));
  return w;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function go(w, hash) { w.location.hash = hash; w.dispatchEvent(new w.Event("hashchange")); }
const key = (w, k) => w.document.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

test("v6.5 behaviour: switch click flips the real setting and aria-checked follows the store", async () => {
  const w = await bootApp();
  const GF = w.GF;
  // Source constants exposed for guards.
  assert.equal(GF.glassSwitch.TRACK_W, 137);
  assert.equal(GF.glassSwitch.TRAVEL_UNITS, 47);
  assert.equal(GF.glassSwitch.LENS_SCALE, 1.55);
  assert.equal(GF.glassMenuConsts.SIDE_OFFSET, 8);
  assert.equal(GF.glassMenuConsts.RADIUS, 24);

  go(w, "#/settings"); await wait(120);
  // NOTE: store.save() re-renders the screen, so re-query switches after every
  // toggle; a held element reference goes stale (detached) after the first save.
  const fresh = (id) => w.document.getElementById(id);
  assert.ok(fresh("st-hap"), "haptics switch rendered");
  const before = GF.store.data.settings.haptics;
  fresh("st-hap").click(); await wait(30);
  assert.equal(GF.store.data.settings.haptics, !before, "click saved the flipped setting");
  assert.equal(fresh("st-hap").getAttribute("aria-checked"), String(!before), "aria-checked synced after save");
  // Direct store write (the sync the old handler lacked) also re-syncs the switch.
  GF.store.setSettings({ haptics: before }); await wait(30);
  assert.equal(fresh("st-hap").getAttribute("aria-checked"), String(before));
  // Hide-balances switch persists through the store too.
  const hideBefore = GF.store.data.settings.hideBalances;
  fresh("st-hide").click(); await wait(30);
  assert.equal(GF.store.data.settings.hideBalances, !hideBefore, "hide-balances click saved the flipped setting");
  assert.equal(fresh("st-hide").getAttribute("aria-checked"), String(!hideBefore));
  fresh("st-hide").click(); await wait(30);
  assert.equal(GF.store.data.settings.hideBalances, hideBefore, "hide-balances toggled back");
  assert.equal(fresh("st-hide").getAttribute("aria-checked"), String(hideBefore));
});

test("v6.5 behaviour: Accounts Manage pours a menu with working checkbox, radios and submenu; Escape returns focus", async () => {
  const w = await bootApp();
  const GF = w.GF;
  go(w, "#/accounts"); await wait(120);
  const manage = w.document.querySelector('[data-act="accountsManage"]');
  assert.ok(manage, "Manage trigger rendered next to Add account");
  assert.ok(w.document.querySelector('[data-act="accountEdit"]'), "existing Add account button kept");
  manage.click(); await wait(60);
  const menu = w.document.querySelector(".glass-menu");
  assert.ok(menu, "menu opened");
  assert.equal(menu.getAttribute("role"), "menu");
  assert.equal(manage.getAttribute("aria-expanded"), "true");
  assert.ok(menu.style.getPropertyValue("--gm-ox"), "direction-aware origin var set from trigger rect");
  const rows = [...menu.querySelectorAll(".gm-row")];
  const byLabel = (t) => rows.find((r) => r.textContent.includes(t));
  assert.ok(byLabel("Add account"), "Add account item");
  const hideRow = byLabel("Hide balances");
  assert.equal(hideRow.getAttribute("role"), "menuitemcheckbox");
  const hideBefore = GF.store.data.settings.hideBalances;
  hideRow.click(); await wait(30);
  assert.equal(GF.store.data.settings.hideBalances, !hideBefore, "checkbox toggled the real setting");
  assert.equal(hideRow.getAttribute("aria-checked"), String(!hideBefore));
  assert.equal(GF.hidden, !hideBefore, "GF.hidden mirrored like the Settings switch");
  assert.ok(w.document.querySelector(".glass-menu"), "checkbox keeps the menu open");
  hideRow.click(); await wait(30);
  assert.equal(GF.store.data.settings.hideBalances, hideBefore, "checkbox toggled back");
  const darkRow = byLabel("Dark");
  assert.equal(darkRow.getAttribute("role"), "menuitemradio");
  assert.equal(byLabel("System").getAttribute("aria-checked"), "true", "current theme radio checked");
  darkRow.click(); await wait(420);
  assert.equal(GF.store.data.settings.theme, "dark", "radio set the real theme setting");
  assert.equal(w.document.querySelector(".glass-menu"), null, "radio choice poured the menu closed");
  GF.store.setSettings({ theme: "system" }); GF.applyTheme();

  // Reopen: keyboard walk to the submenu, ArrowRight opens it, ArrowLeft returns, Escape closes to trigger.
  // (Theme save re-rendered the screen, so the held trigger is stale; re-query it.)
  const manage2 = w.document.querySelector('[data-act="accountsManage"]');
  assert.ok(manage2, "Manage trigger re-rendered after theme save");
  manage2.click(); await wait(60);
  assert.ok(w.document.activeElement.textContent.includes("Add account"), "first item focused on open");
  key(w, "ArrowDown"); await wait(20);
  assert.ok(w.document.activeElement.textContent.includes("Hide balances"), "ArrowDown moved focus");
  for (let i = 0; i < 4; i++) { key(w, "ArrowDown"); await wait(15); }
  assert.ok(w.document.activeElement.textContent.includes("Export & backup"), "walked to submenu row");
  key(w, "ArrowRight"); await wait(40);
  const subRow = w.document.activeElement;
  assert.ok(subRow.textContent.includes("Export transactions"), "ArrowRight focused first submenu item");
  assert.equal([...w.document.querySelectorAll(".gm-row")].find((r) => r.textContent.includes("Export & backup")).getAttribute("aria-expanded"), "true");
  key(w, "ArrowLeft"); await wait(180); // submenu animates out (100ms) then leaves the DOM
  assert.ok(w.document.activeElement.textContent.includes("Export & backup"), "ArrowLeft returned to submenu row");
  assert.equal(w.document.querySelector(".glass-submenu"), null, "submenu closed");
  key(w, "Escape"); await wait(420);
  assert.equal(w.document.querySelector(".glass-menu"), null, "Escape closed the menu");
  assert.equal(w.document.activeElement, manage2, "focus returned to the trigger");
  assert.equal(manage2.getAttribute("aria-expanded"), null);
});

test("v6.5 behaviour: submenu item runs its real action; transactions sort radio really sorts", async () => {
  const w = await bootApp();
  const GF = w.GF;
  go(w, "#/accounts"); await wait(120);
  w.document.querySelector('[data-act="accountsManage"]').click(); await wait(60);
  const subTrigger = [...w.document.querySelectorAll(".gm-row")].find((r) => r.textContent.includes("Export & backup"));
  subTrigger.dispatchEvent(new w.Event("pointerenter", { bubbles: true })); await wait(40);
  assert.ok(w.document.querySelector(".glass-submenu"), "hover/focus opened the submenu beside its row");
  const exportItem = [...w.document.querySelectorAll(".glass-submenu .gm-row")].find((r) => r.textContent.includes("Export transactions"));
  assert.ok(exportItem, "submenu export item present");
  exportItem.click(); await wait(150);
  assert.ok(w.document.querySelector(".sheet"), "export sheet (real action) opened");
  GF.closeAll(() => {}); await wait(450);
  assert.equal(w.document.querySelector(".glass-menu"), null, "menu closed after item action");

  go(w, "#/tx"); await wait(120);
  const sortBtn = w.document.querySelector('[data-act="txSort"]');
  assert.ok(sortBtn, "sort trigger rendered");
  sortBtn.click(); await wait(60);
  const menu = w.document.querySelector(".glass-menu");
  assert.ok(menu, "sort menu opened from its trigger");
  const labels = [...menu.querySelectorAll(".gm-row")].map((r) => r.textContent.trim());
  assert.deepEqual(labels, ["Newest first", "Oldest first", "Highest amount", "Lowest amount"]);
  const newest = [...menu.querySelectorAll(".gm-row")].find((r) => r.textContent.includes("Newest"));
  assert.equal(newest.getAttribute("aria-checked"), "true", "current sort radio checked");
  [...menu.querySelectorAll(".gm-row")].find((r) => r.textContent.includes("Highest amount")).click();
  await wait(420);
  assert.equal(GF.txState.sort, "highest", "radio choice set the real sort state");
  assert.equal(w.document.querySelector(".glass-menu"), null, "sort menu closed after choice");
  assert.match(sortBtn.getAttribute("aria-label") || "", /Highest amount/);
});

test("v7.0.59 GlassDropdownMenu: quick tempo, over-center, tap lock and menu-first back", () => {
  assert.match(glass, /QUICK_OPEN_MS: 250, QUICK_CLOSE_MS: 200/);
  assert.match(glass, /opts\.tempo === "quick"/);
  assert.match(glass, /opts\.over === "center"/);
  assert.match(glass, /if \(!item \|\| item\.disabled \|\| cleaned \|\| closing \|\| activated\) return;/);
  assert.match(glass, /history\.pushState\(\{ gfMenu: 1 \}/);
  assert.match(css, /\.glass-menu\.gm-quick\{--gm-open-dur:\.25s;--gm-close-dur:\.2s\}/);
  assert.match(css, /gm-row-in/);
  assert.match(css, /--glass-i/);
  assert.match(tx, /tempo: "quick", over: "center"/);
  assert.match(money, /tempo: "quick", over: "center"/);
  assert.match(settings, /tempo: "quick", over: "center"/);
  assert.match(money, /icon: "archive"/);
  assert.match(settings, /icon: "upload"/);
  assert.match(notice, /GlassDropdownMenu/);
});
