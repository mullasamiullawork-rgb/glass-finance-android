// v8.2: no merge-conflict markers anywhere in shipped sources, and the v8.2 features are wired.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const files = ["web/index.template.html", ...readdirSync("web/src").map((f) => "web/src/" + f)];
test("no merge-conflict markers in web sources", () => {
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    assert.doesNotMatch(s, /^(<{7} |>{7} |={7}$)/m, f + " carries a merge-conflict marker");
  }
});
test("styles.css braces and comments balance", () => {
  const s = readFileSync("web/src/styles.css", "utf8");
  assert.equal(s.split("/*").length, s.split("*/").length);
  const noC = s.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal((noC.match(/{/g) || []).length, (noC.match(/}/g) || []).length);
});
test("WebGL2 lens: one shared canvas module, render-on-change, CSS fallback, no reserved GLSL names", () => {
  const m = JSON.parse(readFileSync("web/modules.json", "utf8"));
  assert.ok(m.includes("lens-gl.js") && m.indexOf("lens-gl.js") < m.indexOf("app.js"));
  const js = readFileSync("web/src/lens-gl.js", "utf8");
  assert.match(js, /MutationObserver\(schedule\)/);
  assert.doesNotMatch(js, /requestAnimationFrame\(loop|setInterval/);
  assert.match(js, /webglcontextlost/);
  assert.doesNotMatch(js, /\bvec2 half\b|\bhalf\./, "half is reserved in GLSL ES 3.00");
  const css = readFileSync("web/src/styles.css", "utf8");
  assert.match(css, /:root\[data-lens=css\] \.tabbar \.nav-lens-gl\{display:none!important\}/);
});
test("market keys never live in localStorage or backups", () => {
  const xml = readFileSync("android/app/src/main/res/xml/data_extraction_rules.xml", "utf8");
  assert.equal((xml.match(/exclude domain="sharedpref" path="gf_secure_keys.xml"/g) || []).length, 2);
  assert.match(readFileSync("android/app/src/main/res/xml/backup_rules.xml", "utf8"), /exclude domain="sharedpref" path="gf_secure_keys.xml"/);
  const mk = readFileSync("web/src/market.js", "utf8");
  assert.doesNotMatch(mk, /localStorage\.setItem\([^)]*eodhd/i);
});
