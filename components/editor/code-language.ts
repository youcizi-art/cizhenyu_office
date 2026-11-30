"use client";

import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { xml } from "@codemirror/lang-xml";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { php } from "@codemirror/lang-php";
import type { Extension } from "@codemirror/state";
import { extensionFromFileName } from "@/components/editor/code-file-types";

export { extensionFromFileName } from "@/components/editor/code-file-types";

export type PrettierParserId =
  | "babel"
  | "typescript"
  | "json"
  | "html"
  | "css"
  | "yaml";

/** Sync language support for common source/config extensions. */
export function languageExtensionForFile(fileName: string): Extension[] {
  const ext = extensionFromFileName(fileName);
  switch (ext) {
    case "js":
    case "mjs":
    case "cjs":
    case "jsx":
      return [javascript({ jsx: true })];
    case "ts":
    case "tsx":
      return [javascript({ jsx: true, typescript: true })];
    case "json":
      return [json()];
    case "html":
    case "htm":
      return [html()];
    case "css":
    case "scss":
    case "less":
      return [css()];
    case "py":
      return [python()];
    case "xml":
      return [xml()];
    case "sql":
      return [sql()];
    case "yml":
    case "yaml":
      return [yaml()];
    case "php":
      return [php()];
    default:
      // txt/log/ini/env/toml/go/rs/java/... — plain text mode
      return [];
  }
}

export function prettierParserForExt(ext: string): PrettierParserId | null {
  switch (ext) {
    case "js":
    case "mjs":
    case "cjs":
    case "jsx":
      return "babel";
    case "ts":
    case "tsx":
      return "typescript";
    case "json":
      return "json";
    case "html":
    case "htm":
      return "html";
    case "css":
    case "scss":
    case "less":
      return "css";
    case "yml":
    case "yaml":
      return "yaml";
    default:
      return null;
  }
}

export function supportsJsonTools(fileName: string): boolean {
  return extensionFromFileName(fileName) === "json";
}

export function supportsPrettierFormat(fileName: string): boolean {
  return prettierParserForExt(extensionFromFileName(fileName)) !== null;
}
