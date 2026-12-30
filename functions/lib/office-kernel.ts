/**
 * OnlyOffice browser kernel pin for Cloudflare Pages.
 *
 * Keep this as the single source of truth for the static asset directory
 * under `public/` and for font upstream fallbacks. Switch versions by
 * changing these values (and deploying the matching trimmed asset tree)
 * without scattering hardcoded paths across the app.
 *
 * Prefer: node scripts/pin-office-kernel.mjs --dir ... --version ... --build ...
 */
export const OFFICE_KERNEL: {
  /** Directory name under `public/` and URL prefix without leading slash. */
  dir: string;
  /** DocsAPI / license handshake version string. */
  buildVersion: string;
  /** License/auth build number sent by EditorServer. */
  buildNumber: number;
  /** Upstream host used when a font is missing from R2. */
  upstreamOrigin: string;
} = {
  dir: "v10.0.0.169-1",
  buildVersion: "10.0.0",
  buildNumber: 169,
  upstreamOrigin: "https://office-editor-v10.ziziyi.com",
};

export const OFFICE_KERNEL_ROOT = `/${OFFICE_KERNEL.dir}`;

/** True for versioned public kernel folders like `v9.3.0.24-1` or `v10.0.0-1`. */
export function isOfficeKernelDir(value: string | undefined | null): boolean {
  return typeof value === "string" && /^v\d+(?:\.\d+)*(?:[.-]\w+)*$/.test(value);
}

export function officeFontUpstreamUrl(fontId: string, kernelDir = OFFICE_KERNEL.dir): string {
  const safeId = fontId.replace(/^\/+/, "");
  return `${OFFICE_KERNEL.upstreamOrigin}/${kernelDir}/fonts/${safeId}`;
}
