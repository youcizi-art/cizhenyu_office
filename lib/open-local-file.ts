import { detectFileType } from "@/lib/document-types";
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

/** sessionStorage bridge for opening local text docs into /editor */
export const LOCAL_TEXT_DRAFT_KEY = "cizhenyu.editor.localTextDraft";

export type LocalTextDraftType = "md" | "note" | "table";

export interface LocalTextDraft {
  name: string;
  type: LocalTextDraftType;
  content: string;
}

export function stashLocalTextDraft(draft: LocalTextDraft): void {
  sessionStorage.setItem(LOCAL_TEXT_DRAFT_KEY, JSON.stringify(draft));
}

export function consumeLocalTextDraft(): LocalTextDraft | null {
  try {
    const raw = sessionStorage.getItem(LOCAL_TEXT_DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(LOCAL_TEXT_DRAFT_KEY);
    const parsed = JSON.parse(raw) as LocalTextDraft;
    if (
      !parsed?.name ||
      (parsed.type !== "md" && parsed.type !== "note" && parsed.type !== "table")
    ) {
      return null;
    }
    return {
      ...parsed,
      content: typeof parsed.content === "string" ? parsed.content : "",
    };
  } catch {
    return null;
  }
}

export type OpenLocalFileResult =
  | { ok: true; route: "/editor" | "/editor?local=1" }
  | { ok: false; reason: "unsupported" };

export function isSupportedLocalFileName(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (OFFICE_EXTS.has(ext)) return true;
  if (ext === "md" || ext === "markdown") return true;
  if (ext === "note") return true;
  if (ext === "table") return true;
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
  if (detected === "md" || detected === "note" || detected === "table") {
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
