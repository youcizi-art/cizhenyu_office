"use client";

import React, { useState } from "react";
import { Columns3, LayoutGrid, Plus, Table2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import type { TableColumn, TableColumnType, TableViewMode } from "@/lib/table-document";
import type { TableSaveStatus } from "./use-table-document";

interface TableToolbarProps {
  activeView: TableViewMode;
  saveStatus: TableSaveStatus;
  readOnly?: boolean;
  selectColumns?: TableColumn[];
  boardColumnId?: string;
  onChangeView: (view: TableViewMode) => void;
  onBoardColumnChange?: (columnId: string) => void;
  onAddRow: () => void;
  onAddColumn: (type: TableColumnType) => void;
}

export function TableToolbar({
  activeView,
  saveStatus,
  readOnly = false,
  selectColumns = [],
  boardColumnId,
  onChangeView,
  onBoardColumnChange,
  onAddRow,
  onAddColumn,
}: TableToolbarProps) {
  const t = useExtracted();
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);

  const statusLabel =
    saveStatus === "saving"
      ? t({ id: "TableSaving", message: "Saving…" })
      : saveStatus === "saved"
        ? t({ id: "TableSaved", message: "Saved" })
        : saveStatus === "dirty"
          ? t({ id: "TableUnsaved", message: "Unsaved changes" })
          : saveStatus === "error"
            ? t({ id: "TableSaveError", message: "Save failed" })
            : "";

  const effectiveBoardColumnId =
    boardColumnId || selectColumns[0]?.id || "";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/60 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
          <button
            type="button"
            onClick={() => onChangeView("table")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              activeView === "table"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Table2 className="h-3.5 w-3.5" />
            {t({ id: "TableViewTab", message: "Table" })}
          </button>
          <button
            type="button"
            onClick={() => onChangeView("board")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              activeView === "board"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {t({ id: "BoardViewTab", message: "Board" })}
          </button>
        </div>

        {activeView === "board" && selectColumns.length > 0 && onBoardColumnChange ? (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{t({ id: "BoardGroupBy", message: "Group by" })}</span>
            <select
              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground cursor-pointer"
              value={effectiveBoardColumnId}
              onChange={(e) => onBoardColumnChange(e.target.value)}
            >
              {selectColumns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        {statusLabel ? (
          <span
            className={cn(
              "text-[11px]",
              saveStatus === "error"
                ? "text-destructive"
                : "text-muted-foreground"
            )}
          >
            {statusLabel}
          </span>
        ) : null}

        {!readOnly && (
          <>
            <div className="relative">
              <button
                type="button"
                onClick={() => setColumnMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
              >
                <Columns3 className="h-3.5 w-3.5" />
                {t({ id: "TableAddColumn", message: "Add column" })}
              </button>
              {columnMenuOpen && (
                <>
                  <button
                    type="button"
                    className="fixed inset-0 z-10 cursor-default"
                    aria-label="Close"
                    onClick={() => setColumnMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-border bg-popover p-1 shadow-lg">
                    {(
                      [
                        ["text", "Text"],
                        ["select", "Select"],
                        ["date", "Date"],
                      ] as const
                    ).map(([type, label]) => (
                      <button
                        key={type}
                        type="button"
                        className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-muted cursor-pointer"
                        onClick={() => {
                          onAddColumn(type);
                          setColumnMenuOpen(false);
                        }}
                      >
                        {t({
                          id: `TableColumnType.${type}`,
                          message: label,
                        })}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onAddRow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t({ id: "TableAddRow", message: "Add row" })}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
