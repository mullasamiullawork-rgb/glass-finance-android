// Fails (exit 1) if any purple/violet colour literal remains in the web UI sources.
// Purple = hue 255°–335° with saturation ≥ 0.18 and lightness between 0.08 and 0.97 (greys and near-whites pass).
import { readFileSync, readdirSync } from "node:fs";
const files = ["web/index.template.html", ...readdirSync("web/src").filter((f) => /\.(css|js)$/.test(f)).map((f) => "web/src/" + f)];
const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn; const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
export const isPurple = (r, g, b) => { const [h, s, l] = hsl(r, g, b); return h >= 238 && h <= 335 && s >= 0.18 && l > 0.08 && l < 0.97; };
export function audit() {
  const hits = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    src.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
        let h = m[1]; if (h.length === 3) h = h.split("").map((c) => c + c).join("");
        const [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16));
        if (isPurple(r, g, b)) hits.push(`${f}:${i + 1}: ${m[0]}`);
      }
      for (const m of line.matchAll(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/g)) if (isPurple(+m[1], +m[2], +m[3])) hits.push(`${f}:${i + 1}: ${m[0]}`);
      if (!/(brands|bse-codes)\.js$/.test(f) && /\b(purple|violet|indigo|magenta|fuchsia|lavender)\b/i.test(line) && !/no[- ]purple|not purple|mapped to neutral/i.test(line)) hits.push(`${f}:${i + 1}: named colour word`);
    });
  }
  return hits;
}
if (import.meta.url === `file://${process.argv[1]}`) { const h = audit(); console.log(h.join("\n") || "no purple"); console.log(h.length, "hits"); process.exit(h.length ? 1 : 0); }
