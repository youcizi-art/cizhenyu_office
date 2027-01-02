/**
 * Validate the pinned OnlyOffice static tree against Cloudflare Pages limits
 * and the minimum files required to boot DocsAPI in this project.
 *
 * Usage:
 *   node scripts/check-office-kernel-cf.mjs
 *   OFFICE_KERNEL_DIR=v9.4.0-1 node scripts/check-office-kernel-cf.mjs
 */
import fs from "fs";
import path from "path";
import { OFFICE_KERNEL } from "./office-kernel.mjs";

const PUBLIC_DIR = path.resolve("./public");
const KERNEL_DIR = OFFICE_KERNEL.dir;
const KERNEL_ROOT = path.join(PUBLIC_DIR, KERNEL_DIR);
const OUT_DIR = path.resolve("./out");

const CF_MAX_FILE_BYTES = 25 * 1024 * 1024;
const CF_FREE_MAX_FILES = 20_000;
const CF_PAID_MAX_FILES = 100_000;

const requiredRelPaths = [
  "web-apps/apps/api/documents/api.js",
  "web-apps/apps/api/documents/preload.html",
  "sdkjs/common/AllFonts.js",
  "sdkjs/common/libfont/engine/fonts.js",
  "sdkjs/common/libfont/engine/fonts.wasm",
  "sdkjs/word/sdk-all-min.js",
  "sdkjs/cell/sdk-all-min.js",
  "sdkjs/slide/sdk-all-min.js",
  // Current CF-trimmed tree keeps the PDF wasm engine; sdk-all*.js may be absent.
  "sdkjs/pdf/src/engine/drawingfile.js",
  "sdkjs/pdf/src/engine/drawingfile.wasm",
  // AMD boot chain for require(['app']) — missing these causes the
  // "connection is too slow, some of the components could not be loaded" alert.
  "web-apps/vendor/requirejs/require.js",
  "web-apps/vendor/jquery/jquery.js",
  "web-apps/vendor/underscore/underscore.js",
  "web-apps/vendor/backbone/backbone.js",
  "web-apps/vendor/requirejs-text/text.js",
  "web-apps/apps/common/Gateway.js",
  "web-apps/apps/common/locale.js",
  "web-apps/apps/common/IrregularStack.js",
  "web-apps/apps/common/main/lib/core/application.js",
  "web-apps/apps/documenteditor/main/app.js",
  "web-apps/apps/spreadsheeteditor/main/app.js",
  "web-apps/apps/presentationeditor/main/app.js",
  "sdkjs/common/Images/placeholders/image.png",
  "sdkjs/common/Images/placeholders/smartart.png",
  "sdkjs/common/Images/placeholders/table.png",
  "sdkjs/common/Images/placeholders/chart.png",
  "sdkjs/common/Images/fonts_thumbnail.png.bin",
  "sdkjs/common/Images/fonts_thumbnail_ea.png.bin",
];

const optionalRelPaths = [
  "sdkjs/pdf/sdk-all-min.js",
  "sdkjs/pdf/sdk-all.js",
  "sdkjs/visio/sdk-all-min.js",
];

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else out.push(full);
    }
  }
  return out;
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

const errors = [];
const warnings = [];

if (!fs.existsSync(KERNEL_ROOT)) {
  errors.push(`Missing kernel directory: public/${KERNEL_DIR}`);
} else {
  const files = walkFiles(KERNEL_ROOT);
  const totalBytes = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  const oversized = files
    .map((f) => ({ f, size: fs.statSync(f).size }))
    .filter((x) => x.size > CF_MAX_FILE_BYTES)
    .sort((a, b) => b.size - a.size);

  console.log(`Kernel: public/${KERNEL_DIR}`);
  console.log(`Files: ${files.length}`);
  console.log(`Size:  ${formatMb(totalBytes)}`);

  if (files.length > CF_FREE_MAX_FILES) {
    warnings.push(
      `Kernel alone has ${files.length} files (Cloudflare Pages Free limit is ${CF_FREE_MAX_FILES} for the whole site).`,
    );
  }
  if (files.length > CF_PAID_MAX_FILES) {
    errors.push(
      `Kernel alone exceeds Cloudflare Pages paid file limit (${CF_PAID_MAX_FILES}).`,
    );
  }
  if (oversized.length) {
    for (const item of oversized.slice(0, 10)) {
      errors.push(
        `File exceeds 25 MiB: ${path.relative(PUBLIC_DIR, item.f)} (${formatMb(item.size)})`,
      );
    }
  }

  for (const rel of requiredRelPaths) {
    const full = path.join(KERNEL_ROOT, rel);
    if (!fs.existsSync(full)) {
      errors.push(`Missing required file: public/${KERNEL_DIR}/${rel}`);
    }
  }
  for (const rel of optionalRelPaths) {
    const full = path.join(KERNEL_ROOT, rel);
    if (!fs.existsSync(full)) {
      warnings.push(`Optional kernel file missing: public/${KERNEL_DIR}/${rel}`);
    }
  }

  const apiPath = path.join(KERNEL_ROOT, "web-apps/apps/api/documents/api.js");
  if (fs.existsSync(apiPath)) {
    const api = fs.readFileSync(apiPath, "utf8");
    const versionMatch = api.match(/Version:\s*([0-9.]+)\s*\(build:(\d+)\)/);
    const fnMatch = api.match(
      /(?:DocEditor\.version\s*=\s*)?function\s*\(\)\s*\{\s*return\s*'([0-9][^']*)'/,
    );
    const reported = versionMatch?.[1] || fnMatch?.[1] || "unknown";
    const build = versionMatch?.[2] || null;
    console.log(
      `api.js reports: ${reported}${build ? ` (build:${build})` : " (no build header; using pin buildNumber)"}`,
    );
    console.log(
      `pin config:   ${OFFICE_KERNEL.buildVersion} (buildNumber:${OFFICE_KERNEL.buildNumber})`,
    );
    if (reported !== "unknown" && reported !== OFFICE_KERNEL.buildVersion) {
      warnings.push(
        `OFFICE_KERNEL.buildVersion (${OFFICE_KERNEL.buildVersion}) != api.js version (${reported})`,
      );
    }
    if (build && Number(build) !== OFFICE_KERNEL.buildNumber) {
      warnings.push(
        `OFFICE_KERNEL.buildNumber (${OFFICE_KERNEL.buildNumber}) != api.js build (${build})`,
      );
    }
  }
}

const x2tCandidates = [
  path.join(PUBLIC_DIR, "x2t-5/x2t.wasm"),
  path.join(PUBLIC_DIR, "x2t-4/x2t.wasm"),
  path.join(PUBLIC_DIR, "x2t-3/x2t.wasm"),
  path.join(PUBLIC_DIR, "x2t-1/x2t.wasm"),
  path.join(PUBLIC_DIR, "x2t/x2t.wasm"),
];
let foundX2t = false;
for (const wasm of x2tCandidates) {
  if (!fs.existsSync(wasm)) continue;
  foundX2t = true;
  const size = fs.statSync(wasm).size;
  if (size > CF_MAX_FILE_BYTES) {
    errors.push(`x2t wasm exceeds 25 MiB: ${path.relative(PUBLIC_DIR, wasm)}`);
  } else {
    console.log(`OK converter: ${path.relative(PUBLIC_DIR, wasm)} (${formatMb(size)})`);
  }
}
if (!foundX2t) {
  errors.push("Missing converter wasm (expected public/x2t-5/x2t.wasm)");
}

if (fs.existsSync(OUT_DIR)) {
  const outFiles = walkFiles(OUT_DIR);
  const outBytes = outFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  const outOver = outFiles.filter((f) => fs.statSync(f).size > CF_MAX_FILE_BYTES);
  console.log(`out/: ${outFiles.length} files, ${formatMb(outBytes)}`);
  if (outFiles.length > CF_FREE_MAX_FILES) {
    warnings.push(
      `out/ has ${outFiles.length} files (Free plan limit ${CF_FREE_MAX_FILES}; Paid ${CF_PAID_MAX_FILES}).`,
    );
  }
  if (outOver.length) {
    errors.push(`out/ contains ${outOver.length} file(s) over 25 MiB`);
  }
} else {
  warnings.push("out/ not found — run `pnpm build` before deploy checks.");
}

console.log("");
if (warnings.length) {
  console.log("Warnings:");
  for (const w of warnings) console.log(`- ${w}`);
}
if (errors.length) {
  console.log("Errors:");
  for (const e of errors) console.log(`- ${e}`);
  process.exit(1);
}

console.log("Cloudflare kernel checks passed.");
