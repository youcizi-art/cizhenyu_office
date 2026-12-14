"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  TableColumn,
  TableColumnType,
  TableDocumentPayload,
  TableRow,
  TableViewMode,
  createColumn,
  createEmptyRow,
  parseTableDocument,
  serializeTableDocument,
} from "@/lib/table-document";

const AUTOSAVE_MS = 1500;

export type TableSaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

interface UseTableDocumentOptions {
  initialContent: string;
  readOnly?: boolean;
  onPersist?: (serialized: string) => Promise<void> | void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function useTableDocument({
  initialContent,
  readOnly = false,
  onPersist,
  onDirtyChange,
}: UseTableDocumentOptions) {
  const [doc, setDoc] = useState<TableDocumentPayload>(() =>
    parseTableDocument(initialContent)
  );
  const [saveStatus, setSaveStatus] = useState<TableSaveStatus>("idle");
  const docRef = useRef(doc);
  docRef.current = doc;
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPersistRef = useRef(onPersist);
  onPersistRef.current = onPersist;
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  const markDirty = useCallback(() => {
    if (readOnly) return;
    dirtyRef.current = true;
    setSaveStatus("dirty");
    onDirtyChangeRef.current?.(true);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      if (!dirtyRef.current || !onPersistRef.current) return;
      setSaveStatus("saving");
      try {
        await onPersistRef.current(serializeTableDocument(docRef.current));
        dirtyRef.current = false;
        setSaveStatus("saved");
        onDirtyChangeRef.current?.(false);
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code === "PENDING_FIRST_SAVE") {
          setSaveStatus("dirty");
          return;
        }
        setSaveStatus("error");
      }
    }, AUTOSAVE_MS);
  }, [readOnly]);

  const flushSave = useCallback(async () => {
    if (readOnly) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!onPersistRef.current) return;
    setSaveStatus("saving");
    try {
      await onPersistRef.current(serializeTableDocument(docRef.current));
      dirtyRef.current = false;
      setSaveStatus("saved");
      onDirtyChangeRef.current?.(false);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "PENDING_FIRST_SAVE") {
        setSaveStatus("dirty");
        return;
      }
      setSaveStatus("error");
      throw new Error("Failed to save table");
    }
  }, [readOnly]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const updateDoc = useCallback(
    (updater: (prev: TableDocumentPayload) => TableDocumentPayload) => {
      setDoc((prev) => {
        const next = updater(prev);
        docRef.current = next;
        return next;
      });
      markDirty();
    },
    [markDirty]
  );

  const setActiveView = useCallback(
    (view: TableViewMode) => {
      updateDoc((prev) => ({ ...prev, activeView: view }));
    },
    [updateDoc]
  );

  const setCellValue = useCallback(
    (rowId: string, columnId: string, value: string) => {
      if (readOnly) return;
      updateDoc((prev) => ({
        ...prev,
        rows: prev.rows.map((row) =>
          row.id === rowId
            ? { ...row, cells: { ...row.cells, [columnId]: value } }
            : row
        ),
      }));
    },
    [readOnly, updateDoc]
  );

  const addRow = useCallback(() => {
    if (readOnly) return;
    updateDoc((prev) => ({
      ...prev,
      rows: [...prev.rows, createEmptyRow(prev.columns)],
    }));
  }, [readOnly, updateDoc]);

  const addColumn = useCallback(
    (type: TableColumnType, name?: string) => {
      if (readOnly) return;
      const column = createColumn(type, name);
      updateDoc((prev) => ({
        ...prev,
        columns: [...prev.columns, column],
        rows: prev.rows.map((row) => ({
          ...row,
          cells: {
            ...row.cells,
            [column.id]:
              type === "select" ? column.options?.[0]?.id || "" : "",
          },
        })),
      }));
    },
    [readOnly, updateDoc]
  );

  const renameColumn = useCallback(
    (columnId: string, name: string) => {
      if (readOnly) return;
      const nextName = name.trim();
      if (!nextName) return;
      updateDoc((prev) => ({
        ...prev,
        columns: prev.columns.map((col) =>
          col.id === columnId ? { ...col, name: nextName } : col
        ),
      }));
    },
    [readOnly, updateDoc]
  );

  const deleteColumn = useCallback(
    (columnId: string) => {
      if (readOnly) return;
      updateDoc((prev) => {
        if (prev.columns.length <= 1) return prev;
        const columns = prev.columns.filter((col) => col.id !== columnId);
        const rows = prev.rows.map((row) => {
          const { [columnId]: _removed, ...rest } = row.cells;
          return { ...row, cells: rest };
        });
        const boardColumnId =
          prev.boardColumnId === columnId ? undefined : prev.boardColumnId;
        return { ...prev, columns, rows, boardColumnId };
      });
    },
    [readOnly, updateDoc]
  );

  const deleteRow = useCallback(
    (rowId: string) => {
      if (readOnly) return;
      updateDoc((prev) => ({
        ...prev,
        rows: prev.rows.filter((row) => row.id !== rowId),
      }));
    },
    [readOnly, updateDoc]
  );

  const setBoardColumnId = useCallback(
    (columnId: string) => {
      updateDoc((prev) => ({ ...prev, boardColumnId: columnId }));
    },
    [updateDoc]
  );

  const updateRowNote = useCallback(
    (rowId: string, noteContent: TableRow["noteContent"]) => {
      if (readOnly) return;
      updateDoc((prev) => ({
        ...prev,
        rows: prev.rows.map((row) =>
          row.id === rowId ? { ...row, noteContent } : row
        ),
      }));
    },
    [readOnly, updateDoc]
  );

  const updateRowCells = useCallback(
    (rowId: string, cells: Partial<Record<string, string>>) => {
      if (readOnly) return;
      updateDoc((prev) => ({
        ...prev,
        rows: prev.rows.map((row) => {
          if (row.id !== rowId) return row;
          const nextCells: Record<string, string> = { ...row.cells };
          for (const [key, value] of Object.entries(cells)) {
            if (value !== undefined) nextCells[key] = value;
          }
          return { ...row, cells: nextCells };
        }),
      }));
    },
    [readOnly, updateDoc]
  );

  const getSerialized = useCallback(
    () => serializeTableDocument(docRef.current),
    []
  );

  return {
    doc,
    columns: doc.columns as TableColumn[],
    rows: doc.rows,
    activeView: doc.activeView,
    boardColumnId: doc.boardColumnId,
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
  };
}
