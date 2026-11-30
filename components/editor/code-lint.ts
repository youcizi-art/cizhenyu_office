"use client";

import type { Extension } from "@codemirror/state";
import { extensionFromFileName } from "@/components/editor/code-file-types";

/**
 * Build lint extensions for the current file. Loaded dynamically so Office
 * editor routes do not pay the CodeMirror lint / JSON linter cost upfront.
 */
export async function buildLintExtensions(fileName: string): Promise<Extension[]> {
  const ext = extensionFromFileName(fileName);
  const { linter, lintGutter } = await import("@codemirror/lint");

  if (ext === "json") {
    const { jsonParseLinter } = await import("@codemirror/lang-json");
    return [lintGutter(), linter(jsonParseLinter())];
  }

  // Surface Lezer syntax errors for languages that ship a parser.
  const syntaxLintable = new Set([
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
    "xml",
    "yml",
    "yaml",
    "php",
    "py",
    "sql",
  ]);

  if (!syntaxLintable.has(ext)) {
    return [];
  }

  const { syntaxTree } = await import("@codemirror/language");

  return [
    lintGutter(),
    linter((view) => {
      const diagnostics: {
        from: number;
        to: number;
        severity: "error";
        message: string;
      }[] = [];
      syntaxTree(view.state).iterate({
        enter(node) {
          if (node.type.isError) {
            diagnostics.push({
              from: node.from,
              to: Math.max(node.to, node.from + 1),
              severity: "error",
              message: "Syntax error",
            });
          }
        },
      });
      return diagnostics;
    }),
  ];
}
