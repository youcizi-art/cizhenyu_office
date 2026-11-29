/**
 * 1) Apply zh-CN overrides for leftover English keys
 * 2) Build zh-TW from zh-CN (phrase + char map)
 * 3) Machine-translate remaining English strings for other locales via MyMemory
 *
 * Usage: node scripts/mt-fill-locales.mjs [--dry] [--locales=ja,ko] [--limit=50]
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("messages");
const args = new Set(process.argv.slice(2));
const dry = args.has("--dry");
const localesArg = [...args].find((a) => a.startsWith("--locales="));
const limitArg = [...args].find((a) => a.startsWith("--limit="));
const onlyLocales = localesArg
  ? localesArg.replace("--locales=", "").split(",").filter(Boolean)
  : null;
const perLocaleLimit = limitArg ? Number(limitArg.replace("--limit=", "")) : Infinity;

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

const HANS_HANT = [
  ["默认", "預設"],
  ["设置", "設定"],
  ["文档", "文件"],
  ["文件夹", "資料夾"],
  ["删除", "刪除"],
  ["确定", "確定"],
  ["确认", "確認"],
  ["登录", "登入"],
  ["退出", "登出"],
  ["密码", "密碼"],
  ["邮箱", "電子郵件"],
  ["用户", "使用者"],
  ["成员", "成員"],
  ["权限", "權限"],
  ["组织", "組織"],
  ["部门", "部門"],
  ["创建", "建立"],
  ["编辑", "編輯"],
  ["保存", "儲存"],
  ["加载", "載入"],
  ["搜索", "搜尋"],
  ["筛选", "篩選"],
  ["分类", "分類"],
  ["标签", "標籤"],
  ["下载", "下載"],
  ["上传", "上傳"],
  ["刷新", "重新整理"],
  ["失败", "失敗"],
  ["错误", "錯誤"],
  ["请", "請"],
  ["选择", "選擇"],
  ["暂无", "暫無"],
  ["个", "個"],
  ["页", "頁"],
  ["码", "碼"],
  ["总", "總"],
  ["计", "計"],
  ["时", "間".length && "時"],
  ["间", "間"],
  ["动", "動"],
  ["标", "標"],
  ["详", "詳"],
  ["记", "記"],
  ["录", "錄"],
  ["业", "業"],
  ["电", "電"],
  ["选", "選"],
  ["过", "過"],
  ["并", "並"],
  ["题", "題"],
  ["开", "開"],
  ["关", "關"],
  ["闭", "閉"],
  ["显", "顯"],
  ["示", "示"],
  ["隐", "隱"],
  ["藏", "藏"],
  ["导", "導"],
  ["览", "覽"],
  ["览", "覽"],
  ["复", "複"],
  ["制", "製"],
  ["发", "發"],
  ["现", "現"],
  ["实", "實"],
  ["验", "驗"],
  ["证", "證"],
  ["认", "認"],
  ["语", "語"],
  ["言", "言"],
  ["辞", "辭"],
  ["库", "庫"],
  ["据", "據"],
  ["联", "聯"],
  ["网", "網"],
  ["络", "絡"],
  ["线", "線"],
  ["级", "級"],
  ["组", "組"],
  ["织", "織"],
  ["员", "員"],
  ["账", "帳"],
  ["号", "號"],
  ["码", "碼"],
  ["启", "啟"],
  ["用", "用"],
  ["禁", "禁"],
  ["止", "止"],
  ["强", "強"],
  ["制", "制"],
  ["夺", "奪"],
  ["取", "取"],
  ["锁", "鎖"],
  ["审", "審"],
  ["计", "計"],
  ["日", "日"],
  ["志", "誌"],
  ["清", "清"],
  ["理", "理"],
  ["批", "批"],
  ["量", "量"],
  ["导", "導"],
  ["出", "出"],
  ["角", "角"],
  ["色", "色"],
  ["规", "規"],
  ["则", "則"],
  ["继", "繼"],
  ["承", "承"],
  ["维", "維"],
  ["护", "護"],
  ["管", "管"],
  ["理", "理"],
  ["员", "員"],
  ["超", "超"],
  ["级", "級"],
  ["邀", "邀"],
  ["请", "請"],
  ["码", "碼"],
  ["有", "有"],
  ["效", "效"],
  ["期", "期"],
  ["次", "次"],
  ["数", "數"],
  ["活", "活"],
  ["跃", "躍"],
  ["座", "座"],
  ["位", "位"],
  ["云", "雲"],
  ["端", "端"],
  ["存", "存"],
  ["储", "儲"],
  ["外", "外"],
  ["部", "部"],
  ["共", "共"],
  ["享", "享"],
  ["只", "只"],
  ["读", "讀"],
  ["写", "寫"],
  ["模", "模"],
  ["式", "式"],
  ["获", "獲"],
  ["得", "得"],
  ["排", "排"],
  ["他", "他"],
  ["编", "編"],
  ["辑", "輯"],
  ["锁", "鎖"],
];

const MYMEMORY_LANG = {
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
  "zh-TW": "zh-TW",
};

function readJson(file) {
  let raw = fs.readFileSync(file, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  return JSON.parse(raw);
}

function writeJson(file, data) {
  if (dry) return;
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

function getPath(obj, dotted) {
  return dotted.split(".").reduce((a, k) => (a == null ? undefined : a[k]), obj);
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function toTraditional(text) {
  let out = String(text);
  const pairs = [...HANS_HANT]
    .filter((p) => p[0] && p[1])
    .sort((a, b) => b[0].length - a[0].length);
  for (const [hans, hant] of pairs) {
    if (hans !== hant) out = out.split(hans).join(hant);
  }
  // extra common chars
  const chars = {
    东: "東",
    为: "為",
    书: "書",
    买: "買",
    了: "了",
    于: "於",
    亚: "亞",
    产: "產",
    亲: "親",
    亿: "億",
    仅: "僅",
    从: "從",
    仓: "倉",
    仪: "儀",
    们: "們",
    会: "會",
    传: "傳",
    伦: "倫",
    伟: "偉",
    侧: "側",
    侦: "偵",
    备: "備",
    优: "優",
    兑: "兌",
    儿: "兒",
    克: "剋",
    党: "黨",
    入: "入",
    内: "內",
    全: "全",
    两: "兩",
    个: "個",
    么: "麼",
    义: "義",
    乌: "烏",
    乐: "樂",
    乔: "喬",
    乘: "乘",
    习: "習",
    乡: "鄉",
    书: "書",
    买: "買",
    乱: "亂",
    了: "了",
    争: "爭",
    事: "事",
    二: "二",
    于: "於",
    云: "雲",
    互: "互",
    五: "五",
    亚: "亞",
    些: "些",
    产: "產",
    亩: "畝",
    亲: "親",
    亿: "億",
    仅: "僅",
    从: "從",
    仓: "倉",
    仔: "仔",
    他: "他",
    代: "代",
    令: "令",
    以: "以",
    们: "們",
    件: "件",
    价: "價",
    任: "任",
    份: "份",
    仿: "仿",
    企: "企",
    伊: "伊",
    伍: "伍",
    伏: "伏",
    伐: "伐",
    休: "休",
    众: "眾",
    优: "優",
    伙: "夥",
    会: "會",
    伞: "傘",
    伟: "偉",
    传: "傳",
    伤: "傷",
    伦: "倫",
    伪: "偽",
    伫: "佇",
    布: "佈",
    体: "體",
    何: "何",
    余: "餘",
    佛: "佛",
    作: "作",
    你: "你",
    佣: "傭",
    佩: "佩",
    佳: "佳",
    使: "使",
    侄: "姪",
    来: "來",
    例: "例",
    侍: "侍",
    供: "供",
    依: "依",
    侠: "俠",
    侣: "侶",
    侦: "偵",
    侧: "側",
    侨: "僑",
    侩: "儈",
    侪: "儕",
    侬: "儂",
    俣: "俁",
    俦: "儔",
    俨: "儼",
    俩: "倆",
    俪: "儷",
    俭: "儉",
    修: "修",
    俯: "俯",
    俱: "俱",
    俺: "俺",
    倍: "倍",
    倏: "倏",
    倒: "倒",
    倔: "倔",
    倘: "倘",
    候: "候",
    倚: "倚",
    借: "借",
    倡: "倡",
    倦: "倦",
    倨: "倨",
    倩: "倩",
    倪: "倪",
    伦: "倫",
  };
  out = out
    .split("")
    .map((ch) => chars[ch] || ch)
    .join("");
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cache = new Map(); // `${lang}::${text}` -> translated

async function translateText(text, lang) {
  const key = `${lang}::${text}`;
  if (cache.has(key)) return cache.get(key);
  // Keep ICU placeholders intact
  if (!/[A-Za-z\u00C0-\u024F]/.test(text) && /[\u4e00-\u9fff]/.test(text)) {
    // already CJK-only — for zh-TW convert, else skip
    return text;
  }
  const url =
    "https://api.mymemory.translated.net/get?q=" +
    encodeURIComponent(text.slice(0, 450)) +
    `&langpair=en|${encodeURIComponent(lang)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText;
    if (!translated || translated === text) {
      cache.set(key, text);
      return text;
    }
    // MyMemory sometimes returns MATCH warnings / QUOTA
    if (/MYMEMORY WARNING/i.test(translated)) {
      cache.set(key, text);
      return text;
    }
    cache.set(key, translated);
    return translated;
  } catch (err) {
    console.warn("translate failed:", lang, text.slice(0, 40), err.message);
    cache.set(key, text);
    return text;
  }
}

function applyOverrides(messages, overrides) {
  const out = clone(messages);
  for (const [k, v] of Object.entries(overrides)) {
    if (k.includes(".")) setPath(out, k, v);
    else out[k] = v;
  }
  return out;
}

// 1) zh-CN
let zhCN = readJson(path.join(dir, "zh-CN.json"));
zhCN = applyOverrides(zhCN, ZH_CN_OVERRIDES);
writeJson(path.join(dir, "zh-CN.json"), zhCN);
console.log("updated zh-CN overrides");

const en = readJson(path.join(dir, "en.json"));
const enFlat = flatten(en);
const zhFlat = flatten(zhCN);

// 2) zh-TW from zh-CN
{
  const tw = clone(en); // start from en structure
  for (const [k, v] of Object.entries(zhFlat)) {
    if (typeof v !== "string") continue;
    setPath(tw, k, toTraditional(v));
  }
  // preserve any tw-specific non-en keys that already existed
  const existing = readJson(path.join(dir, "zh-TW.json"));
  const existingFlat = flatten(existing);
  for (const [k, v] of Object.entries(existingFlat)) {
    if (typeof v !== "string") continue;
    if (v !== enFlat[k] && !/[\u4e00-\u9fff]/.test(String(zhFlat[k] || ""))) {
      // keep specialized existing translation if zh had none
      if (zhFlat[k] === undefined) setPath(tw, k, v);
    }
  }
  writeJson(path.join(dir, "zh-TW.json"), tw);
  console.log("rebuilt zh-TW from zh-CN");
}

// 3) MT for other locales
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && f !== "en.json" && f !== "zh-CN.json" && f !== "zh-TW.json")
  .filter((f) => {
    if (!onlyLocales) return true;
    return onlyLocales.includes(f.replace(/\.json$/, ""));
  });

for (const file of files) {
  const locale = file.replace(/\.json$/, "");
  const lang = MYMEMORY_LANG[locale];
  if (!lang) {
    console.log("skip unknown locale", locale);
    continue;
  }

  const messages = readJson(path.join(dir, file));
  const flat = flatten(messages);
  const todo = [];
  for (const [k, enVal] of Object.entries(enFlat)) {
    const cur = flat[k];
    if (cur === undefined || cur === enVal) {
      // Prefer translating English source
      todo.push([k, enVal]);
    }
  }

  const slice = todo.slice(0, perLocaleLimit);
  console.log(`${locale}: translating ${slice.length}/${todo.length} keys...`);

  let filled = 0;
  for (let i = 0; i < slice.length; i++) {
    const [k, enVal] = slice[i];
    // tiny delay to reduce rate limiting
    if (i > 0 && i % 5 === 0) await sleep(350);
    const translated = await translateText(enVal, lang);
    if (translated && translated !== enVal) {
      setPath(messages, k, translated);
      filled += 1;
    } else if (flat[k] === undefined) {
      setPath(messages, k, enVal);
    }
    if ((i + 1) % 25 === 0) {
      console.log(`  ${locale}: ${i + 1}/${slice.length}`);
    }
  }

  writeJson(path.join(dir, file), messages);
  console.log(`${locale}: filled ${filled}`);
}

console.log("done");
