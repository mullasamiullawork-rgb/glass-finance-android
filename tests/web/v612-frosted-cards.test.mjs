// v6.12: all existing finance summary surfaces use a neutral, low-cost frosted-card material.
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

test("glass-card surfaces cover every existing requested financial area", async () => {
  const w = boot(), { GF } = w;
  await new Promise((r) => setTimeout(r, 160));
  GF.store.data.goals = [{ id: "qa_goal", name: "Synthetic goal", target: 100000, deadline: null, contributions: [], color: "#888", icon: "◇", isSample: false }];

  let view = show(w, "home");
  assert.ok(view.querySelector('.hero.glass[aria-label="Total balance"]'), "total balance has a frosted hero card");
  assert.match(view.querySelector(".kpis").textContent, /Income[\s\S]*Expense[\s\S]*Saved/, "income, expenses and savings live in the summary card's inset panes");
  assert.ok(view.querySelector(".acard.glass"), "bank accounts use frosted account cards");
  assert.ok(view.querySelector(".list.glass"), "recent transactions use one frosted list surface");
  assert.ok(view.querySelector(".card.glass"), "budget progress has a frosted card surface");

  view = show(w, "accounts");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".list.glass"), "account total and bank-account list are frosted");
  view = show(w, "budget");
  assert.ok(view.querySelector(".card.glass"), "budget progress/details have a frosted card");
  view = show(w, "goals");
  assert.ok(view.querySelector(".card.glass.goal-card .goal-kpis"), "financial goals use the frosted card with shrinkable summary details");
  view = show(w, "savings");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".card.glass"), "savings totals and history use frosted cards");
  view = show(w, "investments");
  assert.ok(view.querySelector(".hero.glass") && view.querySelector(".card.glass"), "investment portfolio has frosted surfaces");
  view = show(w, "analytics");
  assert.ok(view.querySelectorAll(".card.glass").length >= 4, "analytics summaries and charts use frosted cards");
  view = show(w, "tx");
  assert.ok(view.querySelector(".daygroup"), "transaction day groups retain the frosted card surface");
});

test("frosted cards stay neutral and light enough for phone scrolling", () => {
  const css = readFileSync("web/src/styles.css", "utf8"), start = css.indexOf("v6.12: Frosted Glass Cards");
  assert.notEqual(start, -1);
  const block = css.slice(start);
  assert.match(block, /--glass-card-bg:rgba\(255,255,255,\.85\)/);
  assert.match(block, /--glass-card-bg:rgba\(40,40,40,\.62\)/);
  assert.match(block, /--glass-card-blur:3px/);
  assert.match(block, /prefers-reduced-transparency/);
  assert.match(block, /inset 0 1px 1px var\(--glass-card-line\)/);
  assert.match(block, /--glass-card-shadow:0 16px 36px/);
  assert.doesNotMatch(block, /var\(--accent(?:-2)?\)|#(?:4f5cf0|8b5cf6|7c87ff|a78bfa)|79,\s*92,\s*240|139,\s*92,\s*246/i, "the card layer has no accent-tinted glows");
  assert.match(block, /\.hero:before,\.hero:after\{display:none/);
  assert.match(block, /\.hero \.big[^\n]*color:var\(--text\)/);
  assert.match(block, /\.tabbar a\[aria-current="page"\][^\n]*background-image:none/);
  assert.match(block, /\.seg-tabs button:before,\.seg-tabs button:after\{display:none/);
  assert.doesNotMatch(block, /seg-lens-pill|moving lens/i);
  assert.match(block, /\.goal-card \.goal-kpis\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/, "goal summary values get a full-width row on phones");
});
