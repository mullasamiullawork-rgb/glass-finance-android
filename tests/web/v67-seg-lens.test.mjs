// v6.7: original animated Liquid Glass segmented lens on the Bills status tabs and the
// Analytics range selector (adapted from glass-tabs.tsx/glass-lens.tsx springs), and the
// colour-neutral frosted palette applied to every tab/segmented control (main nav lens
// included). Standalone selector chips keep their v6.6 tinted selected state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const app = readFileSync("web/src/app.js", "utf8");
const bills = readFileSync("web/src/screens-bills.js", "utf8");
const analytics = readFileSync("web/src/screens-analytics.js", "utf8");
const v67 = css.slice(css.indexOf("v6.7: Segmented Glass Tabs lens"));
assert.ok(v67.length > 1000, "v6.7 CSS section present");

test("v6.7 placements: one travelling-lens pill on Bills + Analytics, stored values preserved", () => {
  assert.match(bills, /class="seg seg-lens" data-seg-lens="bills" role="group" aria-label="Bill status"/);
  assert.match(bills, /<span class="seg-lens-pill" aria-hidden="true"><\/span>/);
  assert.match(bills, /data-act="billTab" data-v="\$\{k\}" aria-pressed="\$\{tab === k\}"/);
  assert.match(bills, /by\[k\]\.length \? ` \(\$\{by\[k\]\.length\}\)`/); // dynamic (n) counts kept
  assert.match(analytics, /class="seg seg-lens" data-seg-lens="analytics" role="group" aria-label="Range"/);
  assert.match(analytics, /<span class="seg-lens-pill" aria-hidden="true"><\/span>/);
  assert.match(analytics, /data-act="anKind" data-k="\$\{k\}" aria-pressed="\$\{a\.kind === k\}"/);
  assert.match(analytics, /\["week", "Week"\], \["month", "Month"\], \["3m", "3M"\], \["6m", "6M"\], \["year", "Year"\], \["custom", "Custom"\]/);
  // every other .seg group keeps its markup (palette-only change, no lens behaviour)
  for (const f of ["screens-settings.js", "screens-tx.js", "screens-extra.js", "screens-v5.js", "sheet-add.js"]) {
    assert.doesNotMatch(readFileSync("web/src/" + f, "utf8"), /seg-lens/, f + " must not gain a lens");
  }
});

test("v6.7 lens engine: upstream springs/swell/hold, state carried across re-renders", () => {
  const zone = app.slice(app.indexOf("function segLens()"));
  assert.match(zone, /slide: \{ omega: 18, zeta: 0\.85 \}/); // v6.9 faster slide spring
  assert.match(zone, /press: \{ omega: 20, zeta: 0\.7 \}/); // v6.9 press spring
  assert.match(zone, /drag: \{ omega: 40, zeta: 0\.999 \}/);
  assert.match(zone, /TRAVEL_W = 0\.12, TRAVEL_H = 0\.35, HOLD_MS = 100, GRACE_MS = 80/);
  assert.match(zone, /trackOf\(key\)/); // pill re-queried after each GF.render rebuild
  assert.match(zone, /GF\.hooks\.afterRender\.push\(\(\) => syncAll\(true\)\)/);
  assert.match(zone, /byKey/); // keyboard picks snap
  assert.match(zone, /closest\("\.seg-lens button"\)/); // pointer + keyboard delegation
  assert.match(app, /if \(b\.closest\("\.seg-lens"\)\) return;/); // v6.6 focus-only handler skips lens groups
});

test("v6.7 neutral palette: frosted-white track/lens, dark labels light mode, white labels dark", () => {
  assert.match(v67, /\.seg\{background-color:rgba\(28,30,36,\.06\)/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg\{background-color:rgba\(255,255,255,\.07\)/);
  assert.match(v67, /\.seg button\[aria-pressed=true\]\{background-color:rgba\(255,255,255,\.85\)[^}]*color:#14161a/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg button\[aria-pressed=true\]\{[^}]*color:#ffffff/);
  assert.match(v67, /\.seg-lens-pill\{[^}]*background-color:rgba\(255,255,255,\.82\)[^}]*backdrop-filter:saturate\(160%\) blur\(12px\)/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg-lens-pill\{[^}]*rgba\(255,255,255,\.26\)/);
  assert.match(v67, /\.seg-lens button\[aria-pressed=true\]\{background-color:transparent[^}]*color:#14161a/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg-lens button\[aria-pressed=true\]\{color:#ffffff\}/);
  assert.match(v67, /\.seg-lens\[data-glass-traveling\] button\[aria-pressed=true\]\{color:#707070;opacity:\.78\}/);
  assert.match(v67, /\.seg-lens button\.seg-under-lens\{color:#14161a\}/);
  // main navigation lens + selected labels neutral too (motion untouched)
  assert.match(v67, /\.tab-pill\{background-color:rgba\(255,255,255,\.82\)/);
  assert.match(v67, /:root\[data-theme=dark\] \.tab-pill\{[^}]*rgba\(255,255,255,\.26\)/);
  assert.match(v67, /\.tabbar a\[aria-current=page\]\{color:#14161a\}/);
  assert.match(v67, /:root\[data-theme=dark\] \.tabbar a\[aria-current=page\]\{color:#ffffff\}/);
  assert.match(v67, /\.tabbar a\.tab-under-lens\{color:#14161a\}/);
  // neutral focus rings for tab controls (chips/catgrid keep the v6.6 ring)
  assert.match(v67, /\.seg button:focus-visible\{outline:2px solid #404040;outline-offset:2px\}/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg button:focus-visible\{outline-color:#e5e5e5\}/);
  assert.match(v67, /\.tabbar a:focus-visible\{outline:2px solid #404040;outline-offset:-2px\}/);
  assert.match(css, /\.seg button\{min-height:44px\}/); // >=44px tap targets kept (v6.6 rule)
});

test("v6.7 no coloured selection paint anywhere in the new tab CSS section", () => {
  assert.doesNotMatch(v67, /purple|violet|indigo|#3291FF|79,\s*92,\s*240|139,\s*92,\s*246|var\(--accent|var\(--lens/i);
});

test("v6.7 reduced transparency/motion solids + 360px fitting for the six-segment track", () => {
  assert.match(v67, /@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.seg-lens-pill\{[^}]*background-color:#ffffff;background-image:none/);
  assert.match(v67, /:root\[data-theme=dark\] \.seg-lens-pill\{background-color:#565861;background-image:none\}/);
  assert.match(v67, /@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.tab-pill\{[^}]*background-color:#ffffff;background-image:none/);
  assert.match(v67, /@media \(prefers-reduced-motion:reduce\)\{[\s\S]*?\.seg-lens-pill\{will-change:auto\}/);
  assert.match(v67, /\.seg-lens button\{position:relative;z-index:1;flex:1 1 auto;min-width:0/);
  assert.match(v67, /\.seg-lens button:active\{transform:none\}/);
  assert.match(v67, /@media \(max-width:360px\)\{\.seg-lens button\{font-size:11\.5px/);
});

test("v6.7 preserved logic wiring: Custom picker, analytics periods, bills buckets", () => {
  assert.match(analytics, /id="an-from"/);
  assert.match(analytics, /id="an-to"/);
  assert.match(analytics, /GF\.an\.from = f\.value; GF\.an\.to = t\.value; GF\.render\(\)/);
  assert.match(analytics, /GF\.acts\.anKind = \(el\) => \{ GF\.an\.kind = el\.dataset\.k;/);
  assert.match(bills, /const by = \{ upcoming: \[\], due: \[\], overdue: \[\], paid: \[\] \}/);
  assert.match(bills, /GF\.acts\.billTab = \(el\) => \{ tab = el\.dataset\.v;/);
});

test("v6.7 behaviour (jsdom boot): periods + Custom, bills tabs, arrow keys select and keep focus", async () => {
  const { JSDOM } = await import("jsdom");
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await new Promise((r) => setTimeout(r, 150));
  const GF = w.GF;
  assert.ok(GF, "GF booted");
  // Analytics: Year selects, Custom opens the existing picker
  w.location.hash = "#/analytics"; GF.render();
  await new Promise((r) => setTimeout(r, 60));
  let seg = w.document.querySelector('[data-seg-lens="analytics"]');
  assert.ok(seg, "analytics seg-lens track present");
  assert.ok(seg.querySelector(".seg-lens-pill"), "analytics lens pill present");
  seg.querySelector('button[data-k="year"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(GF.an.kind, "year");
  seg = w.document.querySelector('[data-seg-lens="analytics"]');
  assert.equal(seg.querySelector('button[data-k="year"]').getAttribute("aria-pressed"), "true");
  seg.querySelector('button[data-k="custom"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(GF.an.kind, "custom");
  assert.ok(w.document.querySelector("#an-from") && w.document.querySelector("#an-to"), "custom date picker opens");
  // Keyboard: ArrowRight from Week selects Month and focus lands on the new selected button
  seg = w.document.querySelector('[data-seg-lens="analytics"]');
  const week = seg.querySelector('button[data-k="week"]');
  week.focus();
  week.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(GF.an.kind, "month");
  seg = w.document.querySelector('[data-seg-lens="analytics"]');
  const month = seg.querySelector('button[data-k="month"]');
  assert.equal(month.getAttribute("aria-pressed"), "true");
  assert.equal(w.document.activeElement, month);
  // Bills: Paid tab selects exactly once
  w.location.hash = "#/bills"; GF.render();
  await new Promise((r) => setTimeout(r, 60));
  seg = w.document.querySelector('[data-seg-lens="bills"]');
  assert.ok(seg, "bills seg-lens track present");
  assert.ok(seg.querySelector(".seg-lens-pill"), "bills lens pill present");
  seg.querySelector('button[data-v="paid"]').click();
  await new Promise((r) => setTimeout(r, 30));
  seg = w.document.querySelector('[data-seg-lens="bills"]');
  assert.equal(seg.querySelector('button[data-v="paid"]').getAttribute("aria-pressed"), "true");
  assert.equal(seg.querySelector('button[data-v="upcoming"]').getAttribute("aria-pressed"), "false");
});
