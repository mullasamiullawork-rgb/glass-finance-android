// v7.1: cards match the upstream glass-card.tsx reference look in CSS — source tint,
// frost, shadow, dark rim line/outline, tight radial-bend rim band and fixed specular,
// still under the pointer, neutral only, no filter refraction (money-entry lag guard).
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
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {};
  const mods = JSON.parse(readFileSync("web/modules.json", "utf8")).filter((m) => m !== "capacitor-core.js");
  for (const m of mods) w.eval(readFileSync("web/src/" + m, "utf8"));
  return w;
}
function show(w, route) {
  w.location.hash = "#/" + route;
  w.GF.render();
  return w.document.getElementById("view");
}

test("v7.1 rim cards cover every named finance surface", async () => {
  const w = boot(), { GF } = w;
  await new Promise((r) => setTimeout(r, 160));
  GF.store.data.goals = [{ id: "qa_goal", name: "Synthetic goal", target: 100000, deadline: null, contributions: [], color: "#888", icon: "◇", isSample: false }];

  let view = show(w, "home");
  assert.ok(view.querySelector('.hero.glass[aria-label="Total balance"]'), "Total balance hero card");
  assert.ok(view.querySelector(".acard.glass"), "Bank accounts account cards");
  assert.ok(view.querySelector(".list.glass"), "Recent transactions list surface");
  assert.ok(view.querySelector(".card.glass"), "Budget progress card on home");

  view = show(w, "accounts");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".list.glass"), "bank accounts total + list");
  view = show(w, "budget");
  assert.ok(view.querySelector(".card.glass"), "budget progress card");
  view = show(w, "goals");
  assert.ok(view.querySelector(".card.glass.goal-card .goal-kpis"), "financial goals card keeps shrinkable metrics row");
  view = show(w, "savings");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".card.glass"), "savings hero + history cards");
  view = show(w, "investments");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".card.glass"), "investment portfolio surfaces");
  view = show(w, "analytics");
  assert.ok(view.querySelectorAll(".card.glass").length >= 4, "analytics cards");
  view = show(w, "tx");
  assert.ok(view.querySelector(".daygroup"), "recent transactions day groups");
});

test("v7.1 rim uses upstream optics, stays still, neutral, and cheap", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  const start = css.indexOf("v7.1: GlassCard exact-reference rim");
  assert.notEqual(start, -1, "v7.1 rim block present");
  const end = css.indexOf("v7.3: Groww MTF-inspired", start);
  const block = css.slice(start, end < 0 ? undefined : end);
  const code = block.replace(/\/\*[\s\S]*?\*\//g, "");

  // Upstream source values: two-layer shadow, dark rim line/outline.
  assert.match(block, /--glass-card-shadow:0 16\.5px 36px rgba\(0,0,0,\.08\),0 26\.4px 55\.9px rgba\(0,0,0,\.08\)/, "upstream light shadow");
  assert.match(block, /--glass-card-line:rgba\(255,255,255,\.45\)/, "upstream dark rim line");
  assert.match(block, /--glass-card-outline:rgba\(0,0,0,\.17\)/, "upstream dark edge outline");
  // Source frost/tint live in the card material the rim block builds on.
  assert.match(css, /--glass-card-bg:rgba\(255,255,255,\.85\)/, "upstream light tint .85");
  assert.match(css, /--glass-card-bg:rgba\(40,40,40,\.62\)/, "upstream dark tint .62");
  assert.match(css, /backdrop-filter:saturate\(150%\) blur\(var\(--glass-card-blur\)\)/, "source saturate 150% frost");
  assert.match(css, /--glass-card-blur:3px/, "source 3px frost on phones");

  // Tight bend band + fixed specular: the visible rim of the reference, recreated statically.
  assert.match(code, /inset 0 14px 16px -10px rgba\(255,255,255,\.30\)/, "top bend band");
  assert.match(code, /inset 0 -14px 16px -10px rgba\(0,0,0,\.07\)/, "bottom bend shade");
  assert.match(code, /radial-gradient\(120% 90% at 28% -12%,rgba\(255,255,255,\.34\)/, "fixed specular ellipse");
  assert.doesNotMatch(code, /--mx|--my/, "cards stay still under the pointer (no pointer-tracked light)");

  // Cheap on Poco-class hardware: no filter refraction on cards, and the v7 lag fix stands.
  const noBackdrop = code.split("backdrop-filter").join("");
  assert.doesNotMatch(noBackdrop, /(^|[^a-z-])filter\s*:/, "no filter property on cards");
  assert.match(css, /\.sheet button:before,\.sheet button:after[^\n]*filter:none!important/, "sheet displacement filter stays off");
  assert.match(css, /\.amountbox\{contain:paint\}/, "amount box stays paint-contained");

  // Neutral only: no demo backdrop colours, no accent selection colours.
  for (const hex of ["#0a84ff", "#ff6b3d", "#30d158", "#ff375f", "#ffd60a", "#bf5af2"])
    assert.ok(!block.toLowerCase().includes(hex), "demo colour " + hex + " not shipped");
  assert.doesNotMatch(block, /#(?:4f5cf0|8b5cf6|7c87ff|a78bfa)/i, "no accent-tinted card colours");

  // Accessibility fallbacks from the reference behaviour.
  assert.match(code, /prefers-reduced-transparency:reduce\)\{[^}]*--glass-card-solid/s, "solid fallback under reduced transparency");
  assert.match(code, /prefers-reduced-motion:reduce/, "no animation under reduced motion");
});
