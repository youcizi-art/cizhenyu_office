/**
 * Slow, resumable Google Translate filler for locale leftovers.
 * Skips keys already translated. Safe to re-run.
 *
 * Usage:
 *   node scripts/gt-fill-locales-resume.mjs
 *   node scripts/gt-fill-locales-resume.mjs --locales=fr,es,ru
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { translate } = require(
  path.resolve(
    ".tmp-translate/node_modules/@vitalets/google-translate-api/dist/cjs/index.js",
  ),
);

const dir = path.resolve("messages");
const localesArg = process.argv.find((a) => a.startsWith("--locales="));
const only = localesArg
  ? localesArg.replace("--locales=", "").split(",").filter(Boolean)
  : null;

const LANG = {
  am: "am", ar: "ar", bg: "bg", bn: "bn", ca: "ca", cs: "cs", da: "da",
  de: "de", el: "el", es: "es", "es-419": "es", et: "et", fa: "fa", fi: "fi",
  fil: "tl", fr: "fr", gu: "gu", he: "he", hi: "hi", hr: "hr", hu: "hu",
  id: "id", it: "it", ja: "ja", kn: "kn", ko: "ko", lt: "lt", lv: "lv",
  ml: "ml", mr: "mr", ms: "ms", nl: "nl", no: "no", pl: "pl", "pt-BR": "pt",
  "pt-PT": "pt", ro: "ro", ru: "ru", sk: "sk", sl: "sl", sr: "sr", sv: "sv",
  sw: "sw", ta: "ta", te: "te", th: "th", tr: "tr", uk: "uk", vi: "vi",
};

const SKIP_EXACT = new Set([
  "PDF", "Word", "Excel", "PowerPoint", "Markdown", "WYSIWYG", "Plugins",
  "Desktop", "Downloads", "Video", "Audio", "Link", "Admin", "Status",
  "Filter", "Optional", "h", "m", "s", "d",
]);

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
  console.error("en.json looks truncated; abort");
  process.exit(1);
}

let locales = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && !["en.json", "zh-CN.json", "zh-TW.json"].includes(f))
  .map((f) => f.replace(/\.json$/, ""))
  .filter((c) => LANG[c])
  .filter((c) => (only ? only.includes(c) : true));

// Prefer low-coverage first
locales.sort((a, b) => {
  const ca = flatten(readJson(path.join(dir, `${a}.json`)));
  const cb = flatten(readJson(path.join(dir, `${b}.json`)));
  const sa = Object.keys(enFlat).filter((k) => ca[k] === enFlat[k]).length;
  const sb = Object.keys(enFlat).filter((k) => cb[k] === enFlat[k]).length;
  return sb - sa;
});

for (const locale of locales) {
  const file = path.join(dir, `${locale}.json`);
  const messages = clone(readJson(file));
  const flat = flatten(messages);
  const todo = Object.entries(enFlat).filter(([k, v]) => {
    if (SKIP_EXACT.has(v)) return false;
    return flat[k] === undefined || flat[k] === v;
  });
  console.log(`${locale}: ${todo.length} remaining`);
  if (!todo.length) continue;

  let filled = 0;
  let fails = 0;
  for (let i = 0; i < todo.length; i++) {
    const [k, enVal] = todo[i];
    try {
      const res = await translate(enVal, { to: LANG[locale] });
      const text = (res?.text || "").trim();
      if (text && text !== enVal) {
        setPath(messages, k, text);
        filled += 1;
        fails = 0;
      }
    } catch (err) {
      fails += 1;
      console.warn(`  fail ${locale} ${k}: ${err.message}`);
      writeJson(file, messages);
      await sleep(Math.min(8000, 2000 * fails));
      if (fails >= 8) {
        console.warn(`  too many failures on ${locale}, moving on`);
        break;
      }
      continue;
    }
    if ((i + 1) % 10 === 0) {
      writeJson(file, messages);
      console.log(`  ${locale}: ${i + 1}/${todo.length} filled ${filled}`);
    }
    await sleep(1800);
  }
  writeJson(file, messages);
  console.log(`${locale}: done filled ${filled}`);
}

console.log("all done");
