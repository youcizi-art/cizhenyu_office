/**
 * Extract a Cloudflare-safe trimmed OnlyOffice static tree from an official
 * DocumentServer Docker image into public/<dir>.
 *
 * Requires Docker.
 *
 * Usage:
 *   node scripts/extract-office-kernel.mjs --image onlyoffice/documentserver:9.4.0 --dir v9.4.0-1
 *
 * Fonts are NOT copied (this app serves fonts via Pages Functions + R2).
 * Help locales are trimmed to keep CF file counts under control.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const image = arg("image");
const dir = arg("dir");
const keepLocales = new Set(
  (arg("locales", "en,zh,zh-CN,zh-TW,ja,ko,de,fr,es,pt,it,ru") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

if (!image || !dir) {
  console.error(
    "Usage: node scripts/extract-office-kernel.mjs --image onlyoffice/documentserver:9.4.0 --dir v9.4.0-1",
  );
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: opts.stdio || ["ignore", "pipe", "pipe"],
    shell: false,
  });
  if (res.status !== 0) {
    const err = (res.stderr || res.stdout || "").trim();
    throw new Error(`${cmd} ${args.join(" ")} failed: ${err || res.status}`);
  }
  return res.stdout || "";
}

function hasDocker() {
  try {
    run("docker", ["version", "--format", "{{.Server.Version}}"]);
    return true;
  } catch {
    return false;
  }
}

function rmDir(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function trimHelpLocales(webAppsRoot) {
  const apps = [
    "documenteditor",
    "spreadsheeteditor",
    "presentationeditor",
    "pdfeditor",
    "visioeditor",
  ];
  for (const app of apps) {
    const helpRoot = path.join(
      webAppsRoot,
      "apps",
      app,
      "main",
      "resources",
      "help",
    );
    if (!fs.existsSync(helpRoot)) continue;
    for (const entry of fs.readdirSync(helpRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (keepLocales.has(entry.name)) continue;
      rmDir(path.join(helpRoot, entry.name));
    }
  }
}

function ensureApiJs(webAppsRoot) {
  const apiJs = path.join(webAppsRoot, "apps/api/documents/api.js");
  const apiTpl = path.join(webAppsRoot, "apps/api/documents/api.js.tpl");
  if (fs.existsSync(apiJs)) return;
  if (!fs.existsSync(apiTpl)) {
    throw new Error("Neither api.js nor api.js.tpl found in extracted web-apps");
  }
  fs.copyFileSync(apiTpl, apiJs);
  console.log("Created api.js from api.js.tpl");
}

if (!hasDocker()) {
  console.error("Docker is not available.");
  console.error(
    "Without Docker, sync the CF-compatible tree from baotlake's published CDN instead:",
  );
  console.error(
    "  node scripts/sync-office-kernel-from-upstream.mjs --dir v10.0.0.169-1 --origin https://office-editor-v10.ziziyi.com --x2t x2t-3",
  );
  console.error(
    "Upstream (https://github.com/baotlake/office-website) keeps only thin *-cf shells in git; heavy sdkjs/web-apps live on office-editor-v10.ziziyi.com.",
  );
  process.exit(2);
}

const work = path.resolve(".tmp-office-kernel", dir);
const publicTarget = path.resolve("./public", dir);
const container = `oo-extract-${Date.now()}`;

console.log(`Pulling ${image} ...`);
run("docker", ["pull", image], { stdio: "inherit" });

console.log("Preparing fonts metadata in a one-shot container...");
run(
  "docker",
  [
    "run",
    "--name",
    container,
    "--entrypoint",
    "bash",
    image,
    "-lc",
    "documentserver-generate-allfonts.sh false || true",
  ],
  { stdio: "inherit" },
);

try {
  rmDir(work);
  fs.mkdirSync(work, { recursive: true });

  const sdkHost = path.join(work, "sdkjs");
  const webHost = path.join(work, "web-apps");
  fs.mkdirSync(sdkHost, { recursive: true });
  fs.mkdirSync(webHost, { recursive: true });

  console.log("Copying sdkjs + web-apps...");
  run(
    "docker",
    ["cp", `${container}:/var/www/onlyoffice/documentserver/sdkjs/.`, sdkHost],
    { stdio: "inherit" },
  );
  run(
    "docker",
    [
      "cp",
      `${container}:/var/www/onlyoffice/documentserver/web-apps/.`,
      webHost,
    ],
    { stdio: "inherit" },
  );

  trimHelpLocales(webHost);
  ensureApiJs(webHost);

  if (fs.existsSync(publicTarget)) {
    console.log(`Replacing existing public/${dir}`);
    rmDir(publicTarget);
  }
  fs.mkdirSync(publicTarget, { recursive: true });
  fs.cpSync(sdkHost, path.join(publicTarget, "sdkjs"), { recursive: true });
  fs.cpSync(webHost, path.join(publicTarget, "web-apps"), { recursive: true });

  const apiPath = path.join(
    publicTarget,
    "web-apps/apps/api/documents/api.js",
  );
  if (fs.existsSync(apiPath)) {
    const head = fs.readFileSync(apiPath, "utf8").slice(0, 400);
    const m = head.match(/Version:\s*([0-9.]+)\s*\(build:(\d+)\)/);
    if (m) {
      console.log(`Detected api.js Version ${m[1]} (build:${m[2]})`);
      console.log(
        `Pin with: node scripts/pin-office-kernel.mjs --dir ${dir} --version ${m[1]} --build ${m[2]}`,
      );
    }
  }

  console.log(`Extracted to public/${dir}`);
  console.log("Fonts intentionally skipped (Functions/R2).");
  console.log("Next: pnpm kernel:check && pnpm build && pnpm deploy:preview");
} finally {
  spawnSync("docker", ["rm", "-f", container], { encoding: "utf8" });
  rmDir(path.resolve(".tmp-office-kernel"));
}
