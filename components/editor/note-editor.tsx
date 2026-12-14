"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { MantineProvider } from "@mantine/core";
import { useTheme } from "next-themes";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "@mantine/core/styles.css";
import { useExtracted } from "@/hooks/use-i18n";
import { parseNoteDocument, serializeNoteDocument } from "@/lib/note-document";
import { uploadNoteAsset } from "@/lib/api";

interface NoteEditorProps {
  initialContent: string;
  readOnly?: boolean;
  /** Used when exporting Markdown filename. */
  fileName?: string;
  onChange?: (content: string) => void;
  onSave?: () => void;
}

/**
 * BlockNote-based smart note editor (.note).
 * Client-only; parent should mount after content is ready (same pattern as Markdown/Code).
 */
export function NoteEditor({
  initialContent,
  readOnly = false,
  fileName,
  onChange,
  onSave,
}: NoteEditorProps) {
  const t = useExtracted();
  const { resolvedTheme } = useTheme();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const initialBlocks = useMemo(
    () => parseNoteDocument(initialContent),
    [initialContent]
  );

  const editor = useCreateBlockNote({
    initialContent: initialBlocks,
    uploadFile: async (file: File) => {
      try {
        const result = await uploadNoteAsset(file);
        return result.url;
      } catch (err) {
        toast.error(
          String(err).replace(/^Error:\s*/, "") ||
            t({ id: "NoteImageUploadFailed", message: "Failed to upload image" })
        );
        throw err;
      }
    },
  });

  useEffect(() => {
    return editor.onChange(() => {
      if (readOnly) return;
      onChangeRef.current?.(serializeNoteDocument(editor.document));
    });
  }, [editor, readOnly]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSaveRef.current?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleExportMarkdown = () => {
    try {
      const markdown = editor.blocksToMarkdownLossy(editor.document);
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const base =
        (fileName || "smart-note").replace(/\.note$/i, "").replace(/\.md$/i, "") ||
        "smart-note";
      a.download = `${base}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(
        t({
          id: "NoteMarkdownExported",
          message: "Exported as Markdown (some formatting may be simplified)",
        })
      );
    } catch (err) {
      toast.error(
        t({ id: "NoteMarkdownExportFailed", message: "Failed to export Markdown: " }) +
          String(err)
      );
    }
  };

  const theme = resolvedTheme === "dark" ? "dark" : "light";

  return (
    <MantineProvider forceColorScheme={theme}>
      <div className="note-editor-root h-full w-full overflow-auto bg-background flex flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-end gap-2 border-b border-border/60 bg-background/90 px-4 py-2 backdrop-blur-md md:px-8">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            title={t({
              id: "ExportAsMarkdown",
              message: "Export as Markdown",
            })}
          >
            <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
            <span>
              {t({ id: "ExportAsMarkdown", message: "Export as Markdown" })}
            </span>
          </button>
        </div>
        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:px-8">
          <BlockNoteView
            editor={editor}
            editable={!readOnly}
            theme={theme}
            className="min-h-[60vh]"
          />
        </div>
      </div>
    </MantineProvider>
  );
}
