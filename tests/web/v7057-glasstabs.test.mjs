import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const glass = readFileSync("web/src/glass.js", "utf8");
const css = readFileSync("web/src/styles.css", "utf8");
const an = readFileSync("web/src/screens-analytics.js", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

test("posted-code GlassTabs constants: lens 240/26/0.8, drum 180/22/0.9, scale 1.05", () => {
  assert.equal(pkg.version, "7.0.58");
  assert.match(glass, /STIFFNESS: 240, DAMPING: 26, MASS: 0\.8/);
  assert.match(glass, /DRUM_STIFFNESS: 180, DRUM_DAMPING: 22, DRUM_MASS: 0\.9/);
  assert.match(glass, /PRESS_SCALE: 1\.05, MOVE_PX: 4/);
  assert.match(glass, /Math\.round\(clampedX \/ w\)/);
  assert.match(glass, /function enhanceTabs\(scope\)/);
  assert.match(glass, /NARROW: "\(max-width: 359px\)"/);
});

test("posted-code lens/track colours, equal-width tabs, small size", () => {
  assert.match(css, /\.seg\.gtabs>button\{[^}]*flex:1 1 0;min-width:0/);
  assert.match(css, /rgba\(255,255,255,0\.92\)/);
  assert.match(css, /rgba\(82,82,82,0\.85\)/);
  assert.match(css, /\.seg\.gtabs\[data-size=sm\]>button\{font-size:12px;padding:8px 4px/);
  assert.doesNotMatch(css.split("v7.0.58 GlassTabs")[1] || "", /#3291FF|purple|violet|indigo/i);
});

test("GlassCounter uses real analytics INR values, ends exact", () => {
  assert.match(glass, /translateY\(\$\{\(-c2\.sp\.x \* 1\.1\)/);
  assert.match(an, /data-gv="\$\{cur\.income\}" data-gk="an-income" data-gfmt="inc"/);
  assert.match(an, /data-gv="\$\{cur\.expense\}" data-gk="an-expense" data-gfmt="exp"/);
  assert.match(an, /data-gv="\$\{cur\.savings\}" data-gk="an-savings"/);
});
