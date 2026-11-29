import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OpenCC = require(
  path.resolve(".tmp-opencc/node_modules/opencc-js"),
);

const converter = OpenCC.Converter({ from: "cn", to: "tw" });
const dir = path.resolve("messages");

function readJson(file) {
  let raw = fs.readFileSync(file, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  return JSON.parse(raw);
}

function convertValue(value) {
  if (typeof value === "string") return converter(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = convertValue(v);
    return out;
  }
  return value;
}

const zhCN = readJson(path.join(dir, "zh-CN.json"));
const existing = readJson(path.join(dir, "zh-TW.json"));
const en = readJson(path.join(dir, "en.json"));

// Start from zh-CN converted to Traditional
const tw = convertValue(zhCN);

// Keep any existing zh-TW translations that differ from both EN and converted CN
// (rare manual tweaks) — prefer converted CN as source of truth for coverage.
function flatten(obj, prefix = "", acc = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, p, acc);
    else acc[p] = v;
  }
  return acc;
}

const enFlat = flatten(en);
const existingFlat = flatten(existing);
const twFlat = flatten(tw);
let kept = 0;
for (const [k, v] of Object.entries(existingFlat)) {
  if (typeof v !== "string") continue;
  if (v !== enFlat[k] && v !== twFlat[k] && /[\u4e00-\u9fff]/.test(v)) {
    // keep specialized existing traditional phrasing
    const parts = k.split(".");
    let cur = tw;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = v;
    kept += 1;
  }
}

fs.writeFileSync(
  path.join(dir, "zh-TW.json"),
  JSON.stringify(tw, null, 2) + "\n",
  "utf8",
);
console.log(
  "zh-TW rebuilt from zh-CN via OpenCC; preserved specialized keys:",
  kept,
  "LoginTitle:",
  tw.Enterprise?.Auth?.LoginTitle,
);
