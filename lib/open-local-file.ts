import { detectFileType } from "@/lib/document-types";
import { isCodeFileName, stashLocalTextDraft } from "@/components/editor/code-file-types";
import type { EditorServer } from "@/utils/editor/server";

/** Extensions OnlyOffice spreadsheet/word/slide/pdf can open in this app. */
const OFFICE_EXTS = new Set([
  "docx",
  "doc",
  "xlsx",
  "xls",
  "csv",
  "pptx",
  "ppt",
  "pdf",
]);

export type OpenLocalFileResult =
  | { ok: true; route: "/editor" | "/editor?local=1" }
  | { ok: false; reason: "unsupported" };

export function isSupportedLocalFileName(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (OFFICE_EXTS.has(ext)) return true;
  if (ext === "md" || ext === "markdown") return true;
  if (ext === "note") return true;
  if (ext === "table") return true;
  if (isCodeFileName(fileName)) return true;
  return false;
}

/**
 * Open a local file in the appropriate editor.
 * Rejects unsupported extensions so callers never navigate to /editor with invalid fileType.
 */
export async function openLocalFile(
  file: File,
  server: EditorServer,
): Promise<OpenLocalFileResult> {
  if (!isSupportedLocalFileName(file.name)) {
    return { ok: false, reason: "unsupported" };
  }

  const detected = detectFileType(file.name);
  if (detected === "code" || detected === "md" || detected === "note" || detected === "table") {
    const content = await file.text();
    stashLocalTextDraft({
      name: file.name,
      type: detected,
      content,
    });
    return { ok: true, route: "/editor?local=1" };
  }

  if (detected === "other") {
    return { ok: false, reason: "unsupported" };
  }

  await server.open(file);
  return { ok: true, route: "/editor" };
}
