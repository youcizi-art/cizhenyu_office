import type { DocumentType } from "../types";

/** Official share-render kit declared on GET /api/share/:token/json */
export interface ShareCdn {
  version: string;
  renderer: "md" | "note" | "table";
  css: string[];
  scripts: string[];
  entry: "CizhenyuShareRender.mount";
}

const RENDER_KIT_VERSION = "1";
const ENTRY = "CizhenyuShareRender.mount" as const;

function kitUrls(base: string, name: "md" | "note" | "table") {
  const prefix = `${base}/share-render/v${RENDER_KIT_VERSION}/${name}`;
  return {
    css: [`${prefix}.css`],
    scripts: [`${prefix}.js`],
  };
}

/**
 * Build official CDN manifest for previewable types.
 * md also lists Vditor assets; note/table are self-contained kits.
 */
export function resolveShareCdn(
  origin: string,
  type: DocumentType
): ShareCdn | null {
  const base = origin.replace(/\/$/, "");

  if (type === "md") {
    const kit = kitUrls(base, "md");
    return {
      version: RENDER_KIT_VERSION,
      renderer: "md",
      css: [`${base}/vditor/dist/index.css`, ...kit.css],
      scripts: [`${base}/vditor/dist/method.min.js`, ...kit.scripts],
      entry: ENTRY,
    };
  }

  if (type === "note") {
    const kit = kitUrls(base, "note");
    return {
      version: RENDER_KIT_VERSION,
      renderer: "note",
      css: kit.css,
      scripts: kit.scripts,
      entry: ENTRY,
    };
  }

  if (type === "table") {
    const kit = kitUrls(base, "table");
    return {
      version: RENDER_KIT_VERSION,
      renderer: "table",
      // Optional: load note kit first for richer row-note HTML via renderNoteBlocks.
      css: [
        `${base}/share-render/v${RENDER_KIT_VERSION}/note.css`,
        ...kit.css,
      ],
      scripts: [
        `${base}/share-render/v${RENDER_KIT_VERSION}/note.js`,
        ...kit.scripts,
      ],
      entry: ENTRY,
    };
  }

  return null;
}
