/**
 * Fill gaps in a self-hosted OnlyOffice tree by crawling AMD deps from
 * app.js / code.js and downloading missing files from the pinned upstream.
 *
 * Usage:
 *   node scripts/complete-office-kernel.mjs
 *   node scripts/complete-office-kernel.mjs --concurrency 12
 */
import fs from "fs";
import path from "path";
import { OFFICE_KERNEL } from "./office-kernel.mjs";

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const KERNEL_DIR = OFFICE_KERNEL.dir;
const UPSTREAM = OFFICE_KERNEL.upstreamOrigin.replace(/\/$/, "");
const PUBLIC_DIR = path.resolve("./public");
const concurrency = Math.max(1, Number(arg("concurrency", "12")) || 12);
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const editors = [
  "documenteditor",
  "spreadsheeteditor",
  "presentationeditor",
  "pdfeditor",
  "visioeditor",
];
const variants = ["main", "mobile", "embed"];

const queue = new Set();
const processed = new Set();
const missingRemote = new Set();

function addRel(rel) {
  const clean = rel.replace(/\\/g, "/").replace(/^\/+/, "").split("?")[0].split("#")[0];
  if (!clean || clean.includes("..")) return;
  if (!clean.startsWith(`${KERNEL_DIR}/`)) return;
  const base = path.posix.basename(clean);
  if (!base.includes(".")) return;
  queue.add(clean);
}

function addWebApps(relFromWebApps) {
  addRel(`${KERNEL_DIR}/web-apps/${relFromWebApps.replace(/^\/+/, "")}`);
}

function addAppsModule(moduleId) {
  // AMD ids under apps/: common/Gateway -> web-apps/apps/common/Gateway.js
  const id = moduleId.replace(/^\/+/, "");
  if (!id || id.startsWith("http")) return;
  if (id.startsWith("text!")) {
    const tpl = id.slice("text!".length);
    addWebApps(`apps/${tpl}`);
    return;
  }
  if (
    id === "jquery" ||
    id === "underscore" ||
    id === "backbone" ||
    id === "text" ||
    id === "xregexp" ||
    id === "socketio" ||
    id === "perfectscrollbar" ||
    id === "jmousewheel" ||
    id === "sdk" ||
    id === "allfonts" ||
    id === "api" ||
    id === "core" ||
    id === "notification" ||
    id === "keymaster" ||
    id === "tip" ||
    id === "localstorage" ||
    id === "gateway" ||
    id === "locale" ||
    id === "irregularstack"
  ) {
    return; // resolved via require.config paths
  }
  if (
    id.startsWith("common/") ||
    editors.some((e) => id.startsWith(`${e}/`))
  ) {
    addWebApps(`apps/${id}.js`);
  }
}

function seedFromAppJs(content, editor, variant) {
  // require.config paths values
  const pathBlock = content.match(/paths\s*:\s*\{([\s\S]*?)\n\s*\}/);
  if (pathBlock) {
    for (const m of pathBlock[1].matchAll(/['"]?[\w]+['"]?\s*:\s*['"]([^'"]+)['"]/g)) {
      const p = m[1];
      if (p.startsWith("../../sdkjs/")) {
        addRel(`${KERNEL_DIR}/sdkjs/${p.slice("../../sdkjs/".length)}.js`);
      } else if (p.startsWith("../vendor/")) {
        addWebApps(`vendor/${p.slice("../vendor/".length)}.js`);
      } else if (p.startsWith("common/") || editors.some((e) => p.startsWith(`${e}/`))) {
        addWebApps(`apps/${p}.js`);
      } else if (p.startsWith("api/")) {
        addWebApps(`apps/${p}.js`);
      } else {
        // relative to baseUrl ../../ which is web-apps/apps/
        addWebApps(`apps/${p}.js`);
      }
    }
  }

  // Controllers listed in app.js often become editor/main/app/controller/X
  for (const m of content.matchAll(/['"]([A-Za-z][\w]+)['"]/g)) {
    const name = m[1];
    if (
      [
        "Viewport",
        "DocumentHolder",
        "Toolbar",
        "Statusbar",
        "LeftMenu",
        "RightMenu",
        "Main",
        "Search",
        "Print",
        "Spellcheck",
      ].includes(name) ||
      /Tab$|Dialog$|Table$|Protection$|Editor$/.test(name)
    ) {
      addWebApps(`apps/${editor}/${variant}/app/controller/${name}.js`);
    }
  }

  // Explicit module path strings
  for (const m of content.matchAll(
    /['"]((?:common|documenteditor|spreadsheeteditor|presentationeditor|pdfeditor|visioeditor)\/[A-Za-z0-9_./-]+)['"]/g,
  )) {
    addAppsModule(m[1]);
  }

  addWebApps(`apps/${editor}/${variant}/app.js`);
  addWebApps(`apps/${editor}/${variant}/code.js`);
}

function extractFromJs(rel, text) {
  for (const m of text.matchAll(
    /\b(?:define|require)\s*\(\s*\[([^\]]*)\]/g,
  )) {
    for (const dep of m[1].matchAll(/['"]([^'"]+)['"]/g)) {
      addAppsModule(dep[1]);
    }
  }
  for (const m of text.matchAll(
    /['"]((?:common|documenteditor|spreadsheeteditor|presentationeditor|pdfeditor|visioeditor)\/[A-Za-z0-9_./-]+)['"]/g,
  )) {
    addAppsModule(m[1]);
  }
  for (const m of text.matchAll(/text!([^'"]+)/g)) {
    addAppsModule(`text!${m[1]}`);
  }
  // Relative vendor-ish script refs
  for (const m of text.matchAll(/(?:src|href)=['"]([^'"]+)['"]/g)) {
    const url = m[1].split("?")[0];
    if (url.startsWith("http") || url.startsWith("data:") || url.startsWith("#")) continue;
    if (url.startsWith("/")) {
      addRel(url.slice(1));
    }
  }
}

function seedVendors() {
  const vendors = [
    "vendor/jquery/jquery.js",
    "vendor/jquery/jquery.min.js",
    "vendor/jquery/jquery.browser.min.js",
    "vendor/underscore/underscore.js",
    "vendor/backbone/backbone.js",
    "vendor/requirejs/require.js",
    "vendor/requirejs-text/text.js",
    "vendor/xregexp/xregexp-all-min.js",
    "vendor/socketio/socket.io.min.js",
    "vendor/perfect-scrollbar/src/jquery.mousewheel.js",
    "vendor/perfect-scrollbar/src/perfect-scrollbar.js",
    "vendor/jszip/jszip.min.js",
    "vendor/sockjs/sockjs.min.js",
    "vendor/hammer/hammer.min.js",
    "vendor/cryptojs/cryptojs.worker.min.js",
  ];
  for (const v of vendors) addWebApps(v);

  const commons = [
    "apps/common/Gateway.js",
    "apps/common/locale.js",
    "apps/common/IrregularStack.js",
    "apps/common/main/lib/core/application.js",
    "apps/common/main/lib/core/NotificationCenter.js",
    "apps/common/main/lib/core/keymaster.js",
    "apps/common/main/lib/util/Tip.js",
    "apps/common/main/lib/util/LocalStorage.js",
    "apps/common/main/lib/mods/perfect-scrollbar.js",
    "apps/common/main/lib/util/html-ie-compat.js",
    "apps/api/documents/api.js",
    "apps/api/documents/preload.html",
  ];
  for (const c of commons) addWebApps(c);
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "*/*" },
    redirect: "follow",
  });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, buffer: Buffer.from(await res.arrayBuffer()) };
}

async function downloadRel(rel) {
  const localPath = path.join(PUBLIC_DIR, rel);
  if (fs.existsSync(localPath) && fs.statSync(localPath).isFile() && fs.statSync(localPath).size > 10) {
    const text = fs.readFileSync(localPath, "utf8");
    if (rel.endsWith(".js") || rel.endsWith(".html") || rel.endsWith(".css")) {
      extractFromJs(rel, text);
    }
    return "exists";
  }

  const result = await fetchBuffer(`${UPSTREAM}/${rel}`);
  if (!result.ok) {
    missingRemote.add(`${rel} (${result.status})`);
    return `http_${result.status}`;
  }

  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, result.buffer);
  if (rel.endsWith(".js") || rel.endsWith(".html") || rel.endsWith(".css")) {
    extractFromJs(rel, result.buffer.toString("utf8"));
  }
  return "downloaded";
}

function ensureJqueryAlias() {
  const jquery = path.join(PUBLIC_DIR, KERNEL_DIR, "web-apps/vendor/jquery/jquery.js");
  const jqueryMin = path.join(
    PUBLIC_DIR,
    KERNEL_DIR,
    "web-apps/vendor/jquery/jquery.min.js",
  );
  if (!fs.existsSync(jquery) && fs.existsSync(jqueryMin)) {
    fs.copyFileSync(jqueryMin, jquery);
    console.log("Created jquery.js alias from jquery.min.js");
  }
}

async function main() {
  seedVendors();

  for (const editor of editors) {
    for (const variant of variants) {
      const appRel = `${KERNEL_DIR}/web-apps/apps/${editor}/${variant}/app.js`;
      const appPath = path.join(PUBLIC_DIR, appRel);
      if (!fs.existsSync(appPath)) {
        addRel(appRel);
        continue;
      }
      seedFromAppJs(fs.readFileSync(appPath, "utf8"), editor, variant);
    }
  }

  console.log(`Completing kernel public/${KERNEL_DIR} from ${UPSTREAM}`);
  console.log(`Initial queue: ${queue.size}`);

  let downloaded = 0;
  let exists = 0;
  let missed = 0;

  while (true) {
    const pending = Array.from(queue).filter((x) => !processed.has(x));
    if (!pending.length) break;
    console.log(`\nRound: ${pending.length} file(s)`);
    let idx = 0;
    async function worker() {
      while (idx < pending.length) {
        const rel = pending[idx++];
        processed.add(rel);
        const status = await downloadRel(rel);
        if (status === "downloaded") {
          downloaded++;
          if (downloaded <= 40 || downloaded % 50 === 0) {
            console.log(`[dl ${downloaded}] ${rel}`);
          }
        } else if (status === "exists") {
          exists++;
        } else {
          missed++;
        }
      }
    }
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  ensureJqueryAlias();

  console.log(`\nDone. downloaded=${downloaded} exists=${exists} missed=${missed}`);
  if (missingRemote.size) {
    console.log(`Upstream misses (sample):`);
    for (const item of Array.from(missingRemote).slice(0, 30)) {
      console.log(`  - ${item}`);
    }
  }

  // Critical gate
  const critical = [
    "web-apps/vendor/backbone/backbone.js",
    "web-apps/vendor/underscore/underscore.js",
    "web-apps/vendor/requirejs-text/text.js",
    "web-apps/vendor/jquery/jquery.js",
    "web-apps/apps/common/Gateway.js",
    "web-apps/apps/common/locale.js",
    "web-apps/apps/common/main/lib/core/application.js",
    "web-apps/apps/spreadsheeteditor/main/app.js",
    "web-apps/apps/documenteditor/main/app.js",
  ];
  const stillMissing = critical.filter(
    (rel) => !fs.existsSync(path.join(PUBLIC_DIR, KERNEL_DIR, rel)),
  );
  if (stillMissing.length) {
    console.error("Critical files still missing:");
    for (const rel of stillMissing) console.error(`  - ${rel}`);
    process.exit(2);
  }
  console.log("Critical AMD/vendor modules present.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
