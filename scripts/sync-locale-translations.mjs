/**
 * Sync locale message catalogs:
 * 1. Apply remaining zh-CN overrides
 * 2. Machine-translate keys that still equal English (MyMemory)
 *
 * Examples:
 *   node scripts/sync-locale-translations.mjs
 *   node scripts/sync-locale-translations.mjs --locales=zh-CN,zh-TW,ja,ko,de,fr,es,ru,vi
 *   node scripts/sync-locale-translations.mjs --locales=ja --limit=100
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("messages");
const argv = process.argv.slice(2);
const localesArg = argv.find((a) => a.startsWith("--locales="));
const limitArg = argv.find((a) => a.startsWith("--limit="));
const onlyLocales = localesArg
  ? localesArg.replace("--locales=", "").split(",").filter(Boolean)
  : null;
const limit = limitArg ? Number(limitArg.replace("--limit=", "")) : Infinity;

const ZH_CN_OVERRIDES = {
  "Enterprise.Audit.PageLabel": "页码",
  "Enterprise.Audit.TotalEntries": "总计",
  Refresh: "刷新",
  Create: "新建角色组",
  Edit: "编辑",
  Filter: "筛选",
  Time: "时间戳",
  User: "操作人",
  Action: "事件动作",
  Target: "目标 / 文档",
  IP: "IP 地址",
  Details: "事件详情",
  Actions: "操作",
  Loading: "正在加载审计记录...",
  Days: "天",
  EnterpriseEdition: "企业版",
  NewExcelSheet: "电子表格",
  NewPresentation: "演示文稿",
  NewMarkdown: "Markdown",
  Departments: "个部门",
  Members: "名成员",
  Expired: "已过期",
  Optional: "可选",
  SelectDocuments: "选择文档",
  SelectDocumentsDesc: "按分类或标签搜索、筛选，并选择要分配权限的文档。",
  SearchDocsPlaceholder: "搜索文档标题...",
  AllCategories: "全部分类",
  ConfirmSelection: "确认选择",
};

const LANGPAIR = {
  "zh-CN": "en|zh-CN",
  "zh-TW": "en|zh-TW",
  ja: "en|ja",
  ko: "en|ko",
  de: "en|de",
  fr: "en|fr",
  es: "en|es",
  "es-419": "en|es",
  ru: "en|ru",
  vi: "en|vi",
  "pt-BR": "en|pt-BR",
  "pt-PT": "en|pt",
  it: "en|it",
  id: "en|id",
  th: "en|th",
  ar: "en|ar",
  hi: "en|hi",
  tr: "en|tr",
  pl: "en|pl",
  nl: "en|nl",
  uk: "en|uk",
  sv: "en|sv",
  da: "en|da",
  fi: "en|fi",
  no: "en|no",
  cs: "en|cs",
  ro: "en|ro",
  hu: "en|hu",
  el: "en|el",
  he: "en|he",
  ms: "en|ms",
  fil: "en|tl",
  bg: "en|bg",
  hr: "en|hr",
  sk: "en|sk",
  sl: "en|sl",
  sr: "en|sr",
  lt: "en|lt",
  lv: "en|lv",
  et: "en|et",
  ca: "en|ca",
  fa: "en|fa",
  bn: "en|bn",
  gu: "en|gu",
  kn: "en|kn",
  ml: "en|ml",
  mr: "en|mr",
  ta: "en|ta",
  te: "en|te",
  sw: "en|sw",
  am: "en|am",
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
    const part = parts[i];
    if (!cur[part] || typeof cur[part] !== "object" || Array.isArray(cur[part])) {
      cur[part] = {};
    }
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = value;
}

function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cache = new Map();

async function mt(text, langpair) {
  const key = `${langpair}::${text}`;
  if (cache.has(key)) return cache.get(key);
  const url =
    "https://api.mymemory.translated.net/get?q=" +
    encodeURIComponent(String(text).slice(0, 450)) +
    `&langpair=${encodeURIComponent(langpair)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  let out = data?.responseData?.translatedText || text;
  if (/MYMEMORY WARNING/i.test(out)) out = text;
  cache.set(key, out);
  return out;
}

const en = readJson(path.join(dir, "en.json"));
const enFlat = flatten(en);
if (Object.keys(enFlat).length < 100) {
  console.error("Refusing to run: messages/en.json looks empty or truncated.");
  process.exit(1);
}

// Always patch zh-CN first
{
  let zh = readJson(path.join(dir, "zh-CN.json"));
  zh = clone(zh);
  for (const [k, v] of Object.entries(ZH_CN_OVERRIDES)) {
    if (k.includes(".")) setPath(zh, k, v);
    else zh[k] = v;
  }
  writeJson(path.join(dir, "zh-CN.json"), zh);
  console.log("zh-CN: applied leftover overrides");
}

const localeFiles = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && f !== "en.json")
  .map((f) => f.replace(/\.json$/, ""))
  .filter((code) => (onlyLocales ? onlyLocales.includes(code) : code !== "zh-CN"))
  .filter((code) => LANGPAIR[code]);

// Priority order
localeFiles.sort((a, b) => {
  const priority = [
    "zh-TW",
    "ja",
    "ko",
    "de",
    "fr",
    "es",
    "ru",
    "vi",
    "pt-BR",
    "it",
    "id",
    "th",
    "ar",
    "hi",
  ];
  return (priority.indexOf(a) + 1 || 99) - (priority.indexOf(b) + 1 || 99);
});

for (const locale of localeFiles) {
  const file = path.join(dir, `${locale}.json`);
  const messages = clone(readJson(file));
  const flat = flatten(messages);
  const todo = Object.entries(enFlat).filter(([k, enVal]) => {
    const cur = flat[k];
    return cur === undefined || cur === enVal;
  });

  const slice = todo.slice(0, limit);
  const langpair = LANGPAIR[locale];
  console.log(`${locale}: ${slice.length}/${todo.length} keys to translate`);

  let filled = 0;
  const concurrency = 4;
  for (let i = 0; i < slice.length; i += concurrency) {
    const batch = slice.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async ([k, enVal]) => {
        try {
          const translated = await mt(enVal, langpair);
          return [k, enVal, translated];
        } catch (err) {
          console.warn(`  fail ${locale} ${k}: ${err.message}`);
          return [k, enVal, enVal];
        }
      }),
    );
    for (const [k, enVal, translated] of results) {
      if (translated && translated !== enVal) {
        setPath(messages, k, translated);
        filled += 1;
      } else if (flat[k] === undefined) {
        setPath(messages, k, enVal);
      }
    }
    if ((i + concurrency) % 20 < concurrency || i + concurrency >= slice.length) {
      writeJson(file, messages);
      console.log(
        `  ${locale}: ${Math.min(i + concurrency, slice.length)}/${slice.length} (filled ${filled})`,
      );
    }
    await sleep(250);
  }

  writeJson(file, messages);
  console.log(`${locale}: done, filled ${filled}`);
}

console.log("all done");
