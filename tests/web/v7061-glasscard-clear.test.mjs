// v7.0.61: GlassCard clear glass throughout — upstream glass-card.tsx /
// glass-surface.tsx distinction kept separate: surface="clear" is the bare
// face (frost 0, no tone, rim bend/split/light only) for premium overview
// cards; tintAmount="clear" is the frosted face at amount 0 (6px frost,
// eased tone) for secondary cards and grouped lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("web/src/styles.css", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const gc = css.slice(css.indexOf("v7.0.61: GlassCard clear glass throughout"));

test("v7.0.61 single-source version follows package.json", () => {
  assert.match(pkg.version, /^8\.\d+\.\d+$/, "v8.0: package.json is the single version source (8.x)");
  const persist = readFileSync("web/src/persist.js", "utf8");
  assert.match(persist, /Cards are now clear glass/);
});

test("the two clear variants are documented as different faces with their upstream numbers", () => {
  assert.match(gc, /surface="clear" is the bare clear face/);
  assert.match(gc, /frost 0, lift 0, gain 1, curve 0/);
  assert.match(gc, /tintAmount="clear" is the frosted face at amount 0/);
  assert.match(gc, /frost 10px x 0\.6 = 6px/);
  assert.match(gc, /0 16\.5px 36px \.08/);
});

test("bare surface=clear face goes to the premium overview cards at 32px with a sharp middle", () => {
  assert.match(gc, /\.hero\.glass,\.acard\.glass\{[\s\S]*?border-radius:32px/);
  assert.match(gc, /--gc-clear-bg:rgba\(255,255,255,\.15\)/);
  assert.match(gc, /--gc-clear-bg:rgba\(255,255,255,\.07\)/);
  assert.match(gc, /:root\[data-theme=dark\] \.hero\.glass,:root\[data-theme=dark\] \.acard\.glass\{[^}]*background-color:var\(--gc-clear-bg\)/);
  assert.match(gc, /:root\[data-theme=dark\] \.card\.glass,:root\[data-theme=dark\] \.list\.glass[^}]*background-color:var\(--gc-tintclear-bg\)/);
  assert.match(gc, /\.hero\.glass,\.acard\.glass\{[\s\S]*?backdrop-filter:saturate\(185%\) blur\(2px\)/);
});

test("tintAmount=clear frosted face goes to secondary cards and lists at 28px with the 6px frost", () => {
  assert.match(gc, /\.card\.glass,\.list\.glass,\.daygroup,\.empty\.glass,\.tile\.glass,\.qa\.glass,\.chartbox\.card\.glass\{[\s\S]*?border-radius:28px/);
  assert.match(gc, /--gc-tintclear-bg:rgba\(255,255,255,\.34\)/);
  assert.match(gc, /\.chartbox\.card\.glass\{[\s\S]*?backdrop-filter:saturate\(165%\) blur\(6px\)/);
});

test("nested glass stays flat and reduced transparency falls back to solid", () => {
  assert.match(gc, /\.card\.glass \.card\.glass,\.card\.glass \.list\.glass/);
  assert.match(gc, /@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.hero\.glass/);
  assert.match(gc, /background-color:var\(--glass-card-solid\)/);
});

test("no saturated accent colours are introduced by the card layer", () => {
  assert.doesNotMatch(gc, /purple|violet|indigo|#3291FF|#4f5cf0|#8b5cf6|79,\s*92,\s*240|139,\s*92,\s*246/i);
});

test("menus keep their own 7.0.60 material above this layer", () => {
  const menu = css.slice(css.indexOf("v7.0.60: GlassDropdownMenu visible frosted material"), css.indexOf("v7.0.61: GlassCard clear glass throughout"));
  const cardLayer = css.slice(css.indexOf("v7.0.61: GlassCard clear glass throughout"), css.indexOf("v8.0 visual effects governor"));
  const gold = css.slice(css.indexOf("v8.2.7: whole-app ivory/gold rollout"));
  assert.match(menu, /\.glass-menu\{[\s\S]*?blur\(22px\)/);
  assert.doesNotMatch(cardLayer, /\.glass-menu\{/);
  // v8.2.7 intentionally restyles menus only behind the Gold app-theme gate;
  // Normal keeps the 7.0.60 material exactly.
  assert.match(gold, /:root\[data-apptheme="gold"\] \.glass-menu\{/);
  assert.match(gold, /:root\[data-apptheme="gold"\]\[data-theme="dark"\] \.glass-menu\{/);
  assert.doesNotMatch(gold, /(^|\n)\.glass-menu\{/);
});
