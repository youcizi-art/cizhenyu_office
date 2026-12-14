"use client";

import React, { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { PanelRightOpen, Pencil, Trash2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import {
  SELECT_COLOR_CLASSES,
  type TableColumn,
  type TableRow,
  type TableSelectOption,
} from "@/lib/table-document";

interface TableGridViewProps {
  columns: TableColumn[];
  rows: TableRow[];
  readOnly?: boolean;
  onCellChange: (rowId: string, columnId: string, value: string) => void;
  onOpenDetail: (rowId: string) => void;
  onRenameColumn?: (columnId: string, name: string) => void;
  onDeleteColumn?: (columnId: string) => void;
  onDeleteRow?: (rowId: string) => void;
}

function SelectBadge({ option }: { option?: TableSelectOption }) {
  if (!option) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium",
        SELECT_COLOR_CLASSES[option.color]
      )}
    >
      {option.label}
    </span>
  );
}

function EditableCell({
  column,
  value,
  readOnly,
  onChange,
}: {
  column: TableColumn;
  value: string;
  readOnly?: boolean;
  onChange: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (readOnly) {
    if (column.type === "select") {
      const opt = column.options?.find((o) => o.id === value);
      return <SelectBadge option={opt} />;
    }
    return <span className="truncate">{value || "—"}</span>;
  }

  if (column.type === "select") {
    return (
      <select
        className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xs hover:border-border focus:border-primary focus:outline-none cursor-pointer"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {(column.options || []).map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  if (column.type === "date") {
    return (
      <input
        type="date"
        className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xs hover:border-border focus:border-primary focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  if (editing) {
    return (
      <input
        autoFocus
        className="w-full rounded-md border border-primary bg-background px-1 py-0.5 text-xs focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "Escape") setEditing(false);
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className="w-full truncate rounded-md px-1 py-0.5 text-left text-xs hover:bg-muted/60 cursor-text"
      onClick={() => setEditing(true)}
    >
      {value || <span className="text-muted-foreground">Empty</span>}
    </button>
  );
}

function ColumnHeader({
  column,
  canDelete,
  readOnly,
  onRename,
  onDelete,
}: {
  column: TableColumn;
  canDelete: boolean;
  readOnly?: boolean;
  onRename?: (name: string) => void;
  onDelete?: () => void;
}) {
  const t = useExtracted();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(column.name);

  if (readOnly || !onRename) {
    return <span>{column.name}</span>;
  }

  if (editing) {
    return (
      <input
        autoFocus
        className="w-full max-w-[140px] rounded border border-primary bg-background px-1 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-foreground focus:outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          onRename(draft);
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            onRename(draft);
            setEditing(false);
          }
          if (e.key === "Escape") {
            setDraft(column.name);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <div className="group/header flex items-center gap-1">
      <span className="truncate">{column.name}</span>
      <button
        type="button"
        className="opacity-0 group-hover/header:opacity-100 rounded p-0.5 hover:bg-muted cursor-pointer"
        title={t({ id: "TableRenameColumn", message: "Rename column" })}
        onClick={() => {
          setDraft(column.name);
          setEditing(true);
        }}
      >
        <Pencil className="h-3 w-3" />
      </button>
      {canDelete && onDelete ? (
        <button
          type="button"
          className="opacity-0 group-hover/header:opacity-100 rounded p-0.5 text-destructive hover:bg-destructive/10 cursor-pointer"
          title={t({ id: "TableDeleteColumn", message: "Delete column" })}
          onClick={() => {
            if (
              window.confirm(
                t({
                  id: "TableDeleteColumnConfirm",
                  message: "Delete this column? Cell values in this column will be removed.",
                })
              )
            ) {
              onDelete();
            }
          }}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}

export function TableGridView({
  columns,
  rows,
  readOnly,
  onCellChange,
  onOpenDetail,
  onRenameColumn,
  onDeleteColumn,
  onDeleteRow,
}: TableGridViewProps) {
  const t = useExtracted();

  const columnDefs = useMemo<ColumnDef<TableRow>[]>(() => {
    const defs: ColumnDef<TableRow>[] = columns.map((col, index) => ({
      id: col.id,
      accessorFn: (row) => row.cells[col.id] ?? "",
      header: () => (
        <ColumnHeader
          column={col}
          canDelete={columns.length > 1}
          readOnly={readOnly}
          onRename={
            onRenameColumn
              ? (name) => onRenameColumn(col.id, name)
              : undefined
          }
          onDelete={
            onDeleteColumn ? () => onDeleteColumn(col.id) : undefined
          }
        />
      ),
      cell: ({ row }) => {
        const value = row.original.cells[col.id] ?? "";
        const isTitle = index === 0;
        return (
          <div className="group/cell flex items-center gap-1 min-w-0">
            <div className="min-w-0 flex-1">
              <EditableCell
                column={col}
                value={value}
                readOnly={readOnly}
                onChange={(next) =>
                  onCellChange(row.original.id, col.id, next)
                }
              />
            </div>
            {isTitle && (
              <button
                type="button"
                onClick={() => onOpenDetail(row.original.id)}
                className="shrink-0 opacity-0 group-hover/cell:opacity-100 inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-opacity cursor-pointer"
                title={t({ id: "TableOpenDetail", message: "Open detail" })}
              >
                <PanelRightOpen className="h-3 w-3" />
                <span className="hidden lg:inline">
                  {t({ id: "TableOpenDetail", message: "Open detail" })}
                </span>
              </button>
            )}
          </div>
        );
      },
    }));

    if (!readOnly && onDeleteRow) {
      defs.push({
        id: "__actions",
        header: "",
        cell: ({ row }) => (
          <button
            type="button"
            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
            title={t({ id: "TableDeleteRow", message: "Delete row" })}
            onClick={() => {
              if (
                window.confirm(
                  t({
                    id: "TableDeleteRowConfirm",
                    message: "Delete this row?",
                  })
                )
              ) {
                onDeleteRow(row.original.id);
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ),
      });
    }

    return defs;
  }, [
    columns,
    onCellChange,
    onDeleteColumn,
    onDeleteRow,
    onOpenDetail,
    onRenameColumn,
    readOnly,
    t,
  ]);

  const table = useReactTable({
    data: rows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-border">
              {hg.headers.map((header) => (
                <th
                  key={header.id}
                  className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(columnDefs.length, 1)}
                className="px-3 py-10 text-center text-xs text-muted-foreground"
              >
                {t({
                  id: "TableEmptyRows",
                  message: "No rows yet. Add a row to get started.",
                })}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-border/70 hover:bg-muted/30"
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-3 py-1.5 align-middle">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
