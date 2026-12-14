"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  editorContentToRowNote,
  rowNoteToEditorContent,
  type TableColumn,
  type TableRow,
} from "@/lib/table-document";

const NoteEditor = dynamic(
  () => import("@/components/editor/note-editor").then((m) => m.NoteEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
        Loading note…
      </div>
    ),
  }
);

interface RowDetailDrawerProps {
  open: boolean;
  row: TableRow | null;
  columns: TableColumn[];
  readOnly?: boolean;
  onOpenChange: (open: boolean) => void;
  onCellsChange: (rowId: string, cells: Partial<Record<string, string>>) => void;
  onNoteChange: (rowId: string, noteContent: TableRow["noteContent"]) => void;
}

export function RowDetailDrawer({
  open,
  row,
  columns,
  readOnly,
  onOpenChange,
  onCellsChange,
  onNoteChange,
}: RowDetailDrawerProps) {
  const t = useExtracted();
  const titleCol = columns[0];
  const title = row && titleCol ? row.cells[titleCol.id] || "" : "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="max-w-xl sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {title || t({ id: "TableRowDetail", message: "Row detail" })}
          </SheetTitle>
          <SheetDescription>
            {t({
              id: "TableRowDetailHint",
              message: "Edit properties and the linked smart note.",
            })}
          </SheetDescription>
        </SheetHeader>

        {row ? (
          <SheetBody className="flex flex-col">
            <div className="space-y-3 border-b border-border px-5 py-4">
              {columns.map((col) => {
                const value = row.cells[col.id] ?? "";
                return (
                  <label key={col.id} className="block space-y-1">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {col.name}
                    </span>
                    {col.type === "select" ? (
                      <select
                        disabled={readOnly}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm disabled:opacity-60"
                        value={value}
                        onChange={(e) =>
                          onCellsChange(row.id, { [col.id]: e.target.value })
                        }
                      >
                        {(col.options || []).map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : col.type === "date" ? (
                      <input
                        type="date"
                        disabled={readOnly}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm disabled:opacity-60"
                        value={value}
                        onChange={(e) =>
                          onCellsChange(row.id, { [col.id]: e.target.value })
                        }
                      />
                    ) : (
                      <input
                        type="text"
                        disabled={readOnly}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm disabled:opacity-60"
                        value={value}
                        onChange={(e) =>
                          onCellsChange(row.id, { [col.id]: e.target.value })
                        }
                      />
                    )}
                  </label>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 px-1">
              <div className="px-4 pt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {t({ id: "TableRowNote", message: "Linked note" })}
              </div>
              <div className="h-[min(55vh,480px)] overflow-hidden">
                <NoteEditor
                  key={row.id}
                  initialContent={rowNoteToEditorContent(row.noteContent)}
                  fileName={`${title || row.id}.note`}
                  readOnly={readOnly}
                  // Prevent note→table→row-note→table recursion / dual-save races.
                  allowEmbeddedTables={false}
                  onChange={(raw) => {
                    if (readOnly) return;
                    onNoteChange(row.id, editorContentToRowNote(raw));
                  }}
                />
              </div>
            </div>
          </SheetBody>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
