"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Database,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Category,
  fetchMetaFieldSets,
  saveMetaFieldSets,
} from "@/lib/api";
import type { MetaFieldSetDef } from "@/lib/meta-field-sets";
import {
  DEFAULT_META_FIELD_SETS,
  META_APPLY_DOCUMENT_TYPES,
  sanitizeMetaFieldSetsDetailed,
} from "@/lib/meta-field-sets";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MetaFieldSetSchemaDialog } from "./meta-field-set-schema-dialog";

interface MetaDatasetsPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global field-set catalog: definitions + apply scope (no per-doc tags/values).
 */
export function MetaDatasetsPanel({
  open,
  onOpenChange,
}: MetaDatasetsPanelProps) {
  const t = useExtracted();
  const [fieldSets, setFieldSets] = useState<MetaFieldSetDef[]>(
    DEFAULT_META_FIELD_SETS
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [schemaMode, setSchemaMode] = useState<"create" | "edit" | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);
  /** Collapsed by default; user expands to edit apply rules. */
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    fetchMetaFieldSets()
      .then((res) => {
        if (cancelled) return;
        if (res.metaFieldSets.length > 0) setFieldSets(res.metaFieldSets);
        setCategories(res.categories || []);
      })
      .catch((err) => {
        toast.error(
          t({ id: "MetaLoadFailed", message: "Failed to load field sets: " }) +
            String(err).replace(/^Error:\s*/, "")
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const categoryRows = useMemo(() => buildCategoryRows(categories), [categories]);

  if (!open) return null;

  const updateSetApply = (
    key: string,
    patch: Partial<Pick<MetaFieldSetDef, "applyToTypes" | "applyToCategoryIds">>
  ) => {
    setFieldSets((prev) =>
      prev.map((s) => (s.key === key ? { ...s, ...patch } : s))
    );
  };

  const persistCatalog = async (next: MetaFieldSetDef[]) => {
    const saved = await saveMetaFieldSets(next);
    setFieldSets(saved.metaFieldSets);
    if (saved.warnings?.length) {
      toast.warning(saved.warnings.join("; "));
    }
    return saved.metaFieldSets;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistCatalog(fieldSets);
      toast.success(
        t({
          id: "MetaFieldSetsSaved",
          message: "Field set templates saved",
        })
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        t({ id: "MetaFieldSetsSaveFailed", message: "Failed to save field sets: " }) +
          String(err).replace(/^Error:\s*/, "")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchema = async (next: MetaFieldSetDef[]) => {
    // Preserve apply rules from current state when schema dialog returns sanitized sets
    const byKey = new Map(fieldSets.map((s) => [s.key, s]));
    const merged = next.map((s) => {
      const prev = byKey.get(s.key);
      return {
        ...s,
        applyToTypes: s.applyToTypes ?? prev?.applyToTypes ?? [],
        applyToCategoryIds:
          s.applyToCategoryIds ?? prev?.applyToCategoryIds ?? [],
      };
    });
    const saved = await persistCatalog(merged);
    setFieldSets(saved);
    toast.success(
      t({
        id: "MetaFieldSetsSaved",
        message: "Field set templates saved",
      })
    );
  };

  const openEditSet = (key: string) => {
    setEditKey(key);
    setSchemaMode("edit");
  };

  const openCreateSet = () => {
    setEditKey(null);
    setSchemaMode("create");
  };

  const confirmDeleteSet = async () => {
    const key = pendingDeleteKey;
    if (!key) return;
    if (key === "seo" || key === "geo") {
      toast.error(
        t({
          id: "MetaSetCannotDeleteDefault",
          message: "Default SEO / GEO field sets cannot be deleted",
        })
      );
      setPendingDeleteKey(null);
      return;
    }
    setSaving(true);
    try {
      const nextSets = fieldSets.filter((s) => s.key !== key);
      const { sets: cleaned, errors } = sanitizeMetaFieldSetsDetailed(nextSets);
      if (!cleaned) {
        toast.error(
          errors[0] ||
            t({
              id: "MetaSetInvalid",
              message:
                "Invalid field set — check keys, types, and options for choice fields",
            })
        );
        return;
      }
      await persistCatalog(cleaned);
      setPendingDeleteKey(null);
      toast.success(
        t({
          id: "MetaFieldSetsSaved",
          message: "Field set templates saved",
        })
      );
    } catch (err) {
      toast.error(
        t({ id: "MetaFieldSetsSaveFailed", message: "Failed to save field sets: " }) +
          String(err).replace(/^Error:\s*/, "")
      );
    } finally {
      setSaving(false);
    }
  };

  const pendingDeleteName =
    fieldSets.find((s) => s.key === pendingDeleteKey)?.name || pendingDeleteKey;

  return (
    <div className="fixed inset-0 z-[55] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px] cursor-pointer"
        aria-label={t({ id: "Close", message: "Close" })}
        onClick={() => onOpenChange(false)}
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-xl animate-in slide-in-from-right sm:max-w-2xl">
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-primary" />
            <span>
              {t({ id: "MetaDatasetsTitle", message: "Metadata" })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t({
              id: "MetaDatasetsHint",
              message:
                "Define field sets and choose where they apply (document types and/or categories, union). Parent categories include all children. Documents only show sets that apply to them.",
            })}
          </p>

          {loading && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t({ id: "MetaLoadingFieldSets", message: "Loading field sets…" })}
            </div>
          )}

          {fieldSets.map((set) => {
            const expanded = Boolean(expandedKeys[set.key]);
            const typeCount = (set.applyToTypes || []).length;
            const catCount = (set.applyToCategoryIds || []).length;
            const canDelete = set.key !== "seo" && set.key !== "geo";
            return (
              <section
                key={set.key}
                className="rounded-xl border border-border"
              >
                <div className="flex items-start gap-1 px-2 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedKeys((prev) => ({
                        ...prev,
                        [set.key]: !prev[set.key],
                      }))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-muted/40 cursor-pointer"
                    aria-expanded={expanded}
                  >
                    {expanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">
                        {set.name}
                        <span className="ml-1.5 font-mono text-[10px] font-normal text-muted-foreground">
                          ({set.key})
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {set.fields.length}{" "}
                        {t({ id: "MetaFieldsCount", message: "fields" })}
                        {" · "}
                        {typeCount}{" "}
                        {t({ id: "MetaApplyTypesShort", message: "types" })}
                        {" · "}
                        {catCount}{" "}
                        {t({ id: "MetaApplyCatsShort", message: "categories" })}
                      </div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openEditSet(set.key)}
                      className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      {t({ id: "MetaEditSetBtn", message: "Edit" })}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteKey(set.key)}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-destructive/80 hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t({ id: "MetaDeleteSetBtn", message: "Delete" })}
                      </button>
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-3 border-t border-border px-3 py-3">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t({
                          id: "MetaApplyTypes",
                          message: "Apply to file types",
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {META_APPLY_DOCUMENT_TYPES.map((type) => {
                          const checked = (set.applyToTypes || []).includes(
                            type
                          );
                          return (
                            <label
                              key={type}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]",
                                checked
                                  ? "border-primary/40 bg-primary/10 text-foreground"
                                  : "border-border text-muted-foreground"
                              )}
                            >
                              <input
                                type="checkbox"
                                className="h-3 w-3"
                                checked={checked}
                                onChange={() => {
                                  const cur = new Set(set.applyToTypes || []);
                                  if (checked) cur.delete(type);
                                  else cur.add(type);
                                  updateSetApply(set.key, {
                                    applyToTypes: Array.from(cur),
                                  });
                                }}
                              />
                              .{type}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t({
                          id: "MetaApplyCategories",
                          message:
                            "Apply to categories (parent includes children)",
                        })}
                      </div>
                      {categoryRows.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground">
                          {t({
                            id: "MetaNoCategories",
                            message: "No categories yet",
                          })}
                        </p>
                      ) : (
                        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border/70 p-2">
                          {categoryRows.map((row) => {
                            const checked = (
                              set.applyToCategoryIds || []
                            ).includes(row.id);
                            return (
                              <label
                                key={row.id}
                                className="flex cursor-pointer items-center gap-1.5 text-[11px]"
                                style={{ paddingLeft: row.depth * 12 }}
                              >
                                <input
                                  type="checkbox"
                                  className="h-3 w-3"
                                  checked={checked}
                                  onChange={() => {
                                    const cur = new Set(
                                      set.applyToCategoryIds || []
                                    );
                                    if (checked) cur.delete(row.id);
                                    else cur.add(row.id);
                                    updateSetApply(set.key, {
                                      applyToCategoryIds: Array.from(cur),
                                    });
                                  }}
                                />
                                <span className="truncate">{row.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5">
          <button
            type="button"
            onClick={openCreateSet}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            {t({ id: "MetaAddFieldsBtn", message: "Add field set" })}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={handleSave}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-40"
              )}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t({ id: "SaveChanges", message: "Save" })}
            </button>
          </div>
        </div>
      </aside>

      <MetaFieldSetSchemaDialog
        open={schemaMode !== null}
        mode={schemaMode || "create"}
        fieldSets={fieldSets}
        editKey={editKey}
        onClose={() => {
          setSchemaMode(null);
          setEditKey(null);
        }}
        onSave={handleSaveSchema}
      />

      {pendingDeleteKey && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/50 cursor-pointer"
            aria-label={t({ id: "Close", message: "Close" })}
            onClick={() => setPendingDeleteKey(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-xl border border-border bg-card p-4 shadow-xl">
            <h3 className="text-sm font-semibold text-foreground">
              {t({
                id: "MetaDeleteSetConfirmTitle",
                message: "Delete this field set?",
              })}
            </h3>
            <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">
                {pendingDeleteName}
              </span>
              {" — "}
              {t({
                id: "MetaDeleteSetConfirmDesc",
                message:
                  "The template will be removed. Document values are kept in storage and still appear in the API when the set remains enabled.",
              })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteKey(null)}
                className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted cursor-pointer"
              >
                {t({ id: "Cancel", message: "Cancel" })}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDeleteSet}
                className="inline-flex items-center gap-1.5 rounded-md bg-destructive px-2.5 py-1 text-[11px] font-semibold text-destructive-foreground hover:bg-destructive/90 cursor-pointer disabled:opacity-40"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {t({ id: "MetaDeleteSetBtn", message: "Delete" })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function buildCategoryRows(
  categories: Category[]
): Array<{ id: string; name: string; depth: number }> {
  const byParent = new Map<string | null, Category[]>();
  for (const cat of categories) {
    const parent = cat.parentId ?? null;
    const list = byParent.get(parent) || [];
    list.push(cat);
    byParent.set(parent, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => {
      const ao = typeof a.order === "number" ? a.order : 999999;
      const bo = typeof b.order === "number" ? b.order : 999999;
      if (ao !== bo) return ao - bo;
      return a.name.localeCompare(b.name);
    });
  }
  const rows: Array<{ id: string; name: string; depth: number }> = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const cat of byParent.get(parentId) || []) {
      rows.push({ id: cat.id, name: cat.name, depth });
      walk(cat.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}
