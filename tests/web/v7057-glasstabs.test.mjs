import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const glass = readFileSync("web/src/glass.js", "utf8");
const css = readFileSync("web/src/styles.css", "utf8");
const an = readFileSync("web/src/screens-analytics.js", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

test("v7.0.57 GlassTabs springs and drag laws ported from upstream", () => {
  assert.equal(pkg.version, "7.0.57");
  assert.match(glass, /SLIDE: \{ omega: 14, zeta: 0\.75 \}/);
  assert.match(glass, /DRAG: \{ omega: 40, zeta: 0\.999 \}/);
  assert.match(glass, /PRESS: \{ omega: 16, zeta: 0\.6 \}/);
  assert.match(glass, /TRAVEL_W: 0\.12, TRAVEL_H: 0\.35, HOLD: 100/);
  assert.match(glass, /NARROW: "\(max-width: 359px\)"/);
  assert.match(glass, /function enhanceTabs\(scope\)/);
  assert.match(glass, /gtab-lens/);
  assert.match(glass, /attributeFilter: \["aria-pressed"\]/);
});

test("v7.0.57 lens CSS is neutral frosted white, responsive and idle-safe", () => {
  assert.match(css, /\.gtab-lens\{position:absolute/);
  assert.match(css, /\.seg\.gtabs\[data-size=sm\]>button\{font-size:11\.5px/);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{\.gtab-lens\{background:#ffffff/);
  assert.doesNotMatch(css.split("v7.0.57 GlassTabs")[1] || "", /#3291FF|purple|violet|indigo/i);
});

test("v7.0.57 GlassCounter rolls real analytics totals only", () => {
  assert.match(glass, /stepDur: 130, stagger: 90/);
  assert.match(glass, /cubic-bezier\(0\.35,-0\.02,0\.43,1\)/);
  assert.match(an, /data-gv="\$\{cur\.income\}" data-gk="an-income" data-gfmt="inc"/);
  assert.match(an, /data-gv="\$\{cur\.expense\}" data-gk="an-expense" data-gfmt="exp"/);
  assert.match(an, /data-gv="\$\{cur\.savings\}" data-gk="an-savings"/);
});
