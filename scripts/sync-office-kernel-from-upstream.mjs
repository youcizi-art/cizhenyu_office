/**
 * Sync a self-hosted OnlyOffice static kernel without Docker.
 *
 * Primary source for this fork: baotlake/office-website's published CDN
 * (heavy sdkjs/web-apps), optionally seeding shell HTML from GitHub.
 *
 * Usage:
 *   node scripts/sync-office-kernel-from-upstream.mjs \
 *     --dir v10.0.0.169-1 \
 *     --origin https://office-editor-v10.ziziyi.com
 *
 * Optional:
 *   --x2t x2t-3          also download x2t.js + x2t.wasm from GitHub raw
 *   --github baotlake/office-website
 *   --concurrency 8
 *
 * Fonts are NOT downloaded (served via Pages Functions + R2).
 * After sync: pin + kernel:check + build + deploy:preview.
 */
import fs from "fs";
import path from "path";

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const dir = arg("dir");
const origin = (arg("origin") || "").replace(/\/$/, "");
const x2tDir = arg("x2t", "");
const githubRepo = arg("github", "baotlake/office-website");
const concurrency = Math.max(1, Number(arg("concurrency", "8")) || 8);

if (!dir || !origin) {
  console.error(`Usage:
  node scripts/sync-office-kernel-from-upstream.mjs --dir v10.0.0.169-1 --origin https://office-editor-v10.ziziyi.com [--x2t x2t-3]`);
  process.exit(1);
}

if (!/^v\d+(?:\.\d+)*(?:[.-]\w+)*$/.test(dir)) {
  console.error(`Invalid kernel dir: ${dir}`);
  process.exit(1);
}

const PUBLIC_DIR = path.resolve("./public");
const KERNEL_ROOT = path.join(PUBLIC_DIR, dir);
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const queue = new Set();
const processed = new Set();

const editors = [
  "documenteditor",
  "spreadsheeteditor",
  "presentationeditor",
  "pdfeditor",
  "visioeditor",
];
const variants = ["main", "mobile", "embed"];

function seedQueue() {
  for (const ed of editors) {
    for (const va of variants) {
      queue.add(`${dir}/web-apps/apps/${ed}/${va}/index.html`);
      queue.add(`${dir}/web-apps/apps/${ed}/${va}/app.js`);
      queue.add(`${dir}/web-apps/apps/${ed}/${va}/code.js`);
      queue.add(`${dir}/web-apps/apps/${ed}/${va}/resources/css/app.css`);
      queue.add(`${dir}/web-apps/apps/${ed}/${va}/resources/css/app-mobile.css`);
    }
    for (const lang of [
      "zh-CN",
      "zh",
      "en",
      "ru",
      "fr",
      "de",
      "es",
      "ja",
      "pt",
      "it",
    ]) {
      queue.add(`${dir}/web-apps/apps/${ed}/main/locale/${lang}.json`);
      queue.add(`${dir}/web-apps/apps/${ed}/main/resources/locale/${lang}.json`);
    }
  }

  for (const eng of ["word", "cell", "slide", "pdf", "visio"]) {
    queue.add(`${dir}/sdkjs/${eng}/sdk-all-min.js`);
    queue.add(`${dir}/sdkjs/${eng}/sdk-all.js`);
    queue.add(`${dir}/sdkjs/${eng}/css/main.css`);
    queue.add(`${dir}/sdkjs/${eng}/css/main-mobile.css`);
  }

  for (const rel of [
    "web-apps/apps/api/documents/api.js",
    "web-apps/apps/api/documents/preload.html",
    "sdkjs/common/AllFonts.js",
    "sdkjs/common/libfont/engine/fonts.js",
    "sdkjs/common/libfont/engine/fonts.wasm",
    "sdkjs/common/spell/spell/spell.js",
    "sdkjs/common/spell/spell/spell.wasm",
    "sdkjs/common/Charts/ChartStyles.js",
    "sdkjs/common/Images/cursors/svg.json",
    "sdkjs/pdf/src/engine/drawingfile.js",
    "sdkjs/pdf/src/engine/drawingfile.wasm",
    "sdkjs/pdf/src/engine/drawingfile_ie.js",
    "sdkjs/slide/themes/themes.js",
    "sdkjs/vendor/string.js",
    "web-apps/common/main/lib/util/html-ie-compat.js",
  ]) {
    queue.add(`${dir}/${rel}`);
  }

  // Runtime placeholders/cursors — required after editor boot; HTML crawl often misses them.
  for (const name of [
    "image.png",
    "image_url.png",
    "table.png",
    "table_active.png",
    "audio.png",
    "video.png",
    "smartart.png",
    "smartart_active.png",
    "chart.png",
    "chart_active.png",
  ]) {
    queue.add(`${dir}/sdkjs/common/Images/placeholders/${name}`);
  }
  for (const name of [
    "toc.png",
    "toc_active.png",
    "img.png",
    "img_active.png",
    "signature.png",
  ]) {
    queue.add(`${dir}/sdkjs/common/Images/content_controls/${name}`);
  }
  queue.add(`${dir}/sdkjs/common/Images/icons/anchor.png`);
  queue.add(`${dir}/sdkjs/common/Images/fonts_thumbnail.png.bin`);
  queue.add(`${dir}/sdkjs/common/Images/fonts_thumbnail_ea.png.bin`);
  for (const name of [
    "eyedropper",
    "grab",
    "grabbing",
    "marker-format",
    "move-border-horizontally",
    "move-border-vertically",
    "plus-copy",
    "plus",
    "select-table-cell",
    "select-table-column",
    "select-table-content",
    "select-table-row",
    "shape-copy",
    "table-eraser",
    "table-pen",
    "text-copy",
  ]) {
    queue.add(`${dir}/sdkjs/common/Images/cursors/${name}.png`);
  }

  const vendors = [
    "requirejs/require.js",
    "jquery/jquery.min.js",
    "socketio/socket.io.min.js",
    "xregexp/xregexp-all-min.js",
    "underscore/underscore-min.js",
    "jszip/jszip.min.js",
    "sockjs/sockjs.min.js",
    "cryptojs/cryptojs.worker.min.js",
    "hammer/hammer.min.js",
  ];
  for (const v of vendors) {
    queue.add(`${dir}/web-apps/vendor/${v}`);
  }
}

function ensureLocalBaseHref(relPath, text) {
  if (!relPath.endsWith(".html")) return text;
  if (/<base\s+href=/i.test(text)) {
    return text.replace(
      /<base\s+href=["'][^"']*["']\s*\/?>/i,
      `<base href="/${relPath.replace(/\\/g, "/").replace(/\/[^/]+$/, "/")}">`,
    );
  }
  const baseHref = `/${relPath.replace(/\\/g, "/").replace(/\/[^/]+$/, "/")}`;
  if (/<head[^>]*>/i.test(text)) {
    return text.replace(/<head[^>]*>/i, (m) => `${m}\n    <base href="${baseHref}">`);
  }
  return text;
}

function extractSubResources(relPath, buffer) {
  const text = buffer.toString("utf8");
  if (relPath.endsWith(".html")) {
    for (const m of text.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
      enqueueRelative(relPath, m[1]);
    }
  }
  if (relPath.endsWith(".css")) {
    for (const m of text.matchAll(/url\((?:['"]?)([^'"()]+)(?:['"]?)\)/g)) {
      enqueueRelative(relPath, m[1].trim());
    }
  }
}

function looksLikeFileRel(rel) {
  const base = path.posix.basename(rel.replace(/\\/g, "/"));
  // Skip bare directories ("./"), empty basenames, and extension-less paths.
  if (!base || base === "." || base === "..") return false;
  if (rel.endsWith("/")) return false;
  return base.includes(".");
}

function enqueueRelative(parentRel, rawUrl) {
  const urlPath = rawUrl.split("?")[0].split("#")[0].trim();
  if (
    !urlPath ||
    urlPath.startsWith("http://") ||
    urlPath.startsWith("https://") ||
    urlPath.startsWith("data:") ||
    urlPath.startsWith("#") ||
    urlPath.startsWith("mailto:") ||
    urlPath.startsWith("javascript:")
  ) {
    return;
  }
  let resolved;
  if (urlPath.startsWith("/")) {
    resolved = path.join(PUBLIC_DIR, urlPath.slice(1));
  } else {
    resolved = path.resolve(path.dirname(path.join(PUBLIC_DIR, parentRel)), urlPath);
  }
  const childRel = path.relative(PUBLIC_DIR, resolved).replace(/\\/g, "/");
  if (
    childRel.startsWith(`${dir}/`) &&
    !childRel.includes("..") &&
    looksLikeFileRel(childRel) &&
    !processed.has(childRel)
  ) {
    queue.add(childRel);
  }
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "*/*" },
    redirect: "follow",
  });
  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  return { ok: true, buffer, finalUrl: res.url };
}

async function downloadKernelFile(relPath) {
  if (!looksLikeFileRel(relPath)) {
    return { path: relPath, status: "skipped_dir" };
  }

  const localPath = path.join(PUBLIC_DIR, relPath);
  if (fs.existsSync(localPath)) {
    const st = fs.statSync(localPath);
    if (st.isDirectory()) {
      return { path: relPath, status: "skipped_dir" };
    }
    if (st.isFile() && st.size > 10) {
      const buffer = fs.readFileSync(localPath);
      extractSubResources(relPath, buffer);
      return { path: relPath, status: "exists" };
    }
  }

  const remoteUrl = `${origin}/${relPath}`;
  const result = await fetchBuffer(remoteUrl);
  if (!result.ok) {
    // Directory-style pages sometimes 308/404 on *.html; try trailing slash.
    if (relPath.endsWith("/index.html")) {
      const dirUrl = `${origin}/${relPath.slice(0, -"index.html".length)}`;
      const alt = await fetchBuffer(dirUrl);
      if (alt.ok) {
        let text = alt.buffer.toString("utf8");
        text = ensureLocalBaseHref(relPath, text);
        const buffer = Buffer.from(text, "utf8");
        fs.mkdirSync(path.dirname(localPath), { recursive: true });
        fs.writeFileSync(localPath, buffer);
        extractSubResources(relPath, buffer);
        return { path: relPath, status: "downloaded", size: buffer.length };
      }
    }
    return { path: relPath, status: `http_${result.status}` };
  }

  let buffer = result.buffer;
  if (relPath.endsWith(".html")) {
    const text = ensureLocalBaseHref(relPath, buffer.toString("utf8"));
    buffer = Buffer.from(text, "utf8");
  }

  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  if (fs.existsSync(localPath) && fs.statSync(localPath).isDirectory()) {
    return { path: relPath, status: "skipped_dir" };
  }
  fs.writeFileSync(localPath, buffer);
  extractSubResources(relPath, buffer);
  return { path: relPath, status: "downloaded", size: buffer.length };
}

async function syncX2t(name) {
  const files = ["x2t.js", "x2t.wasm"];
  const outDir = path.join(PUBLIC_DIR, name);
  fs.mkdirSync(outDir, { recursive: true });
  for (const file of files) {
    const url = `https://raw.githubusercontent.com/${githubRepo}/main/public/${name}/${file}`;
    const localPath = path.join(outDir, file);
    console.log(`Downloading ${name}/${file} ...`);
    const result = await fetchBuffer(url);
    if (!result.ok) {
      throw new Error(`Failed to download ${url} (HTTP ${result.status})`);
    }
    fs.writeFileSync(localPath, result.buffer);
    console.log(
      `  wrote public/${name}/${file} (${(result.buffer.length / 1024 / 1024).toFixed(2)} MiB)`,
    );
  }
}

function readApiPinHint() {
  const apiPath = path.join(KERNEL_ROOT, "web-apps/apps/api/documents/api.js");
  if (!fs.existsSync(apiPath)) return null;
  const head = fs.readFileSync(apiPath, "utf8");
  const classic = head.match(/Version:\s*([0-9.]+)\s*\(build:(\d+)\)/);
  if (classic) {
    return { version: classic[1], build: Number(classic[2]) };
  }
  const ret = head.match(/return\s*'([0-9][^']*)'/);
  const folderBuild = dir.match(/\.(\d+)(?:-\w+)?$/);
  if (ret) {
    return {
      version: ret[1],
      build: folderBuild ? Number(folderBuild[1]) : undefined,
    };
  }
  return null;
}

async function runKernelDownload() {
  seedQueue();
  fs.mkdirSync(KERNEL_ROOT, { recursive: true });
  console.log(`Syncing OnlyOffice kernel into public/${dir}`);
  console.log(`Origin: ${origin}`);
  console.log(`Initial queue: ${queue.size}`);

  let downloaded = 0;
  let exists = 0;
  let missed = 0;

  while (true) {
    const pending = Array.from(queue).filter((x) => !processed.has(x));
    if (pending.length === 0) break;
    console.log(`\nRound: ${pending.length} file(s), concurrency=${concurrency}`);

    let idx = 0;
    async function worker() {
      while (idx < pending.length) {
        const item = pending[idx++];
        processed.add(item);
        const result = await downloadKernelFile(item);
        if (result.status === "downloaded") {
          downloaded++;
          if (downloaded <= 30 || downloaded % 50 === 0) {
            console.log(
              `[dl ${downloaded}] ${result.path} (${((result.size || 0) / 1024).toFixed(1)} KiB)`,
            );
          }
        } else if (result.status === "exists") {
          exists++;
        } else {
          missed++;
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  console.log(`\nKernel sync finished.`);
  console.log(`  downloaded: ${downloaded}`);
  console.log(`  already present: ${exists}`);
  console.log(`  missing/404: ${missed}`);
}

async function main() {
  await runKernelDownload();

  if (x2tDir) {
    if (!/^x2t(?:-\d+)?$/.test(x2tDir)) {
      throw new Error(`Invalid --x2t value: ${x2tDir}`);
    }
    await syncX2t(x2tDir);
  }

  const pin = readApiPinHint();
  console.log("\nNext steps:");
  console.log(
    "  pnpm kernel:complete   # crawl AMD/vendor deps (required; sync alone is not enough)",
  );
  if (pin?.version && pin?.build != null) {
    console.log(
      `  pnpm kernel:pin -- --dir ${dir} --version ${pin.version} --build ${pin.build} --upstream ${origin}`,
    );
  } else if (pin?.version) {
    console.log(
      `  pnpm kernel:pin -- --dir ${dir} --version ${pin.version} --build <N> --upstream ${origin}`,
    );
  } else {
    console.log(
      `  pnpm kernel:pin -- --dir ${dir} --version <X.Y.Z> --build <N> --upstream ${origin}`,
    );
  }
  console.log("  pnpm kernel:check");
  console.log("  pnpm build && pnpm deploy:preview");
  console.log(
    "\nNote: baotlake GitHub only stores thin *-cf shells; this script pulls the full self-hosted tree from the asset CDN. Always run kernel:complete afterwards so require(['app']) modules (Gateway/backbone/…) are present.",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
