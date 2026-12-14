"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TableToolbar } from "./table-toolbar";
import { TableGridView } from "./table-grid-view";
import { BoardView } from "./board-view";
import { RowDetailDrawer } from "./row-detail-drawer";
import { useTableDocument } from "./use-table-document";
import { listSelectColumns, resolveBoardColumn } from "@/lib/table-document";

export interface TableModuleProps {
  initialContent: string;
  readOnly?: boolean;
  /** Persist serialized JSON (debounced autosave + flush on Ctrl+S via parent). */
  onPersist?: (serialized: string) => Promise<void> | void;
  onDirtyChange?: (dirty: boolean) => void;
  /** Parent registers flushSave for Ctrl+S / Save button. */
  persistApiRef?: React.MutableRefObject<{
    flushSave: () => Promise<void>;
    getSerialized: () => string;
  } | null>;
}

export function TableModule({
  initialContent,
  readOnly = false,
  onPersist,
  onDirtyChange,
  persistApiRef,
}: TableModuleProps) {
  const {
    columns,
    rows,
    activeView,
    boardColumnId,
    saveStatus,
    setActiveView,
    setBoardColumnId,
    setCellValue,
    addRow,
    addColumn,
    renameColumn,
    deleteColumn,
    deleteRow,
    updateRowNote,
    updateRowCells,
    flushSave,
    getSerialized,
  } = useTableDocument({
    initialContent,
    readOnly,
    onPersist,
    onDirtyChange,
  });

  const [activeRowId, setActiveRowId] = useState<string | null>(null);

  useEffect(() => {
    if (!persistApiRef) return;
    persistApiRef.current = { flushSave, getSerialized };
    return () => {
      persistApiRef.current = null;
    };
  }, [persistApiRef, flushSave, getSerialized]);

  const activeRow = useMemo(
    () => rows.find((r) => r.id === activeRowId) || null,
    [rows, activeRowId]
  );

  const selectColumns = useMemo(() => listSelectColumns(columns), [columns]);
  const boardColumn = useMemo(
    () => resolveBoardColumn(columns, boardColumnId),
    [columns, boardColumnId]
  );

  const handleBoardStatusChange = useCallback(
    (rowId: string, statusId: string) => {
      if (!boardColumn) return;
      setCellValue(rowId, boardColumn.id, statusId);
    },
    [setCellValue, boardColumn]
  );

  const handleDeleteRow = useCallback(
    (rowId: string) => {
      if (activeRowId === rowId) setActiveRowId(null);
      deleteRow(rowId);
    },
    [activeRowId, deleteRow]
  );

  return (
    <div className="flex h-full w-full flex-col bg-background">
      <TableToolbar
        activeView={activeView}
        saveStatus={saveStatus}
        readOnly={readOnly}
        selectColumns={selectColumns}
        boardColumnId={boardColumn?.id}
        onChangeView={setActiveView}
        onBoardColumnChange={setBoardColumnId}
        onAddRow={addRow}
        onAddColumn={addColumn}
      />

      <div className="min-h-0 flex-1">
        {activeView === "board" ? (
          <BoardView
            columns={columns}
            rows={rows}
            boardColumnId={boardColumn?.id}
            readOnly={readOnly}
            onStatusChange={handleBoardStatusChange}
            onOpenDetail={setActiveRowId}
          />
        ) : (
          <TableGridView
            columns={columns}
            rows={rows}
            readOnly={readOnly}
            onCellChange={setCellValue}
            onOpenDetail={setActiveRowId}
            onRenameColumn={renameColumn}
            onDeleteColumn={deleteColumn}
            onDeleteRow={handleDeleteRow}
          />
        )}
      </div>

      <RowDetailDrawer
        open={Boolean(activeRowId)}
        row={activeRow}
        columns={columns}
        readOnly={readOnly}
        onOpenChange={(open) => {
          if (!open) setActiveRowId(null);
        }}
        onCellsChange={updateRowCells}
        onNoteChange={updateRowNote}
      />
    </div>
  );
}
