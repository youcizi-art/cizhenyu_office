"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search, Table2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  DocumentMeta,
  fetchDocumentsAndCategories,
  saveNewDocument,
} from "@/lib/api";
import { serializeDefaultTableDocument, TABLE_MIME } from "@/lib/table-document";

export interface TablePickerSelection {
  id: string;
  name: string;
}

interface TablePickerModalProps {
  open: boolean;
  defaultCategoryId: string | null;
  /** Hide tables already in the embed ancestor chain (cycle prevention). */
  excludeIds?: readonly string[];
  onClose: () => void;
  onSelect: (selection: TablePickerSelection) => void;
}

/**
 * Pick an existing .table document or create a new one to embed in a note.
 */
export function TablePickerModal({
  open,
  defaultCategoryId,
  excludeIds = [],
  onClose,
  onSelect,
}: TablePickerModalProps) {
  const t = useExtracted();
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tables, setTables] = useState<DocumentMeta[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setQuery("");

    (async () => {
      try {
        const res = await fetchDocumentsAndCategories({
          type: "table",
          pageSize: 200,
        });
        if (cancelled) return;
        setTables(res.documents.filter((d) => d.type === "table"));
      } catch (err) {
        if (cancelled) return;
        setError(
          String(err).replace(/^Error:\s*/, "") ||
            t({
              id: "EmbeddedTableListFailed",
              message: "Failed to load data tables",
            })
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const filtered = useMemo(() => {
    const excluded = new Set(excludeIds);
    const available = tables.filter((doc) => !excluded.has(doc.id));
    const q = query.trim().toLowerCase();
    if (!q) return available;
    return available.filter((doc) => doc.name.toLowerCase().includes(q));
  }, [tables, query, excludeIds]);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const untitled = t({ id: "UntitledDocument", message: "Untitled Document" });
      const name = `${untitled}.table`;
      const body = serializeDefaultTableDocument();
      const blob = new Blob([body], { type: TABLE_MIME });
      const doc = await saveNewDocument({
        file: blob,
        name,
        type: "table",
        categoryId: defaultCategoryId,
      });
      onSelect({ id: doc.id, name: doc.name });
      onClose();
    } catch (err) {
      setError(
        String(err).replace(/^Error:\s*/, "") ||
          t({
            id: "EmbeddedTableCreateFailed",
            message: "Failed to create data table",
          })
      );
    } finally {
      setCreating(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="flex w-full max-w-md max-h-[min(560px,85vh)] flex-col rounded-2xl border border-border bg-card shadow-2xl animate-in fade-in zoom-in-95"
      >
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-foreground">
            {t({
              id: "EmbeddedTablePickerTitle",
              message: "Embed a Data Table",
            })}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t({
              id: "EmbeddedTablePickerHint",
              message:
                "Choose an existing .table file or create a new one. Data stays in the original file.",
            })}
          </p>
        </div>

        <div className="px-5 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t({
                id: "EmbeddedTableSearchPlaceholder",
                message: "Search tables…",
              })}
              className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-sm focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20"
              autoFocus
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t({ id: "EmbeddedTableLoadingList", message: "Loading…" })}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-3 text-xs text-destructive">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              {t({
                id: "EmbeddedTableEmpty",
                message: "No data tables found.",
              })}
            </div>
          ) : (
            <ul className="space-y-1">
              {filtered.map((doc) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({ id: doc.id, name: doc.name });
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-muted transition-colors cursor-pointer"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Table2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {doc.name}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {new Date(doc.updatedAt).toLocaleString()}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {t({
              id: "EmbeddedTableCreateNew",
              message: "Create new table",
            })}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
          >
            {t({ id: "Cancel", message: "Cancel" })}
          </button>
        </div>
      </div>
    </div>
  );
}
