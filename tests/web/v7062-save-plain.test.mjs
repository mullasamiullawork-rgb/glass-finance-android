// v7.0.62: Save buttons are plain centred text only — the leading tick/check
// icon Samiulla flagged on his Poco screenshot (Add transaction "✓ Save",
// 25 Dec) is gone from every Save-labelled primary button. Tap-to-save and
// the glassAction pending/success label swaps are unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const glass = readFileSync("web/src/glass.js", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const persist = readFileSync("web/src/persist.js", "utf8");

test("v7.0.62 single-source version follows package.json (code 30062 by derivation)", () => {
  assert.match(pkg.version, /^8\.\d+\.\d+$/, "v8.0: package.json is the single version source (8.x)");
});

test("Save-labelled buttons return no leading icon before the check mapping", () => {
  const plain = glass.indexOf('if (low.startsWith("save")) return null;');
  const check = glass.indexOf('return "check"');
  assert.ok(plain > 0, "plain-Save early return present");
  assert.ok(check > plain, "plain-Save rule runs before any check icon mapping");
  assert.doesNotMatch(glass, /low\.startsWith\("save"\)[^\n]*return "check"/);
});

test("What's new announces the plain Save button", () => {
  assert.match(persist, /Save is plain text now/);
});
