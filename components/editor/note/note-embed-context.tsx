"use client";

import React, { createContext, useContext, useMemo } from "react";

/** Max nested live table embeds (note → table → row-note → table …). */
export const MAX_EMBEDDED_TABLE_DEPTH = 1;

export interface NoteEmbedContextValue {
  readOnly: boolean;
  /** Category used when creating a new .table from an embed picker. */
  defaultCategoryId: string | null;
  /**
   * When false, embeddedTable blocks render as stubs and slash insert is hidden.
   * Used for table row notes to prevent recursive TableModule trees.
   */
  allowEmbeddedTables: boolean;
  /** Table document ids already open above this editor (cycle detection). */
  ancestorTableIds: readonly string[];
  /** Current embed nesting depth (0 = top-level note). */
  embedDepth: number;
  /**
   * Optional loader for anonymous share preview.
   * When set, embedded tables use this instead of authenticated document APIs.
   */
  loadEmbeddedTableContent?: (tableFileId: string) => Promise<string>;
}

const DEFAULT_NOTE_EMBED_CONTEXT: NoteEmbedContextValue = {
  readOnly: false,
  defaultCategoryId: null,
  allowEmbeddedTables: true,
  ancestorTableIds: [],
  embedDepth: 0,
  loadEmbeddedTableContent: undefined,
};

const NoteEmbedContext = createContext<NoteEmbedContextValue>(
  DEFAULT_NOTE_EMBED_CONTEXT
);

export function NoteEmbedProvider({
  value,
  children,
}: {
  value: Partial<NoteEmbedContextValue>;
  children: React.ReactNode;
}) {
  const parent = useContext(NoteEmbedContext);
  const merged = useMemo<NoteEmbedContextValue>(
    () => ({
      readOnly: value.readOnly ?? parent.readOnly,
      defaultCategoryId:
        value.defaultCategoryId !== undefined
          ? value.defaultCategoryId
          : parent.defaultCategoryId,
      allowEmbeddedTables:
        value.allowEmbeddedTables ?? parent.allowEmbeddedTables,
      ancestorTableIds: value.ancestorTableIds ?? parent.ancestorTableIds,
      embedDepth: value.embedDepth ?? parent.embedDepth,
      loadEmbeddedTableContent:
        value.loadEmbeddedTableContent !== undefined
          ? value.loadEmbeddedTableContent
          : parent.loadEmbeddedTableContent,
    }),
    [parent, value]
  );

  return (
    <NoteEmbedContext.Provider value={merged}>{children}</NoteEmbedContext.Provider>
  );
}

export function useNoteEmbedContext(): NoteEmbedContextValue {
  return useContext(NoteEmbedContext);
}

/** True if rendering this table id would recurse or exceed depth. */
export function shouldBlockEmbeddedTable(
  tableFileId: string,
  ctx: NoteEmbedContextValue
): "disabled" | "cycle" | "depth" | null {
  if (!ctx.allowEmbeddedTables) return "disabled";
  if (!tableFileId) return null;
  if (ctx.ancestorTableIds.includes(tableFileId)) return "cycle";
  if (ctx.embedDepth >= MAX_EMBEDDED_TABLE_DEPTH) return "depth";
  return null;
}
