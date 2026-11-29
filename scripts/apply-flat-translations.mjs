/**
 * Merge a flat dotted-key translation map into a nested locale JSON.
 * Usage: node scripts/apply-flat-translations.mjs <locale> <flat.json>
 */
import fs from "node:fs";
import path from "node:path";

const locale = process.argv[2];
const flatPath = process.argv[3];
if (!locale || !flatPath) {
  console.error("Usage: node scripts/apply-flat-translations.mjs <locale> <flat.json>");
  process.exit(1);
}

function setPath(obj, dotted, value) {
  const parts = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

const file = path.resolve("messages", `${locale}.json`);
const messages = JSON.parse(fs.readFileSync(file, "utf8"));
const flat = JSON.parse(fs.readFileSync(flatPath, "utf8"));
let n = 0;
for (const [k, v] of Object.entries(flat)) {
  if (typeof v !== "string") continue;
  if (k.includes(".")) setPath(messages, k, v);
  else messages[k] = v;
  n++;
}
fs.writeFileSync(file, JSON.stringify(messages, null, 2) + "\n", "utf8");
console.log(`applied ${n} keys to ${locale}.json`);
