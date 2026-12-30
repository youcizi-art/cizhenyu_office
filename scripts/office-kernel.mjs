/**
 * Mirror of `functions/lib/office-kernel.ts` for Node maintenance scripts.
 * Keep these values in sync when pinning a new OnlyOffice static tree.
 *
 * Prefer: node scripts/pin-office-kernel.mjs --dir ... --version ... --build ...
 */
export const OFFICE_KERNEL = {
  dir: process.env.OFFICE_KERNEL_DIR || "v10.0.0.169-1",
  buildVersion: process.env.OFFICE_KERNEL_BUILD_VERSION || "10.0.0",
  buildNumber: Number(process.env.OFFICE_KERNEL_BUILD_NUMBER || 169),
  upstreamOrigin:
    process.env.OFFICE_EDITOR_UPSTREAM || "https://office-editor-v10.ziziyi.com",
};

export const OFFICE_KERNEL_ROOT = `/${OFFICE_KERNEL.dir}`;
