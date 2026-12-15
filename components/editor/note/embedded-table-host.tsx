"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, ExternalLink, Loader2, Table2 } from "lucide-react";
import type { BlockNoteEditor } from "@blocknote/core";
import { toast } from "sonner";
import { useExtracted } from "@/hooks/use-i18n";
import {
  getDocumentContentBlob,
  updateDocumentContent,
} from "@/lib/api";
import {
  NoteEmbedProvider,
  shouldBlockEmbeddedTable,
  useNoteEmbedContext,
} from "./note-embed-context";
import {
  TablePickerModal,
  type TablePickerSelection,
} from "./table-picker-modal";

const TableModule = dynamic(
  () =>
    import("@/components/editor/table/table-module").then((m) => m.TableModule),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    ),
  }
);

export interface EmbeddedTableBlockProps {
  tableFileId: string;
  tableName: string;
}

interface EmbeddedTableHostProps {
  block: {
    id: string;
    props: EmbeddedTableBlockProps;
  };
  editor: BlockNoteEditor<any, any, any>;
}

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; content: string; name: string }
  | { status: "error"; message: string };

function EmbedBlockedState({
  reason,
  tableFileId,
  tableName,
}: {
  reason: "disabled" | "cycle" | "depth";
  tableFileId: string;
  tableName: string;
}) {
  const t = useExtracted();
  const message =
    reason === "cycle"
      ? t({
          id: "EmbeddedTableCycleBlocked",
          message:
            "Circular embed blocked: this table is already open above. Open it in the full editor instead.",
        })
      : reason === "depth"
        ? t({
            id: "EmbeddedTableDepthBlocked",
            message:
              "Nested table embeds are limited to one level to keep the editor stable.",
          })
        : t({
            id: "EmbeddedTableDisabledInRowNote",
            message:
              "Table embeds are disabled inside row notes to prevent recursive editors.",
          });

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
      <AlertTriangle className="h-5 w-5 text-amber-500" />
      <p className="text-sm text-muted-foreground max-w-sm">{message}</p>
      {tableFileId ? (
        <a
          href={`/editor?id=${encodeURIComponent(tableFileId)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted transition-colors"
        >
          <ExternalLink className="h-3 w-3" />
          {tableName ||
            t({ id: "EmbeddedTableOpenFull", message: "Open full editor" })}
        </a>
      ) : null}
    </div>
  );
}

/**
 * Renders a live TableModule bound to a .table document id stored on the block.
 * Guards against self/cyclic embeds and nested depth that would crash the UI
 * or cause dual-instance save races on the same table file.
 */
export function EmbeddedTableHost({ block, editor }: EmbeddedTableHostProps) {
  const t = useExtracted();
  const embedCtx = useNoteEmbedContext();
  const { readOnly, defaultCategoryId } = embedCtx;
  const tableFileId = block.props.tableFileId || "";
  const cachedName = block.props.tableName || "";

  const blockReason = shouldBlockEmbeddedTable(tableFileId, embedCtx);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>({ status: "idle" });
  const [reloadToken, setReloadToken] = useState(0);

  const canEdit =
    !readOnly && editor.isEditable && embedCtx.allowEmbeddedTables;
  const canMountLiveTable = Boolean(tableFileId) && !blockReason;

  useEffect(() => {
    if (!canMountLiveTable) {
      setLoadState({ status: "idle" });
      return;
    }

    let cancelled = false;
    setLoadState({ status: "loading" });

    (async () => {
      try {
        let content: string;
        if (embedCtx.loadEmbeddedTableContent) {
          content = await embedCtx.loadEmbeddedTableContent(tableFileId);
        } else {
          const blob = await getDocumentContentBlob(tableFileId);
          content = await blob.text();
        }
        if (cancelled) return;
        setLoadState({
          status: "ready",
          content,
          name: cachedName || "Data Table",
        });
      } catch (err) {
        if (cancelled) return;
        setLoadState({
          status: "error",
          message:
            String(err).replace(/^Error:\s*/, "") ||
            t({
              id: "EmbeddedTableLoadFailed",
              message: "Failed to load embedded table",
            }),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    canMountLiveTable,
    tableFileId,
    cachedName,
    reloadToken,
    t,
    embedCtx.loadEmbeddedTableContent,
  ]);

  const nestedEmbedValue = useMemo(
    () => ({
      ancestorTableIds: tableFileId
        ? [...embedCtx.ancestorTableIds, tableFileId]
        : embedCtx.ancestorTableIds,
      embedDepth: embedCtx.embedDepth + 1,
      // Row notes under this table must not mount further live embeds.
      allowEmbeddedTables: false,
    }),
    [embedCtx.ancestorTableIds, embedCtx.embedDepth, tableFileId]
  );

  const updateBlockProps = useCallback(
    (selection: TablePickerSelection) => {
      if (embedCtx.ancestorTableIds.includes(selection.id)) {
        toast.error(
          t({
            id: "EmbeddedTableCycleBlocked",
            message:
              "Circular embed blocked: this table is already open above. Open it in the full editor instead.",
          })
        );
        return;
      }
      editor.updateBlock(block, {
        type: "embeddedTable",
        props: {
          tableFileId: selection.id,
          tableName: selection.name,
        },
      });
    },
    [editor, block, embedCtx.ancestorTableIds, t]
  );

  const handlePersist = useCallback(
    async (serialized: string) => {
      if (!tableFileId || readOnly) return;
      const encoder = new TextEncoder();
      const buffer = encoder.encode(serialized);
      await updateDocumentContent(tableFileId, buffer.buffer as ArrayBuffer);
    },
    [tableFileId, readOnly]
  );

  const handlePersistError = useCallback(
    (err: unknown) => {
      toast.error(
        String(err).replace(/^Error:\s*/, "") ||
          t({
            id: "EmbeddedTableSaveFailed",
            message: "Failed to save embedded table",
          })
      );
    },
    [t]
  );

  const displayName =
    (loadState.status === "ready" ? loadState.name : cachedName) ||
    t({ id: "TypeDataTable", message: "Data Table" });

  return (
    <div
      className="bn-embedded-table my-3 w-full rounded-xl border border-border bg-card overflow-hidden"
      contentEditable={false}
      data-table-file-id={tableFileId || undefined}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Table2 className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-foreground">
              {displayName}
            </div>
            <div className="truncate text-[10px] text-muted-foreground">
              {t({
                id: "EmbeddedTableBadge",
                message: "Linked data table",
              })}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted transition-colors cursor-pointer"
            >
              {tableFileId
                ? t({ id: "EmbeddedTableChange", message: "Change" })
                : t({ id: "EmbeddedTableChoose", message: "Choose table" })}
            </button>
          )}
          {tableFileId && (
            <a
              href={`/editor?id=${encodeURIComponent(tableFileId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted transition-colors"
              title={t({
                id: "EmbeddedTableOpenFull",
                message: "Open full editor",
              })}
            >
              <ExternalLink className="h-3 w-3" />
              <span className="hidden sm:inline">
                {t({ id: "EmbeddedTableOpenFull", message: "Open full editor" })}
              </span>
            </a>
          )}
        </div>
      </div>

      <div className="h-[min(420px,65vh)] min-h-[240px]">
        {blockReason ? (
          <EmbedBlockedState
            reason={blockReason}
            tableFileId={tableFileId}
            tableName={cachedName}
          />
        ) : !tableFileId ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="text-sm text-muted-foreground max-w-sm">
              {t({
                id: "EmbeddedTableEmptyState",
                message:
                  "Select a system data table to embed here. The note only stores a reference.",
              })}
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
              >
                {t({ id: "EmbeddedTableChoose", message: "Choose table" })}
              </button>
            )}
          </div>
        ) : loadState.status === "loading" || loadState.status === "idle" ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t({ id: "EmbeddedTableLoading", message: "Loading table…" })}
          </div>
        ) : loadState.status === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="text-sm text-destructive max-w-sm">{loadState.message}</p>
            <button
              type="button"
              onClick={() => setReloadToken((n) => n + 1)}
              className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
            >
              {t({ id: "Retry", message: "Retry" })}
            </button>
          </div>
        ) : (
          <NoteEmbedProvider value={nestedEmbedValue}>
            <TableModule
              key={`${tableFileId}-${reloadToken}`}
              initialContent={loadState.content}
              readOnly={!canEdit}
              onPersist={async (serialized) => {
                try {
                  await handlePersist(serialized);
                } catch (err) {
                  handlePersistError(err);
                  throw err;
                }
              }}
            />
          </NoteEmbedProvider>
        )}
      </div>

      {canEdit && (
        <TablePickerModal
          open={pickerOpen}
          defaultCategoryId={defaultCategoryId}
          excludeIds={embedCtx.ancestorTableIds}
          onClose={() => setPickerOpen(false)}
          onSelect={updateBlockProps}
        />
      )}
    </div>
  );
}
