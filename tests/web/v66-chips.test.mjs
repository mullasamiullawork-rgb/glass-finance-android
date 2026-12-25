// v6.6 GlassButton selector chips: source clear/tinted material on every chip/catgrid/seg
// NOTE v6.7: seg selected colours + seg focus ring superseded by neutral palette (see v67 tests); chip/catgrid tinted unchanged.
// group, press glow without scroll-hijack pull, explicit type="button", arrow-key focus.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const app = readFileSync("web/src/app.js", "utf8");
const srcFiles = readdirSync("web/src").filter((f) => f.endsWith(".js"));
const allSrc = srcFiles.map((f) => readFileSync(`web/src/${f}`, "utf8")).join("\n");

test("v6.6 chips: clear-glass material from glass-button.tsx fallback (light white/60, dark white/10)", () => {
  assert.match(css, /v6\.6: GlassButton selector chips/);
  assert.match(css, /glass-button\.tsx/);
  assert.match(css, /\.chip\{position:relative[^}]*min-height:44px;padding:0 20px/); // v6.1 rule, >=44px target
  assert.match(css, /rgba\(255,255,255,\.60\)/); // light clear (source fallback)
  assert.match(css, /:root\[data-theme=dark\] \.chip\{background-color:rgba\(255,255,255,\.10\)/);
  assert.match(css, /\.chip\{-webkit-backdrop-filter:var\(--blur\);backdrop-filter:var\(--blur\)/); // v6.6 frost
  assert.match(css, /inset 0 1px 1px var\(--rim-top\)/); // rim light / reflection edge
  assert.match(css, /\.chip:disabled\{opacity:\.4/); // source disabled opacity
  assert.match(css, /\.chip\[aria-disabled=true\]\{cursor:not-allowed\}/);
});

test("v6.6 chips: selected state is tinted accent glass, white text, inset ring — no layout shift", () => {
  assert.match(css, /\.chip\[aria-pressed=true\]\{background-color:rgba\(37,99,235,\.88\);background-image:linear-gradient\(135deg,rgba\(37,99,235,\.88\),rgba\(100,116,139,\.88\)\)/);
  assert.match(css, /inset 0 0 0 1px rgba\(255,255,255,\.35\)/);
  assert.doesNotMatch(css, /v6\.6:[\s\S]*?\.chip\[aria-pressed=true\]\{[^}]*!important/); // inline colour chips keep their colour
});

test("v6.6 catgrid tinted state kept; seg selected state superseded by the v6.7 neutral palette", () => {
  assert.match(css, /\.catgrid button\{position:relative[^}]*background-color:rgba\(255,255,255,\.60\)/);
  assert.match(css, /\.catgrid button\[aria-pressed=true\]\{[^}]*border-color:var\(--accent\)/);
  assert.match(css, /\.catgrid button\[aria-pressed=true\]\{[^}]*inset 0 0 0 1px var\(--accent\)/);
  assert.match(css, /v6\.11: tab selection is static, neutral frosted glass/); // tab selection is now instant and static
  assert.match(css, /\.seg button\[aria-pressed=true\]\{background-color:rgba\(255,255,255,\.85\)/);
  assert.match(css, /\.seg\.type button\[aria-pressed=true\]\[data-v=income\][^{]*\{color:#14161a\}/);
  assert.match(css, /:root\[data-theme=dark\] \.seg\.type button\[aria-pressed=true\]\[data-v=transfer\][^{]*\{color:#ffffff\}/);
});

test("v6.6 press behaviour: source grow (chip 1.08, catgrid 1.05), hover 1.04, focus rings (neutral for seg since v6.7)", () => {
  assert.match(css, /\.btn:active,\.chip:active[^}]*transform:scale\(1\.08\)/); // v6.1 keyframe kept
  assert.match(css, /cubic-bezier\(\.34,1\.56,\.64,1\)/); // springy overshoot
  assert.match(css, /\.catgrid button:active\{transform:scale\(1\.05\)\}/);
  assert.match(css, /@media \(hover:hover\) and \(pointer:fine\)\{[^}]*\.catgrid button:hover\{transform:scale\(1\.04\)\}/);
  assert.match(css, /\.catgrid button:focus-visible,\.seg button:focus-visible\{outline:2px solid #3291FF;outline-offset:2px\}/); // v6.6 grouped rule (catgrid keeps it)
  assert.match(css, /\.seg button:focus-visible\{outline:2px solid #404040;outline-offset:2px\}/); // v6.7 neutral ring wins for seg/tab controls (later in file)
  assert.match(css, /\.chip\[aria-disabled=true\]:active\{transform:none\}/);
});

test("v6.6 scroll safety: chips.scroll scrolls inside its container with press headroom", () => {
  assert.match(css, /\.chips\.scroll\{padding:8px 16px;overscroll-behavior-x:contain\}/);
  assert.match(css, /\.seg button\{min-height:44px\}/);
});

test("v6.6 reduced motion/transparency fallbacks", () => {
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{[\s\S]*?\.chip:active,\.chip:hover,\.catgrid button:active,\.catgrid button:hover,\.seg button:active\{transform:none\}/);
  assert.match(css, /@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.chip,\.catgrid button\{-webkit-backdrop-filter:none;backdrop-filter:none;background-color:var\(--glass-2\)/);
  assert.match(css, /\.chip\[aria-pressed=true\]\{background-color:rgba\(37,99,235,\.96\)/);
});

test("v6.6 every selector chip button is type=button (never submits), aria-pressed wiring kept", () => {
  assert.doesNotMatch(allSrc, /<button class="chip"/);
  assert.doesNotMatch(allSrc, /<button data-(v|act|k|cat|sort)=/);
  const chipTypeCount = (allSrc.match(/<button type="button" class="chip"/g) || []).length;
  assert.ok(chipTypeCount >= 30, `expected >=30 typed chip templates, got ${chipTypeCount}`); // 31 templates render every chip group
  const sheet = readFileSync("web/src/sheet-add.js", "utf8");
  assert.match(sheet, /aria-pressed="\$\{s\[key\] === a\.id\}"/); // account preselect
  assert.match(sheet, /aria-pressed="\$\{s\.paymentMethod === p\}"/); // payment preselect
  assert.match(sheet, /aria-pressed="\$\{s\.categoryId === c\.id\}"/); // category preselect
  assert.match(sheet, /data-day=.*aria-pressed/); // Today/Yesterday
});

test("v6.6 inline colour chips keep their inline background (selection shows as ring)", () => {
  const money = readFileSync("web/src/screens-money.js", "utf8");
  assert.match(money, /id="ac-color"/);
  assert.match(money, /style="width:44px;background:\$\{c\}"/);
});

test("v6.6+v7 app.js: press glow reaches chips/catgrid/seg/group items, pull stays on .btn/.fab only", () => {
  assert.match(app, /closest\("\.btn,\.fab,\.chip,\.iconbtn,\.glass-bgroup-item,\.catgrid button,\.seg button/);
  assert.match(app, /const pullable = !!el\.closest\("\.btn,\.fab"\)/);
  assert.match(app, /!buttonMotion\.pullable/);
  assert.match(app, /v6\.6: arrow keys move focus/);
  assert.match(app, /ArrowRight/);
  assert.match(app, /all\[j\]\.focus\(\)/);
});

test("v6.6 arrow keys move focus within chip groups without activating (jsdom boot)", async () => {
  const { JSDOM } = await import("jsdom");
  const html = readFileSync("web/index.template.html", "utf8").replace("<!--SCRIPTS-->", "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, "crypto", { value: globalThis.crypto, configurable: true });
  w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  await new Promise((r) => setTimeout(r, 80));
  const wrap = w.document.createElement("div");
  wrap.className = "chips";
  wrap.innerHTML = `<button type="button" class="chip" data-v="a" aria-pressed="true">A</button><button type="button" class="chip" data-v="b" aria-pressed="false">B</button><button type="button" class="chip" data-v="c" aria-pressed="false">C</button>`;
  w.document.body.appendChild(wrap);
  const chips = [...wrap.querySelectorAll(".chip")];
  chips[0].focus();
  chips[0].dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  assert.equal(w.document.activeElement, chips[1]);
  chips[1].dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
  assert.equal(w.document.activeElement, chips[2]);
  chips[2].dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
  assert.equal(w.document.activeElement, chips[1]);
  // focus-only: selection attributes untouched by arrow movement
  assert.equal(chips[0].getAttribute("aria-pressed"), "true");
  assert.equal(chips[1].getAttribute("aria-pressed"), "false");
});

test("v6.6 edit path: Quick-add wrapper passes {id} through so Edit preselects saved chips", () => {
  const v4 = readFileSync("web/src/screens-v4.js", "utf8");
  assert.match(v4, /opts\.type \|\| opts\.id/);
});
