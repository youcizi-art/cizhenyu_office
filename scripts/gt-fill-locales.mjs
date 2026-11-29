/**
 * Fill remaining English leftovers via @vitalets/google-translate-api (temp install).
 * Usage:
 *   node scripts/gt-fill-locales.mjs --locales=da,fi,no,el
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const translateModPath = path.resolve(
  ".tmp-translate/node_modules/@vitalets/google-translate-api/dist/cjs/index.js",
);
const { translate } = require(translateModPath);

const dir = path.resolve("messages");
const localesArg = process.argv.find((a) => a.startsWith("--locales="));
const only = localesArg
  ? localesArg.replace("--locales=", "").split(",").filter(Boolean)
  : null;

const LANG = {
  am: "am",
  ar: "ar",
  bg: "bg",
  bn: "bn",
  ca: "ca",
  cs: "cs",
  da: "da",
  de: "de",
  el: "el",
  es: "es",
  "es-419": "es",
  et: "et",
  fa: "fa",
  fi: "fi",
  fil: "tl",
  fr: "fr",
  gu: "gu",
  he: "he",
  hi: "hi",
  hr: "hr",
  hu: "hu",
  id: "id",
  it: "it",
  ja: "ja",
  kn: "kn",
  ko: "ko",
  lt: "lt",
  lv: "lv",
  ml: "ml",
  mr: "mr",
  ms: "ms",
  nl: "nl",
  no: "no",
  pl: "pl",
  "pt-BR": "pt",
  "pt-PT": "pt",
  ro: "ro",
  ru: "ru",
  sk: "sk",
  sl: "sl",
  sr: "sr",
  sv: "sv",
  sw: "sw",
  ta: "ta",
  te: "te",
  th: "th",
  tr: "tr",
  uk: "uk",
  vi: "vi",
};

function readJson(file) {
  let raw = fs.readFileSync(file, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  return JSON.parse(raw);
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}
function flatten(obj, prefix = "", acc = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, p, acc);
    else acc[p] = v;
  }
  return acc;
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
function clone(x) {
  return JSON.parse(JSON.stringify(x));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const en = readJson(path.join(dir, "en.json"));
const enFlat = flatten(en);
if (Object.keys(enFlat).length < 100) {
  console.error("en.json truncated; abort");
  process.exit(1);
}

const locales = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && f !== "en.json" && f !== "zh-CN.json" && f !== "zh-TW.json")
  .map((f) => f.replace(/\.json$/, ""))
  .filter((c) => (only ? only.includes(c) : true))
  .filter((c) => LANG[c]);

for (const locale of locales) {
  const file = path.join(dir, `${locale}.json`);
  const messages = clone(readJson(file));
  const flat = flatten(messages);
  const todo = Object.entries(enFlat).filter(([k, v]) => flat[k] === undefined || flat[k] === v);
  console.log(`${locale}: ${todo.length} keys`);
  let filled = 0;
  for (let i = 0; i < todo.length; i++) {
    const [k, enVal] = todo[i];
    try {
      const res = await translate(enVal, { to: LANG[locale] });
      const text = res?.text || enVal;
      if (text && text !== enVal) {
        setPath(messages, k, text);
        filled += 1;
      }
    } catch (err) {
      console.warn(`  fail ${locale} ${k}: ${err.message}`);
      await sleep(1500);
    }
    if ((i + 1) % 15 === 0) {
      writeJson(file, messages);
      console.log(`  ${locale}: ${i + 1}/${todo.length} filled ${filled}`);
      await sleep(400);
    } else {
      await sleep(120);
    }
  }
  writeJson(file, messages);
  console.log(`${locale}: done filled ${filled}`);
}
console.log("all done");
