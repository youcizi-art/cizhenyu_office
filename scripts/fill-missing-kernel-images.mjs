/**
 * Download commonly missing OnlyOffice sdkjs image/placeholder assets
 * that are required after editor boot but not always discovered by HTML crawl.
 *
 * Usage: node scripts/fill-missing-kernel-images.mjs
 */
import fs from "fs";
import path from "path";
import { OFFICE_KERNEL } from "./office-kernel.mjs";

const KERNEL_DIR = OFFICE_KERNEL.dir;
const UPSTREAM = OFFICE_KERNEL.upstreamOrigin.replace(/\/$/, "");
const PUBLIC_DIR = path.resolve("./public");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const placeholders = [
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
];

const contentControls = [
  "toc.png",
  "toc_active.png",
  "img.png",
  "img_active.png",
  "signature.png",
];

const cursorNames = [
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
];

const icons = ["anchor.png"];

const themeScales = [
  "",
  "@1.25x",
  "@1.5x",
  "@1.75x",
  "@2x",
  "@2.5x",
  "@3x",
  "@3.5x",
  "@4x",
  "@4.5x",
  "@5x",
];

const queue = new Set();

function add(relUnderKernel) {
  queue.add(`${KERNEL_DIR}/${relUnderKernel.replace(/^\/+/, "")}`);
}

for (const name of placeholders) {
  add(`sdkjs/common/Images/placeholders/${name}`);
}
for (const name of contentControls) {
  add(`sdkjs/common/Images/content_controls/${name}`);
}
for (const name of icons) {
  add(`sdkjs/common/Images/icons/${name}`);
}
for (const name of cursorNames) {
  add(`sdkjs/common/Images/cursors/${name}.png`);
}
add("sdkjs/common/Images/cursors/svg.json");
add("sdkjs/common/Images/fonts_thumbnail.png.bin");
add("sdkjs/common/Images/fonts_thumbnail_ea.png.bin");
for (const s of themeScales) {
  add(`sdkjs/common/Images/themes_thumbnail${s}.png`);
}

// Slide theme thumbnails / media often requested at runtime
add("sdkjs/slide/themes/themes.js");

// High-DPI SVG icon sheets (requested on retina / scaled displays)
for (const editor of [
  "documenteditor",
  "spreadsheeteditor",
  "presentationeditor",
]) {
  for (const name of ["iconshuge", "iconsbig", "iconssmall"]) {
    add(`web-apps/apps/${editor}/main/resources/img/v2/${name}@2.5x.svg`);
  }
}
add("web-apps/apps/common/main/resources/img/doc-formats/formats@2.5x.svg");
add("web-apps/apps/common/main/resources/alphabetletters/alphabetletters.json");
add("web-apps/apps/common/main/resources/alphabetletters/qwertyletters.json");
add(
  "web-apps/apps/documenteditor/main/resources/numbering/numbering-lists.json",
);
add(
  "web-apps/apps/documenteditor/main/resources/numbering/multilevel-lists.json",
);
add("web-apps/apps/common/main/resources/themes/themes.json");
add("document_editor_service_worker.js");

// Spreadsheet formula language packs (also requested at /resources/formula-lang/*)
const formulaLangFiles = [
  "zh.json",
  "zh_desc.json",
  "en.json",
  "en_desc.json",
];
for (const name of formulaLangFiles) {
  add(
    `web-apps/apps/spreadsheeteditor/main/resources/formula-lang/${name}`,
  );
}

async function download(rel) {
  const local = path.join(PUBLIC_DIR, rel);
  if (fs.existsSync(local) && fs.statSync(local).size > 10) {
    return "exists";
  }
  const url = `${UPSTREAM}/${rel}`;
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "*/*" },
    redirect: "follow",
  });
  if (!res.ok) return `http_${res.status}`;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(local), { recursive: true });
  fs.writeFileSync(local, buf);
  return `downloaded:${buf.length}`;
}

function mirrorFormulaLangAliases() {
  const srcDir = path.join(
    PUBLIC_DIR,
    KERNEL_DIR,
    "web-apps/apps/spreadsheeteditor/main/resources/formula-lang",
  );
  const aliasDir = path.join(PUBLIC_DIR, "resources/formula-lang");
  fs.mkdirSync(aliasDir, { recursive: true });
  for (const name of formulaLangFiles) {
    const from = path.join(srcDir, name);
    if (!fs.existsSync(from)) continue;
    fs.copyFileSync(from, path.join(aliasDir, name));
  }
}

let ok = 0;
let miss = 0;
let exists = 0;
for (const rel of queue) {
  const status = await download(rel);
  if (status === "exists") {
    exists++;
  } else if (status.startsWith("downloaded")) {
    ok++;
    console.log(`[dl] ${rel} (${status})`);
  } else {
    miss++;
    console.warn(`[miss] ${rel} ${status}`);
  }
}

mirrorFormulaLangAliases();
console.log(`Done. downloaded=${ok} exists=${exists} missed=${miss}`);
const must = [
  `sdkjs/common/Images/placeholders/smartart.png`,
  `sdkjs/common/Images/placeholders/image.png`,
  `sdkjs/common/Images/placeholders/table.png`,
];
const still = must.filter(
  (r) => !fs.existsSync(path.join(PUBLIC_DIR, KERNEL_DIR, r)),
);
if (still.length) {
  console.error("Still missing required placeholders:");
  for (const r of still) console.error(`  - ${r}`);
  process.exit(2);
}
console.log("Required placeholders present.");
