"use client";

import React, { useEffect, useMemo, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { useExtracted } from "@/hooks/use-i18n";
import {
  languageExtensionForFile,
  extensionFromFileName,
  supportsJsonTools,
} from "@/components/editor/code-language";
import { beautifyJson, formatCodeText, minifyJson } from "@/components/editor/code-format";
import { buildLintExtensions } from "@/components/editor/code-lint";
import { CodeEditorToolbar } from "@/components/editor/code-editor-toolbar";

interface CodeEditorProps {
  fileName: string;
  initialContent: string;
  readOnly?: boolean;
  onChange?: (content: string) => void;
  onSave?: () => void;
}

export function CodeEditor({
  fileName,
  initialContent,
  readOnly = false,
  onChange,
  onSave,
}: CodeEditorProps) {
  const t = useExtracted();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const langExt = extensionFromFileName(fileName);
  const showJsonTools = supportsJsonTools(fileName);

  const [value, setValue] = useState(initialContent);
  const [lintEnabled, setLintEnabled] = useState(true);
  const [lintExts, setLintExts] = useState<Extension[]>([]);
  const [isFormatting, setIsFormatting] = useState(false);

  useEffect(() => {
    setValue(initialContent);
  }, [initialContent, fileName]);

  useEffect(() => {
    let cancelled = false;
    if (!lintEnabled || readOnly) {
      setLintExts([]);
      return;
    }
    buildLintExtensions(fileName)
      .then((exts) => {
        if (!cancelled) setLintExts(exts);
      })
      .catch(() => {
        if (!cancelled) setLintExts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [fileName, lintEnabled, readOnly]);

  const extensions = useMemo(() => {
    return [
      ...languageExtensionForFile(fileName),
      ...lintExts,
      EditorView.lineWrapping,
      EditorView.theme({
        "&": { height: "100%", fontSize: "13px" },
        ".cm-scroller": {
          overflow: "auto",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        },
        ".cm-content": { padding: "12px 0" },
      }),
      ...(isDark ? [oneDark] : []),
    ];
  }, [fileName, isDark, lintExts]);

  const applyText = (next: string) => {
    setValue(next);
    onChange?.(next);
  };

  const handleFormat = async () => {
    if (readOnly || isFormatting) return;
    setIsFormatting(true);
    try {
      const result = await formatCodeText(fileName, value);
      if (!result.ok) {
        toast.error(
          t({ id: "CodeEditor.FormatFailed", message: "Format failed: " }) + result.message
        );
        return;
      }
      applyText(result.text);
      toast.success(t({ id: "CodeEditor.FormatSuccess", message: "Document formatted" }));
    } finally {
      setIsFormatting(false);
    }
  };

  const handleBeautifyJson = () => {
    if (readOnly) return;
    const result = beautifyJson(value);
    if (!result.ok) {
      toast.error(
        t({ id: "CodeEditor.JsonInvalid", message: "Invalid JSON: " }) + result.message
      );
      return;
    }
    applyText(result.text);
    toast.success(t({ id: "CodeEditor.BeautifySuccess", message: "JSON beautified" }));
  };

  const handleMinifyJson = () => {
    if (readOnly) return;
    const result = minifyJson(value);
    if (!result.ok) {
      toast.error(
        t({ id: "CodeEditor.JsonInvalid", message: "Invalid JSON: " }) + result.message
      );
      return;
    }
    applyText(result.text);
    toast.success(t({ id: "CodeEditor.MinifySuccess", message: "JSON minified" }));
  };

  return (
    <div className="w-full h-full flex flex-col bg-background">
      <div className="shrink-0 px-3 py-1.5 border-b border-border bg-card/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-foreground truncate">{fileName}</span>
          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary">
            {langExt}
          </span>
          {!readOnly && (
            <span className="text-[10px] text-muted-foreground shrink-0 hidden sm:inline">
              {t({ id: "CodeEditor.HintSave", message: "Ctrl+S to save" })}
            </span>
          )}
        </div>
        {!readOnly && (
          <CodeEditorToolbar
            showJsonTools={showJsonTools}
            lintEnabled={lintEnabled}
            isFormatting={isFormatting}
            onFormat={handleFormat}
            onBeautifyJson={handleBeautifyJson}
            onMinifyJson={handleMinifyJson}
            onToggleLint={() => setLintEnabled((v) => !v)}
          />
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        <CodeMirror
          value={value}
          height="100%"
          theme={isDark ? "dark" : "light"}
          editable={!readOnly}
          readOnly={readOnly}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: !readOnly,
            autocompletion: true,
            searchKeymap: true,
          }}
          extensions={extensions}
          onChange={(val) => {
            if (readOnly) return;
            setValue(val);
            onChange?.(val);
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
              e.preventDefault();
              onSave?.();
              return;
            }
            if (e.altKey && e.shiftKey && e.key.toLowerCase() === "f") {
              e.preventDefault();
              void handleFormat();
            }
          }}
          className="h-full text-sm [&_.cm-editor]:h-full [&_.cm-editor]:outline-none"
        />
      </div>
    </div>
  );
}
