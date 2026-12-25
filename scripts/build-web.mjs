// Builds www/ from web/: copies sources and writes index.html with every module in load order.
import { mkdirSync, rmSync, cpSync, writeFileSync, readFileSync } from "node:fs";
const order = JSON.parse(readFileSync("web/modules.json", "utf8"));
rmSync("www", { recursive: true, force: true });
mkdirSync("www", { recursive: true });
cpSync("web/src", "www/src", { recursive: true });
cpSync("web/assets", "www/assets", { recursive: true });
const tpl = readFileSync("web/index.template.html", "utf8");
const scripts = order.map((f) => `    <script src="src/${f}"></script>`).join("\n");
// Single source of truth for the user-visible app version: package.json.
// Injected before every module so web/src/store.js can read window.GF_BUILD_VERSION.
const pkgVersion = JSON.parse(readFileSync("package.json", "utf8")).version;
const versionScript = `    <script>window.GF_BUILD_VERSION = ${JSON.stringify(pkgVersion)};</script>`;
writeFileSync("www/index.html", tpl.replace("<!--SCRIPTS-->", versionScript + "\n" + scripts));
console.log("Built www/ with", order.length, "modules");
