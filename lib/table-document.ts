import type { PartialBlock } from "@blocknote/core";
import {
  serializeNoteDocument,
  parseNoteDocument,
} from "@/lib/note-document";

export type TableViewMode = "table" | "board";
export type TableColumnType = "text" | "select" | "date";

export interface TableSelectOption {
  id: string;
  label: string;
  color: "gray" | "blue" | "green" | "amber" | "red" | "violet";
}

export interface TableColumn {
  id: string;
  name: string;
  type: TableColumnType;
  options?: TableSelectOption[];
}

export interface TableRow {
  id: string;
  cells: Record<string, string>;
  /** BlockNote blocks array (same payload shape as .note blocks). */
  noteContent: PartialBlock[];
}

export interface TableDocumentPayload {
  version: 1;
  activeView: TableViewMode;
  /** Which select column drives board lanes (falls back to first select). */
  boardColumnId?: string;
  columns: TableColumn[];
  rows: TableRow[];
}

export const TABLE_MIME = "application/vnd.cizhenyu.table+json; charset=utf-8";

export const STATUS_OPTION_TODO: TableSelectOption = {
  id: "todo",
  label: "To do",
  color: "gray",
};
export const STATUS_OPTION_DOING: TableSelectOption = {
  id: "doing",
  label: "In progress",
  color: "blue",
};
export const STATUS_OPTION_DONE: TableSelectOption = {
  id: "done",
  label: "Done",
  color: "green",
};

export function createDefaultTableDocument(): TableDocumentPayload {
  return {
    version: 1,
    activeView: "table",
    columns: [
      { id: "title", name: "Task name", type: "text" },
      {
        id: "status",
        name: "Status",
        type: "select",
        options: [STATUS_OPTION_TODO, STATUS_OPTION_DOING, STATUS_OPTION_DONE],
      },
      { id: "date", name: "Due date", type: "date" },
    ],
    rows: [
      {
        id: "row_1",
        cells: {
          title: "Build module 2",
          status: "doing",
          date: "2026-12-20",
        },
        noteContent: [],
      },
    ],
  };
}

export function serializeTableDocument(doc: TableDocumentPayload): string {
  return JSON.stringify(doc, null, 2);
}

export function serializeDefaultTableDocument(): string {
  return serializeTableDocument(createDefaultTableDocument());
}

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}`;
}

export function createRowId(): string {
  return newId("row");
}

export function createColumnId(type: TableColumnType): string {
  return newId(type);
}

function normalizeRow(raw: unknown): TableRow | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "string" && r.id ? r.id : createRowId();
  const cells =
    r.cells && typeof r.cells === "object" && !Array.isArray(r.cells)
      ? Object.fromEntries(
          Object.entries(r.cells as Record<string, unknown>).map(([k, v]) => [
            k,
            v == null ? "" : String(v),
          ])
        )
      : {};

  let noteContent: PartialBlock[] = [];
  if (Array.isArray(r.noteContent)) {
    noteContent = r.noteContent as PartialBlock[];
  } else if (typeof r.noteContent === "string") {
    noteContent = parseNoteDocument(r.noteContent);
  } else if (r.noteContent && typeof r.noteContent === "object") {
    noteContent = parseNoteDocument(JSON.stringify(r.noteContent));
  }

  return { id, cells, noteContent };
}

function normalizeColumn(raw: unknown): TableColumn | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const id = typeof c.id === "string" && c.id ? c.id : createColumnId("text");
  const name = typeof c.name === "string" && c.name ? c.name : "Column";
  const type: TableColumnType =
    c.type === "select" || c.type === "date" || c.type === "text" ? c.type : "text";

  const col: TableColumn = { id, name, type };
  if (type === "select") {
    const opts = Array.isArray(c.options) ? c.options : [];
    col.options = opts
      .map((o) => {
        if (!o || typeof o !== "object") return null;
        const opt = o as Record<string, unknown>;
        const oid =
          typeof opt.id === "string" && opt.id
            ? opt.id
            : typeof opt.label === "string"
              ? opt.label.toLowerCase().replace(/\s+/g, "_")
              : createColumnId("select");
        const label =
          typeof opt.label === "string" && opt.label ? opt.label : oid;
        const color = (
          ["gray", "blue", "green", "amber", "red", "violet"] as const
        ).includes(opt.color as TableSelectOption["color"])
          ? (opt.color as TableSelectOption["color"])
          : "gray";
        return { id: oid, label, color } satisfies TableSelectOption;
      })
      .filter(Boolean) as TableSelectOption[];
    if (!col.options.length) {
      col.options = [STATUS_OPTION_TODO, STATUS_OPTION_DOING, STATUS_OPTION_DONE];
    }
  }
  return col;
}

/**
 * Parse R2 / download text into a table document.
 */
export function parseTableDocument(raw: string): TableDocumentPayload {
  const fallback = createDefaultTableDocument();
  const trimmed = (raw || "").trim();
  if (!trimmed) return fallback;

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const columns = (Array.isArray(parsed.columns) ? parsed.columns : [])
      .map(normalizeColumn)
      .filter(Boolean) as TableColumn[];
    const rows = (Array.isArray(parsed.rows) ? parsed.rows : [])
      .map(normalizeRow)
      .filter(Boolean) as TableRow[];

    const activeView: TableViewMode =
      parsed.activeView === "board" ? "board" : "table";
    const resolvedColumns = columns.length > 0 ? columns : fallback.columns;
    const boardColumnId =
      typeof parsed.boardColumnId === "string" &&
      resolvedColumns.some(
        (c) => c.id === parsed.boardColumnId && c.type === "select"
      )
        ? parsed.boardColumnId
        : undefined;

    return {
      version: 1,
      activeView,
      boardColumnId,
      columns: resolvedColumns,
      rows: rows.length > 0 ? rows : [],
    };
  } catch {
    return fallback;
  }
}

/** Serialize a row's noteContent for NoteEditor initialContent. */
export function rowNoteToEditorContent(noteContent: PartialBlock[]): string {
  return serializeNoteDocument(noteContent || []);
}

/** Parse NoteEditor onChange JSON back to blocks. */
export function editorContentToRowNote(raw: string): PartialBlock[] {
  return parseNoteDocument(raw);
}

export function findFirstSelectColumn(
  columns: TableColumn[]
): TableColumn | undefined {
  return columns.find((c) => c.type === "select" && (c.options?.length || 0) > 0);
}

export function listSelectColumns(columns: TableColumn[]): TableColumn[] {
  return columns.filter((c) => c.type === "select" && (c.options?.length || 0) > 0);
}

export function resolveBoardColumn(
  columns: TableColumn[],
  boardColumnId?: string
): TableColumn | undefined {
  if (boardColumnId) {
    const match = columns.find(
      (c) => c.id === boardColumnId && c.type === "select" && (c.options?.length || 0) > 0
    );
    if (match) return match;
  }
  return findFirstSelectColumn(columns);
}

export function defaultCellValue(column: TableColumn): string {
  if (column.type === "select") {
    return column.options?.[0]?.id || "";
  }
  if (column.type === "date") {
    return "";
  }
  return "";
}

export function createEmptyRow(columns: TableColumn[]): TableRow {
  const cells: Record<string, string> = {};
  for (const col of columns) {
    cells[col.id] = defaultCellValue(col);
  }
  return { id: createRowId(), cells, noteContent: [] };
}

export function createColumn(
  type: TableColumnType,
  name?: string
): TableColumn {
  const id = createColumnId(type);
  if (type === "select") {
    return {
      id,
      name: name || "Status",
      type,
      options: [STATUS_OPTION_TODO, STATUS_OPTION_DOING, STATUS_OPTION_DONE],
    };
  }
  if (type === "date") {
    return { id, name: name || "Date", type };
  }
  return { id, name: name || "Text", type: "text" };
}

export const SELECT_COLOR_CLASSES: Record<
  TableSelectOption["color"],
  string
> = {
  gray: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
};
