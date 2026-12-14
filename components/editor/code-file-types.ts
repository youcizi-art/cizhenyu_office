/**
 * Single source of truth for code/text file extensions.
 * Used by detectFileType, MIME map alignment, language mode, and create UX.
 */

export const CODE_EXTENSIONS = [
  "txt",
  "log",
  "json",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "html",
  "htm",
  "css",
  "scss",
  "less",
  "php",
  "xml",
  "yml",
  "yaml",
  "toml",
  "ini",
  "env",
  "sql",
  "sh",
  "bash",
  "zsh",
  "ps1",
  "bat",
  "cmd",
  "py",
  "go",
  "rs",
  "java",
  "kt",
  "c",
  "h",
  "cpp",
  "hpp",
  "cs",
  "rb",
  "swift",
] as const;

export type CodeExtension = (typeof CODE_EXTENSIONS)[number];

export const CODE_SPECIAL_BASENAMES = ["dockerfile", "makefile"] as const;

/** Quick-pick extensions when creating a new code file. */
export const CODE_CREATE_EXTENSIONS = [
  "txt",
  "js",
  "ts",
  "html",
  "css",
  "php",
  "json",
  "py",
  "sql",
] as const;

export const CODE_CREATE_EXT_STORAGE_KEY = "cizhenyu.code.createExt";

const CODE_EXT_SET = new Set<string>(CODE_EXTENSIONS);

export function extensionFromFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() || fileName;
  const lower = base.toLowerCase();
  if (lower === "dockerfile") return "dockerfile";
  if (lower === "makefile") return "makefile";
  return lower.includes(".") ? lower.split(".").pop() || "txt" : "txt";
}

export function isCodeFileName(fileName: string): boolean {
  const base = fileName.split(/[/\\]/).pop() || fileName;
  const lower = base.toLowerCase();
  if ((CODE_SPECIAL_BASENAMES as readonly string[]).includes(lower)) return true;
  const ext = extensionFromFileName(fileName);
  return CODE_EXT_SET.has(ext);
}

export function isKnownCodeExtension(ext: string): boolean {
  const normalized = ext.replace(/^\./, "").toLowerCase();
  return CODE_EXT_SET.has(normalized);
}

export function normalizeCodeExtension(ext: string | null | undefined): string {
  const normalized = (ext || "").replace(/^\./, "").toLowerCase();
  if (isKnownCodeExtension(normalized)) return normalized;
  return "txt";
}

export function getStoredCreateExtension(): string {
  if (typeof window === "undefined") return "txt";
  try {
    return normalizeCodeExtension(localStorage.getItem(CODE_CREATE_EXT_STORAGE_KEY));
  } catch {
    return "txt";
  }
}

export function setStoredCreateExtension(ext: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CODE_CREATE_EXT_STORAGE_KEY, normalizeCodeExtension(ext));
  } catch {
    // ignore quota / private mode
  }
}

/** sessionStorage bridge for opening local code/md into /editor */
export const LOCAL_TEXT_DRAFT_KEY = "cizhenyu.editor.localTextDraft";

export interface LocalTextDraft {
  name: string;
  type: "code" | "md" | "note" | "table";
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
      (parsed.type !== "code" &&
        parsed.type !== "md" &&
        parsed.type !== "note" &&
        parsed.type !== "table")
    ) {
      return null;
    }
    return { ...parsed, content: typeof parsed.content === "string" ? parsed.content : "" };
  } catch {
    return null;
  }
}

export const CODE_MIME_BY_EXT: Record<string, string> = {
  txt: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
  json: "application/json; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  cjs: "text/javascript; charset=utf-8",
  jsx: "text/javascript; charset=utf-8",
  ts: "text/typescript; charset=utf-8",
  tsx: "text/typescript; charset=utf-8",
  css: "text/css; charset=utf-8",
  scss: "text/x-scss; charset=utf-8",
  less: "text/x-less; charset=utf-8",
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  yml: "text/yaml; charset=utf-8",
  yaml: "text/yaml; charset=utf-8",
  toml: "text/plain; charset=utf-8",
  ini: "text/plain; charset=utf-8",
  env: "text/plain; charset=utf-8",
  php: "application/x-httpd-php; charset=utf-8",
  py: "text/x-python; charset=utf-8",
  sql: "application/sql; charset=utf-8",
  sh: "text/x-shellscript; charset=utf-8",
  bash: "text/x-shellscript; charset=utf-8",
  zsh: "text/x-shellscript; charset=utf-8",
  ps1: "text/plain; charset=utf-8",
  bat: "text/plain; charset=utf-8",
  cmd: "text/plain; charset=utf-8",
  go: "text/x-go; charset=utf-8",
  rs: "text/x-rust; charset=utf-8",
  java: "text/x-java-source; charset=utf-8",
  kt: "text/x-kotlin; charset=utf-8",
  c: "text/x-c; charset=utf-8",
  h: "text/x-c; charset=utf-8",
  cpp: "text/x-c++src; charset=utf-8",
  hpp: "text/x-c++hdr; charset=utf-8",
  cs: "text/x-csharp; charset=utf-8",
  rb: "text/x-ruby; charset=utf-8",
  swift: "text/x-swift; charset=utf-8",
};
