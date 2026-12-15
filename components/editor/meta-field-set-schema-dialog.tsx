"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import type { MetaFieldDef, MetaFieldSetDef, MetaFieldType } from "@/lib/meta-field-sets";
import {
  META_FIELD_TYPES,
  RESERVED_META_FIELD_SET_KEYS,
  sanitizeMetaFieldSetsDetailed,
} from "@/lib/meta-field-sets";
import { cn } from "@/lib/utils";
import {
  blankField,
  blankOption,
  ItemFieldsEditor,
  META_TYPE_LABELS,
  OptionsEditor,
} from "./meta-field-set-schema-parts";

interface MetaFieldSetSchemaDialogProps {
  open: boolean;
  mode: "create" | "edit";
  /** Existing sets (for edit picker + uniqueness checks). */
  fieldSets: MetaFieldSetDef[];
  /** Pre-select when editing a known set. */
  editKey?: string | null;
  disabled?: boolean;
  onClose: () => void;
  onSave: (nextSets: MetaFieldSetDef[]) => Promise<void>;
}

function blankSet(): MetaFieldSetDef {
  return {
    key: "",
    name: "",
    fields: [blankField()],
    applyToTypes: [],
    applyToCategoryIds: [],
  };
}

/**
 * Modal to create or edit a global metadata field-set template.
 */
export function MetaFieldSetSchemaDialog({
  open,
  mode,
  fieldSets,
  editKey = null,
  disabled = false,
  onClose,
  onSave,
}: MetaFieldSetSchemaDialogProps) {
  const t = useExtracted();
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [draft, setDraft] = useState<MetaFieldSetDef>(blankSet());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (mode === "create") {
      setDraft(blankSet());
      setSelectedKey("");
      return;
    }
    const key = editKey || fieldSets[0]?.key || "";
    setSelectedKey(key);
    const found = fieldSets.find((s) => s.key === key);
    setDraft(found ? structuredClone(found) : blankSet());
  }, [open, mode, editKey, fieldSets]);

  if (!open) return null;

  const loadSet = (key: string) => {
    setSelectedKey(key);
    const found = fieldSets.find((s) => s.key === key);
    if (found) setDraft(structuredClone(found));
  };

  const updateField = (index: number, patch: Partial<MetaFieldDef>) => {
    setDraft((prev) => {
      const fields = prev.fields.map((f, i) =>
        i === index ? { ...f, ...patch } : f
      );
      return { ...prev, fields };
    });
  };

  const needsOptions = (type: MetaFieldType) =>
    type === "radio" ||
    type === "checkbox" ||
    type === "select" ||
    type === "multiSelect";

  const handleSubmit = async () => {
    if (disabled || saving) return;
    setError("");

    const key = draft.key.trim();
    const name = draft.name.trim();
    if (!key || !name) {
      setError(
        t({
          id: "MetaSetNameKeyRequired",
          message: "Field set name and key are required",
        })
      );
      return;
    }
    if (RESERVED_META_FIELD_SET_KEYS.has(key)) {
      setError(
        t({
          id: "MetaSetKeyReserved",
          message: "This key is reserved by the share API",
        })
      );
      return;
    }

    const draftToSave: MetaFieldSetDef = {
      ...draft,
      key: mode === "edit" ? selectedKey : key,
      name,
      applyToTypes: draft.applyToTypes || [],
      applyToCategoryIds: draft.applyToCategoryIds || [],
    };

    let nextSets: MetaFieldSetDef[];
    if (mode === "create") {
      if (fieldSets.some((s) => s.key === key)) {
        setError(
          t({
            id: "MetaSetKeyExists",
            message: "A field set with this key already exists",
          })
        );
        return;
      }
      nextSets = [...fieldSets, draftToSave];
    } else {
      nextSets = fieldSets.map((s) =>
        s.key === selectedKey ? draftToSave : s
      );
    }

    const { sets: cleaned, errors } = sanitizeMetaFieldSetsDetailed(nextSets);
    if (!cleaned) {
      setError(
        errors[0] ||
          t({
            id: "MetaSetInvalid",
            message:
              "Invalid field set — check keys, types, and options for choice fields",
          })
      );
      return;
    }
    const expectedKey = draftToSave.key;
    if (!cleaned.some((s) => s.key === expectedKey)) {
      setError(
        errors.join("; ") ||
          t({
            id: "MetaSetRejected",
            message:
              "Your field set was rejected. Use English keys (a-z, 0-9, _, -); choice fields need options.",
          })
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(cleaned);
      onClose();
    } catch (err) {
      setError(String(err).replace(/^Error:\s*/, ""));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSet = async () => {
    if (mode !== "edit" || !selectedKey || disabled || saving) return;
    if (selectedKey === "seo" || selectedKey === "geo") {
      setError(
        t({
          id: "MetaSetCannotDeleteDefault",
          message: "Default SEO / GEO field sets cannot be deleted",
        })
      );
      return;
    }
    const nextSets = fieldSets.filter((s) => s.key !== selectedKey);
    const { sets: cleaned, errors } = sanitizeMetaFieldSetsDetailed(nextSets);
    if (!cleaned) {
      setError(
        errors[0] ||
          t({
            id: "MetaSetInvalid",
            message:
              "Invalid field set — check keys, types, and options for choice fields",
          })
      );
      return;
    }
    setSaving(true);
    try {
      await onSave(cleaned);
      onClose();
    } catch (err) {
      setError(String(err).replace(/^Error:\s*/, ""));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/50 cursor-pointer"
        aria-label={t({ id: "Close", message: "Close" })}
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
          <h2 className="text-sm font-semibold">
            {mode === "create"
              ? t({ id: "MetaAddFieldSet", message: "Add field set" })
              : t({ id: "MetaEditFieldSet", message: "Edit field set" })}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
          {mode === "edit" && !editKey && (
            <div className="space-y-1">
              <label className="text-[10px] text-muted-foreground">
                {t({ id: "MetaSelectFieldSet", message: "Select field set" })}
              </label>
              <select
                value={selectedKey}
                onChange={(e) => loadSet(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
              >
                {fieldSets.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name} ({s.key})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[10px] text-muted-foreground">
                {t({ id: "MetaSetDisplayName", message: "Display name" })}
              </label>
              <input
                value={draft.name}
                disabled={disabled}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="SEO Fields"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-muted-foreground">
                {t({ id: "MetaSetApiKey", message: "API key" })}
              </label>
              <input
                value={mode === "edit" ? selectedKey : draft.key}
                disabled={disabled || mode === "edit"}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    key: e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""),
                  }))
                }
                placeholder="seo"
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs font-mono disabled:opacity-60"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t({ id: "MetaFieldsHeading", message: "Fields" })}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    fields: [...p.fields, blankField()],
                  }))
                }
                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                {t({ id: "MetaAddFieldRow", message: "Add field" })}
              </button>
            </div>

            {draft.fields.map((field, index) => (
              <div
                key={index}
                className="space-y-2 rounded-lg border border-border p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="grid flex-1 grid-cols-3 gap-1.5">
                    <input
                      value={field.name}
                      disabled={disabled}
                      placeholder={t({
                        id: "MetaFieldNamePh",
                        message: "Name",
                      })}
                      onChange={(e) =>
                        updateField(index, { name: e.target.value })
                      }
                      className="rounded-md border border-border bg-background px-1.5 py-1 text-[11px]"
                    />
                    <input
                      value={field.key}
                      disabled={disabled}
                      placeholder={t({
                        id: "MetaFieldKeyPh",
                        message: "key",
                      })}
                      onChange={(e) =>
                        updateField(index, {
                          key: e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""),
                        })
                      }
                      className="rounded-md border border-border bg-background px-1.5 py-1 font-mono text-[11px]"
                    />
                    <select
                      value={field.type}
                      disabled={disabled}
                      onChange={(e) => {
                        const type = e.target.value as MetaFieldType;
                        const patch: Partial<MetaFieldDef> = { type };
                        if (needsOptions(type) && !field.options?.length) {
                          patch.options = [blankOption(), blankOption()];
                        }
                        if (type === "array" && !field.itemFields?.length) {
                          patch.itemFields = [
                            { key: "question", name: "Question", type: "text" },
                            {
                              key: "answer",
                              name: "Answer",
                              type: "textarea",
                            },
                          ];
                        }
                        updateField(index, patch);
                      }}
                      className="rounded-md border border-border bg-background px-1.5 py-1 text-[11px]"
                    >
                      {META_FIELD_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {META_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={disabled || draft.fields.length <= 1}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        fields: p.fields.filter((_, i) => i !== index),
                      }))
                    }
                    className="text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {needsOptions(field.type) && (
                  <OptionsEditor
                    options={field.options || []}
                    disabled={disabled}
                    onChange={(options) => updateField(index, { options })}
                  />
                )}

                {field.type === "array" && (
                  <ItemFieldsEditor
                    itemFields={field.itemFields || []}
                    disabled={disabled}
                    onChange={(itemFields) =>
                      updateField(index, { itemFields })
                    }
                  />
                )}
              </div>
            ))}
          </div>

          {error && (
            <p className="text-[11px] text-destructive">{error}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 py-2.5">
          {mode === "edit" ? (
            <button
              type="button"
              disabled={disabled || saving}
              onClick={handleDeleteSet}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/10 cursor-pointer disabled:opacity-40"
            >
              {t({ id: "MetaDeleteFieldSet", message: "Delete set" })}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="button"
              disabled={disabled || saving}
              onClick={handleSubmit}
              className={cn(
                "inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-40"
              )}
            >
              {saving && <Loader2 className="h-3 w-3 animate-spin" />}
              {t({ id: "SaveChanges", message: "Save" })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
