/** Export keys still equal to English for a locale into scripts/_leftovers/<locale>.json */
import fs from "node:fs";
import path from "node:path";

const locale = process.argv[2];
if (!locale) {
  console.error("Usage: node scripts/export-en-leftovers.mjs <locale>");
  process.exit(1);
}

function flatten(obj, prefix = "", acc = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, p, acc);
    else acc[p] = v;
  }
  return acc;
}

const en = flatten(JSON.parse(fs.readFileSync("messages/en.json", "utf8")));
const loc = flatten(JSON.parse(fs.readFileSync(`messages/${locale}.json`, "utf8")));
const leftovers = {};
for (const [k, v] of Object.entries(en)) {
  if (loc[k] === undefined || loc[k] === v) leftovers[k] = v;
}
const outDir = path.resolve("scripts/_leftovers");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${locale}.json`);
fs.writeFileSync(out, JSON.stringify(leftovers, null, 2) + "\n");
console.log(`wrote ${Object.keys(leftovers).length} keys -> ${out}`);
