/**
 * Pin the OnlyOffice static kernel directory/version in both config mirrors.
 *
 * Usage:
 *   node scripts/pin-office-kernel.mjs --dir v9.4.0-1 --version 9.4.0 --build 1
 *   node scripts/pin-office-kernel.mjs --dir v9.3.0.24-1 --version 9.3.0 --build 9
 */
import fs from "fs";
import path from "path";

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const dir = arg("dir");
const buildVersion = arg("version");
const buildNumber = Number(arg("build"));
const upstreamOrigin = arg(
  "upstream",
  "https://office-editor.ziziyi.com",
);

if (!dir || !buildVersion || !Number.isFinite(buildNumber)) {
  console.error(
    "Usage: node scripts/pin-office-kernel.mjs --dir <vX.Y...> --version <X.Y.Z> --build <n>",
  );
  process.exit(1);
}

if (!/^v\d+(?:\.\d+)*(?:[.-]\w+)*$/.test(dir)) {
  console.error(`Invalid kernel dir: ${dir}`);
  process.exit(1);
}

const publicKernel = path.resolve("./public", dir);
if (!fs.existsSync(publicKernel)) {
  console.warn(
    `Warning: public/${dir} does not exist yet. Pinning config only.`,
  );
}

const tsPath = path.resolve("./functions/lib/office-kernel.ts");
const mjsPath = path.resolve("./scripts/office-kernel.mjs");

const tsSource = `/**
 * OnlyOffice browser kernel pin for Cloudflare Pages.
 *
 * Keep this as the single source of truth for the static asset directory
 * under \`public/\` and for font upstream fallbacks. Switch versions by
 * changing these values (and deploying the matching trimmed asset tree)
 * without scattering hardcoded paths across the app.
 *
 * Prefer: node scripts/pin-office-kernel.mjs --dir ... --version ... --build ...
 */
export const OFFICE_KERNEL: {
  /** Directory name under \`public/\` and URL prefix without leading slash. */
  dir: string;
  /** DocsAPI / license handshake version string. */
  buildVersion: string;
  /** License/auth build number sent by EditorServer. */
  buildNumber: number;
  /** Upstream host used when a font is missing from R2. */
  upstreamOrigin: string;
} = {
  dir: ${JSON.stringify(dir)},
  buildVersion: ${JSON.stringify(buildVersion)},
  buildNumber: ${buildNumber},
  upstreamOrigin: ${JSON.stringify(upstreamOrigin)},
};

export const OFFICE_KERNEL_ROOT = \`/\${OFFICE_KERNEL.dir}\`;

/** True for versioned public kernel folders like \`v9.3.0.24-1\` or \`v10.0.0-1\`. */
export function isOfficeKernelDir(value: string | undefined | null): boolean {
  return typeof value === "string" && /^v\\d+(?:\\.\\d+)*(?:[.-]\\w+)*$/.test(value);
}

export function officeFontUpstreamUrl(fontId: string, kernelDir = OFFICE_KERNEL.dir): string {
  const safeId = fontId.replace(/^\\/+/, "");
  return \`\${OFFICE_KERNEL.upstreamOrigin}/\${kernelDir}/fonts/\${safeId}\`;
}
`;

const mjsSource = `/**
 * Mirror of \`functions/lib/office-kernel.ts\` for Node maintenance scripts.
 * Keep these values in sync when pinning a new OnlyOffice static tree.
 *
 * Prefer: node scripts/pin-office-kernel.mjs --dir ... --version ... --build ...
 */
export const OFFICE_KERNEL = {
  dir: process.env.OFFICE_KERNEL_DIR || ${JSON.stringify(dir)},
  buildVersion: process.env.OFFICE_KERNEL_BUILD_VERSION || ${JSON.stringify(buildVersion)},
  buildNumber: Number(process.env.OFFICE_KERNEL_BUILD_NUMBER || ${buildNumber}),
  upstreamOrigin:
    process.env.OFFICE_EDITOR_UPSTREAM || ${JSON.stringify(upstreamOrigin)},
};

export const OFFICE_KERNEL_ROOT = \`/\${OFFICE_KERNEL.dir}\`;
`;

fs.writeFileSync(tsPath, tsSource, "utf8");
fs.writeFileSync(mjsPath, mjsSource, "utf8");

console.log(`Pinned OnlyOffice kernel:`);
console.log(`  dir:          ${dir}`);
console.log(`  buildVersion: ${buildVersion}`);
console.log(`  buildNumber:  ${buildNumber}`);
console.log(`  upstream:     ${upstreamOrigin}`);
console.log(`Updated:`);
console.log(`  - functions/lib/office-kernel.ts`);
console.log(`  - scripts/office-kernel.mjs`);
console.log(`Next: pnpm kernel:check && pnpm build && pnpm deploy:preview`);
