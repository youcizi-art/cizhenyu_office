/**
 * Fix next-intl INVALID_KEY errors:
 * 1) Convert flat "a.b.c" keys into nested objects
 * 2) Remap English-sentence keys that contain "." onto their hash ids
 * 3) Drop remaining keys that contain "."
 * 4) Deep-merge missing nested keys from en.json into each locale
 */
const fs = require("fs");
const path = require("path");

const dir = path.resolve(__dirname, "../messages");

function readJson(filePath) {
  let raw = fs.readFileSync(filePath, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  return JSON.parse(raw);
}

function setPath(obj, dottedKey, value) {
  const parts = dottedKey.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (
      cur[part] == null ||
      typeof cur[part] !== "object" ||
      Array.isArray(cur[part])
    ) {
      cur[part] = {};
    }
    cur = cur[part];
  }
  const leaf = parts[parts.length - 1];
  // Prefer existing nested translation if already present
  if (cur[leaf] === undefined) {
    cur[leaf] = value;
  }
}

function isNestableKey(key) {
  return /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(key);
}

function deepMergeMissing(target, source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return target;
  }
  const out = target && typeof target === "object" && !Array.isArray(target)
    ? { ...target }
    : {};
  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      out[key] = deepMergeMissing(out[key], value);
    } else if (out[key] === undefined) {
      out[key] = value;
    }
  }
  return out;
}

function flattenStringLeaves(obj, prefix = "", acc = {}) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return acc;
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      acc[next] = value;
    } else if (value && typeof value === "object") {
      flattenStringLeaves(value, next, acc);
    }
  }
  return acc;
}

function buildEnValueToHashMap(en) {
  const map = new Map();
  for (const [key, value] of Object.entries(en)) {
    if (typeof value === "string" && !key.includes(".")) {
      // Prefer first hash-looking key; overwrite only if current looks less like a hash
      if (!map.has(value)) map.set(value, key);
    }
  }
  return map;
}

function fixLocale(messages, en, enValueToHash) {
  const result = {};

  for (const [key, value] of Object.entries(messages)) {
    if (!key.includes(".")) {
      result[key] = value;
      continue;
    }

    if (isNestableKey(key) && typeof value === "string") {
      setPath(result, key, value);
      continue;
    }

    // English sentence used as key (contains ".") — remap to hash id when possible
    const hashKey = enValueToHash.get(key);
    if (hashKey && typeof value === "string") {
      const existing = result[hashKey] ?? messages[hashKey];
      // Keep a real translation if the hash currently still holds the English source
      if (
        existing === undefined ||
        existing === key ||
        existing === en[hashKey]
      ) {
        result[hashKey] = value;
      }
      continue;
    }

    // Known orphan English sentence → Bgdl5n (present in many locales, missing in en)
    if (
      key.startsWith("CIZHENYU Office is installed as a standalone desktop application")
    ) {
      if (result.Bgdl5n === undefined && messages.Bgdl5n === undefined) {
        result.Bgdl5n = value;
      } else if (result.Bgdl5n === undefined && typeof messages.Bgdl5n === "string") {
        // keep existing Bgdl5n
      }
      continue;
    }

    // Drop remaining invalid keys (e.g. ".", "Editor.bin", unmapped sentences)
  }

  // Ensure nested namespaces from English exist (fallback for untranslated leaves)
  return deepMergeMissing(result, en);
}

const enPath = path.join(dir, "en.json");
const en = readJson(enPath);

// Collect English defaults for nestable flat keys missing from en (from any locale)
const localeFiles = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && f !== "en.json");

for (const file of localeFiles) {
  const content = readJson(path.join(dir, file));
  for (const [key, value] of Object.entries(content)) {
    if (!isNestableKey(key) || typeof value !== "string") continue;
    const flatEn = flattenStringLeaves(en);
    if (flatEn[key] !== undefined) continue;
    // Prefer English-looking source strings from non-zh files
    if (file === "zh-CN.json") continue;
    setPath(en, key, value);
  }
}

// Ensure Bgdl5n exists in English catalog
if (en.Bgdl5n === undefined) {
  en.Bgdl5n =
    "CIZHENYU Office is installed as a standalone desktop application. Click Update App to force-reload latest assets and clear cache, identical to pressing Ctrl + F5.";
}

fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + "\n", "utf8");
console.log("Updated en.json (nested missing Enterprise keys + Bgdl5n)");

const enValueToHash = buildEnValueToHashMap(en);
let updated = 0;

for (const file of ["en.json", ...localeFiles]) {
  const filePath = path.join(dir, file);
  const content = file === "en.json" ? en : readJson(filePath);
  const fixed = file === "en.json" ? en : fixLocale(content, en, enValueToHash);

  // Validate: no top-level keys may contain "."
  const bad = Object.keys(fixed).filter((k) => k.includes("."));
  if (bad.length) {
    console.error(`Still invalid in ${file}:`, bad.slice(0, 10));
    process.exitCode = 1;
    continue;
  }

  fs.writeFileSync(filePath, JSON.stringify(fixed, null, 2) + "\n", "utf8");
  updated++;
  console.log("Fixed:", file);
}

console.log(`\nDone. Files written: ${updated}`);
