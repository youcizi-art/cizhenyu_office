"use client";

import React from "react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  FileText,
  Loader2,
  Folder,
  Tag as TagIcon,
  CheckSquare,
  Square,
} from "lucide-react";
import { DocumentMeta, Category } from "@/lib/api";

interface Props {
  loading: boolean;
  documents: DocumentMeta[];
  categories: Category[];
  tags: string[];
  search: string;
  selectedCatId: string;
  selectedTag: string;
  page: number;
  totalPages: number;
  total: number;
  selectedIds: Set<string>;
  activeDocId: string | null;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onTagChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onToggleDoc: (doc: DocumentMeta) => void;
  onActivateDoc: (docId: string) => void;
  onToggleSelectAllPage: () => void;
}

export function DocumentScopeBrowserPanel({
  loading,
  documents,
  categories,
  tags,
  search,
  selectedCatId,
  selectedTag,
  page,
  totalPages,
  total,
  selectedIds,
  activeDocId,
  onSearchChange,
  onCategoryChange,
  onTagChange,
  onPageChange,
  onToggleDoc,
  onActivateDoc,
  onToggleSelectAllPage,
}: Props) {
  const t = useExtracted();
  const pageIds = documents.map((d) => d.id);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  return (
    <div className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-border">
      <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-2">
        <div className="sm:col-span-6 relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t({
              id: "SearchDocsPlaceholder",
              message: "Search document title...",
            })}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-border bg-background focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={selectedCatId}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full py-1.5 px-2 text-xs rounded-xl border border-border bg-background"
          >
            <option value="all">
              {t({ id: "AllCategories", message: "All Categories" })}
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={selectedTag}
            onChange={(e) => onTagChange(e.target.value)}
            className="w-full py-1.5 px-2 text-xs rounded-xl border border-border bg-background"
          >
            <option value="all">{t({ id: "AllTags", message: "All Tags" })}</option>
            {tags.map((tg) => (
              <option key={tg} value={tg}>
                #{tg}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-4 pb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={onToggleSelectAllPage}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
        >
          {allPageSelected ? (
            <CheckSquare className="h-3.5 w-3.5" />
          ) : (
            <Square className="h-3.5 w-3.5" />
          )}
          {allPageSelected
            ? t({ id: "Enterprise.RBAC.UnselectPage", message: "Unselect this page" })
            : t({ id: "Enterprise.RBAC.SelectPage", message: "Select all on this page" })}
        </button>
        <span className="text-[11px] text-muted-foreground">
          {total} docs · Page {page}/{totalPages}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-1.5 min-h-[220px]">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span className="text-xs">{t({ id: "Loading", message: "Loading..." })}</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <FileText className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-xs">
              {t({ id: "NoMatchingDocs", message: "No documents found" })}
            </p>
          </div>
        ) : (
          documents.map((doc) => {
            const selected = selectedIds.has(doc.id);
            const isActive = activeDocId === doc.id;
            return (
              <div
                key={doc.id}
                className={`flex items-center gap-2 p-2.5 rounded-xl border transition-all ${
                  selected
                    ? isActive
                      ? "border-primary bg-primary/10 shadow-xs"
                      : "border-primary/40 bg-primary/5"
                    : "border-border/60 bg-background hover:bg-muted/40"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleDoc(doc)}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                    selected
                      ? "bg-primary border-primary text-primary-foreground"
                      : "border-border bg-background"
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedIds.has(doc.id)) onToggleDoc(doc);
                    else onActivateDoc(doc.id);
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="text-xs font-semibold text-foreground truncate">
                    {doc.name}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                    <span className="uppercase font-mono">{doc.type}</span>
                    {doc.categoryId && (
                      <span className="flex items-center gap-0.5">
                        <Folder className="w-2.5 h-2.5" />
                        {categories.find((c) => c.id === doc.categoryId)?.name ||
                          "Category"}
                      </span>
                    )}
                    {doc.tags && doc.tags.length > 0 && (
                      <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                        <TagIcon className="w-2.5 h-2.5" />
                        {doc.tags.slice(0, 2).join(", ")}
                      </span>
                    )}
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2 border-t border-border flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="p-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="p-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
