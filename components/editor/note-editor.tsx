"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  filterSuggestionItems,
  insertOrUpdateBlockForSlashMenu,
} from "@blocknote/core";
import {
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
  useCreateBlockNote,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { MantineProvider } from "@mantine/core";
import { useTheme } from "next-themes";
import { Columns2, FileDown, Info, Link2, Table2 } from "lucide-react";
import { toast } from "sonner";
import "@blocknote/core/fonts/inter.css";
import "@mantine/core/styles.css";
import "@blocknote/mantine/style.css";
/** Must load after Mantine/BlockNote CSS to undo global body/button pollution. */
import "./note-editor-scope.css";
import { useExtracted } from "@/hooks/use-i18n";
import { parseNoteDocument, serializeNoteDocument } from "@/lib/note-document";
import { uploadNoteAsset } from "@/lib/api";
import { noteEditorSchema } from "@/components/editor/note/note-schema";
import {
  NoteEmbedProvider,
  useNoteEmbedContext,
} from "@/components/editor/note/note-embed-context";

interface NoteEditorProps {
  initialContent: string;
  readOnly?: boolean;
  /** Used when exporting Markdown filename. */
  fileName?: string;
  /** Category for newly created embedded .table files. */
  defaultCategoryId?: string | null;
  /**
   * When false, hide embed slash item and stub existing embeds.
   * Defaults to parent context (false inside embedded table row notes).
   */
  allowEmbeddedTables?: boolean;
  /** Anonymous share preview: load embedded .table without auth. */
  loadEmbeddedTableContent?: (tableFileId: string) => Promise<string>;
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
  defaultCategoryId = null,
  allowEmbeddedTables,
  loadEmbeddedTableContent,
  onChange,
  onSave,
}: NoteEditorProps) {
  const t = useExtracted();
  const parentEmbed = useNoteEmbedContext();
  const resolvedAllowEmbeds =
    allowEmbeddedTables ?? parentEmbed.allowEmbeddedTables;

  const { resolvedTheme } = useTheme();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const allowEmbedsRef = useRef(resolvedAllowEmbeds);
  allowEmbedsRef.current = resolvedAllowEmbeds;

  const initialBlocks = useMemo(
    () => parseNoteDocument(initialContent),
    [initialContent]
  );

  const editor = useCreateBlockNote({
    schema: noteEditorSchema,
    initialContent: initialBlocks,
    uploadFile: async (file: File) => {
      try {
        const result = await uploadNoteAsset(file);
        return result.url;
      } catch (err) {
        toast.error(
          String(err).replace(/^Error:\s*/, "") ||
            t({
              id: "NoteMediaUploadFailed",
              message: "Failed to upload media",
            })
        );
        throw err;
      }
    },
  });

  useEffect(() => {
    return editor.onChange(() => {
      if (readOnly) return;
      onChangeRef.current?.(serializeNoteDocument(editor.document as never));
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

  const getSlashMenuItems = useCallback(
    async (query: string) => {
      const defaults = getDefaultReactSlashMenuItems(editor);

      const calloutItem = {
        title: t({ id: "CalloutSlashTitle", message: "Callout" }),
        subtext: t({
          id: "CalloutSlashSubtext",
          message: "Highlighted tip, warning, or info box",
        }),
        aliases: ["callout", "alert", "tip", "warning", "info", "highlight"],
        group: t({ id: "CalloutSlashGroup", message: "Blocks" }),
        icon: <Info size={18} />,
        onItemClick: () => {
          insertOrUpdateBlockForSlashMenu(editor, {
            type: "callout",
            props: { calloutType: "info" },
          });
        },
      };

      const bookmarkItem = {
        title: t({ id: "BookmarkSlashTitle", message: "Bookmark" }),
        subtext: t({
          id: "BookmarkSlashSubtext",
          message: "Link card with title and cover image",
        }),
        aliases: ["bookmark", "link", "url", "unfurl", "embedlink"],
        group: t({ id: "CalloutSlashGroup", message: "Blocks" }),
        icon: <Link2 size={18} />,
        onItemClick: () => {
          insertOrUpdateBlockForSlashMenu(editor, {
            type: "bookmark",
            props: {
              url: "",
              title: "",
              description: "",
              image: "",
              favicon: "",
              siteName: "",
            },
          });
        },
      };

      const columnsItem = {
        title: t({ id: "ColumnsSlashTitle", message: "Columns" }),
        subtext: t({
          id: "ColumnsSlashSubtext",
          message: "Side-by-side layout for product details",
        }),
        aliases: ["columns", "column", "layout", "multirow", "split"],
        group: t({ id: "CalloutSlashGroup", message: "Blocks" }),
        icon: <Columns2 size={18} />,
        onItemClick: () => {
          insertOrUpdateBlockForSlashMenu(editor, {
            type: "columns",
            props: { count: "2", col0: "", col1: "", col2: "" },
          });
        },
      };

      const extras = [calloutItem, bookmarkItem, columnsItem];

      if (allowEmbedsRef.current) {
        extras.push({
          title: t({
            id: "EmbeddedTableSlashTitle",
            message: "Embed Data Table",
          }),
          subtext: t({
            id: "EmbeddedTableSlashSubtext",
            message: "Link an existing .table file and edit it inline",
          }),
          aliases: ["table", "datatable", "embedtable", "systemtable", ".table"],
          group: t({ id: "EmbeddedTableSlashGroup", message: "Embed" }),
          icon: <Table2 size={18} />,
          onItemClick: () => {
            insertOrUpdateBlockForSlashMenu(editor, {
              type: "embeddedTable",
              props: {
                tableFileId: "",
                tableName: "",
              },
            });
          },
        } as typeof calloutItem);
      }

      return filterSuggestionItems([...defaults, ...extras], query);
    },
    [editor, t]
  );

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
  const embedContext = useMemo(
    () => ({
      readOnly,
      defaultCategoryId,
      allowEmbeddedTables: resolvedAllowEmbeds,
      // Preserve ancestor chain / depth from parent (e.g. inside an embedded table).
      ancestorTableIds: parentEmbed.ancestorTableIds,
      embedDepth: parentEmbed.embedDepth,
      loadEmbeddedTableContent:
        loadEmbeddedTableContent ?? parentEmbed.loadEmbeddedTableContent,
    }),
    [
      readOnly,
      defaultCategoryId,
      resolvedAllowEmbeds,
      parentEmbed.ancestorTableIds,
      parentEmbed.embedDepth,
      parentEmbed.loadEmbeddedTableContent,
      loadEmbeddedTableContent,
    ]
  );

  return (
    <NoteEmbedProvider value={embedContext}>
      <MantineProvider
        forceColorScheme={theme}
        cssVariablesSelector=".note-editor-root"
        withGlobalClasses={false}
      >
        <div className="note-editor-root h-full w-full overflow-auto bg-background flex flex-col">
          <div className="sticky top-0 z-10 flex h-7 shrink-0 items-center justify-end gap-1 border-b border-border/60 bg-background/95 px-3 backdrop-blur-md md:px-6">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="note-chrome-btn inline-flex h-5 items-center gap-1 rounded border border-border/80 bg-background px-1.5 text-[10px] font-medium leading-none text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              style={{ fontSize: "10px", lineHeight: 1.2 }}
              title={t({
                id: "ExportAsMarkdown",
                message: "Export as Markdown",
              })}
            >
              <FileDown className="h-3 w-3 shrink-0" aria-hidden />
              <span style={{ fontSize: "10px" }}>
                {t({ id: "ExportAsMarkdown", message: "Export as Markdown" })}
              </span>
            </button>
          </div>
          <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8">
            <BlockNoteView
              editor={editor}
              editable={!readOnly}
              theme={theme}
              slashMenu={false}
              className="min-h-[60vh]"
            >
              <SuggestionMenuController
                triggerCharacter="/"
                getItems={getSlashMenuItems}
              />
            </BlockNoteView>
          </div>
        </div>
      </MantineProvider>
    </NoteEmbedProvider>
  );
}
