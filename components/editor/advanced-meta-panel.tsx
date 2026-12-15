"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Settings2, SlidersHorizontal, X } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Category,
  DocumentMeta,
  fetchMetaFieldSets,
  saveMetaFieldSets,
  updateDocumentMeta,
} from "@/lib/api";
import type { MetaFieldSetDef } from "@/lib/meta-field-sets";
import {
  DEFAULT_META_FIELD_SETS,
  emptyValuesForSet,
  filterApplicableFieldSets,
  isFieldSetEnabledOnDoc,
  resolveDocFieldSetState,
} from "@/lib/meta-field-sets";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MetaFieldValueInputs } from "./meta-field-value-inputs";
import { MetaFieldSetSchemaDialog } from "./meta-field-set-schema-dialog";
import { MetaDatasetsPanel } from "./meta-datasets-panel";

export interface AdvancedMetaSnapshot {
  tags: string[];
  enabled: Record<string, boolean>;
  values: Record<string, Record<string, unknown>>;
}

interface AdvancedMetaPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docId: string | null;
  docType: string;
  categoryId?: string | null;
  disabled?: boolean;
  initial: AdvancedMetaSnapshot;
  onSaved: (doc: DocumentMeta) => void;
}

function snapshotFromDoc(
  doc: Partial<DocumentMeta> | null | undefined
): AdvancedMetaSnapshot {
  const { enabled, values } = resolveDocFieldSetState(doc || {});
  return {
    tags: Array.isArray(doc?.tags) ? [...doc!.tags!] : [],
    enabled: { ...enabled },
    values: Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, { ...v }])
    ),
  };
}

/**
 * Document-level meta drawer: tags + applicable field-set values.
 * Field-set definitions remain global (Add / Edit fields).
 */
export function AdvancedMetaPanel({
  open,
  onOpenChange,
  docId,
  docType,
  categoryId = null,
  disabled = false,
  initial,
  onSaved,
}: AdvancedMetaPanelProps) {
  const t = useExtracted();
  const [draft, setDraft] = useState<AdvancedMetaSnapshot>(initial);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [allSets, setAllSets] = useState<MetaFieldSetDef[]>(
    DEFAULT_META_FIELD_SETS
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingSets, setLoadingSets] = useState(false);
  const [schemaMode, setSchemaMode] = useState<"create" | "edit" | null>(null);
  const [applyPanelOpen, setApplyPanelOpen] = useState(false);
  const [setsReloadToken, setSetsReloadToken] = useState(0);

  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setTagInput("");
    let cancelled = false;
    setLoadingSets(true);
    fetchMetaFieldSets()
      .then((res) => {
        if (cancelled) return;
        if (res.metaFieldSets.length > 0) setAllSets(res.metaFieldSets);
        setCategories(res.categories || []);
      })
      .catch(() => {
        /* keep defaults */
      })
      .finally(() => {
        if (!cancelled) setLoadingSets(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, initial, setsReloadToken]);

  const applicableSets = useMemo(
    () =>
      filterApplicableFieldSets(
        allSets,
        { type: docType, categoryId },
        categories
      ),
    [allSets, docType, categoryId, categories]
  );

  if (!open) return null;

  const addTag = () => {
    const value = tagInput.trim();
    if (!value) return;
    if (draft.tags.includes(value)) {
      setTagInput("");
      return;
    }
    setDraft((prev) => ({ ...prev, tags: [...prev.tags, value] }));
    setTagInput("");
  };

  const removeTag = (tag: string) => {
    setDraft((prev) => ({
      ...prev,
      tags: prev.tags.filter((x) => x !== tag),
    }));
  };

  const handleSave = async () => {
    if (!docId || disabled || saving) return;
    setSaving(true);
    try {
      const fieldSetEnabled: Record<string, boolean> = {};
      const fieldSetValues: Record<string, Record<string, unknown>> = {};

      for (const set of applicableSets) {
        const on = isFieldSetEnabledOnDoc(draft.enabled, set.key);
        fieldSetEnabled[set.key] = on;
        const vals = draft.values[set.key];
        if (vals && Object.keys(vals).length > 0) {
          fieldSetValues[set.key] = vals;
        }
      }

      const updated = await updateDocumentMeta(docId, {
        tags: draft.tags,
        fieldSetEnabled,
        fieldSetValues,
      });
      onSaved(updated);
      toast.success(
        t({
          id: "AdvancedMetaSaved",
          message: "Advanced metadata saved",
        })
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        t({ id: "AdvancedMetaSaveFailed", message: "Failed to save metadata: " }) +
          String(err).replace(/^Error:\s*/, "")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFieldSets = async (next: MetaFieldSetDef[]) => {
    const byKey = new Map(allSets.map((s) => [s.key, s]));
    const merged = next.map((s) => {
      const prev = byKey.get(s.key);
      return {
        ...s,
        applyToTypes: s.applyToTypes ?? prev?.applyToTypes ?? [],
        applyToCategoryIds:
          s.applyToCategoryIds ?? prev?.applyToCategoryIds ?? [],
      };
    });
    const saved = await saveMetaFieldSets(merged);
    setAllSets(saved.metaFieldSets);
    toast.success(
      t({
        id: "MetaFieldSetsSaved",
        message: "Field set templates saved",
      })
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px] cursor-pointer"
        aria-label={t({ id: "Close", message: "Close" })}
        onClick={() => onOpenChange(false)}
      />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-xl animate-in slide-in-from-right sm:max-w-2xl">
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Settings2 className="h-4 w-4 text-primary" />
            <span>
              {t({ id: "AdvancedMetaTitle", message: "Advanced metadata" })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t({
              id: "AdvancedMetaHint",
              message:
                "Tags are always included in API share. Only field sets applied to this document’s type or category appear here. Enable to include in the API; empty values are omitted.",
            })}
          </p>

          <section className="space-y-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t({ id: "TagsLabel", message: "Tags" })}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {draft.tags.length === 0 && (
                <span className="text-[11px] text-muted-foreground">
                  {t({ id: "NoTagsYet", message: "No tags yet" })}
                </span>
              )}
              {draft.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px]"
                >
                  {tag}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeTag(tag)}
                    className="text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={tagInput}
                disabled={disabled}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder={t({
                  id: "AddTagPlaceholder",
                  message: "Add a tag and press Enter",
                })}
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={addTag}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted cursor-pointer disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                {t({ id: "AddTag", message: "Add" })}
              </button>
            </div>
          </section>

          {loadingSets && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t({ id: "MetaLoadingFieldSets", message: "Loading field sets…" })}
            </div>
          )}

          {!loadingSets && applicableSets.length === 0 && (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-[11px] text-muted-foreground">
              {t({
                id: "MetaNoApplicableSets",
                message:
                  "No field sets apply to this document yet. Open Metadata from the home quick actions or Documents page to configure apply rules.",
              })}
            </p>
          )}

          {applicableSets.map((set) => {
            const enabled = isFieldSetEnabledOnDoc(draft.enabled, set.key);
            const values = draft.values[set.key] || emptyValuesForSet(set);
            return (
              <section
                key={set.key}
                className="space-y-2.5 rounded-xl border border-border p-3"
              >
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-semibold">
                    {set.name}
                    <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                      ({set.key})
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={disabled}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        enabled: {
                          ...prev.enabled,
                          [set.key]: e.target.checked,
                        },
                        values: {
                          ...prev.values,
                          [set.key]:
                            prev.values[set.key] || emptyValuesForSet(set),
                        },
                      }))
                    }
                    className="h-3.5 w-3.5 rounded border-border text-primary"
                  />
                </label>
                {enabled && (
                  <div className="animate-in fade-in">
                    <MetaFieldValueInputs
                      fields={set.fields}
                      values={values}
                      disabled={disabled}
                      onChange={(next) =>
                        setDraft((prev) => ({
                          ...prev,
                          values: { ...prev.values, [set.key]: next },
                        }))
                      }
                    />
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setSchemaMode("edit")}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer disabled:opacity-40"
            >
              <Pencil className="h-3 w-3" />
              {t({ id: "MetaEditFieldsBtn", message: "Edit fields" })}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setSchemaMode("create")}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              {t({ id: "MetaAddFieldsBtn", message: "Add field set" })}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setApplyPanelOpen(true)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer disabled:opacity-40"
            >
              <SlidersHorizontal className="h-3 w-3" />
              {t({ id: "MetaApplyFieldsBtn", message: "Apply fields" })}
            </button>
          </div>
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
              disabled={!docId || disabled || saving}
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
        fieldSets={allSets}
        disabled={disabled}
        onClose={() => setSchemaMode(null)}
        onSave={handleSaveFieldSets}
      />

      <MetaDatasetsPanel
        open={applyPanelOpen}
        onOpenChange={(next) => {
          setApplyPanelOpen(next);
          if (!next) setSetsReloadToken((n) => n + 1);
        }}
      />
    </div>
  );
}

export { snapshotFromDoc };
