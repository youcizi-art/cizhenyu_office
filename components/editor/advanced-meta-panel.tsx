"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Plus, Settings2, Trash2, X } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { DocumentMeta, updateDocumentMeta } from "@/lib/api";
import type { DocumentGeoMeta, DocumentSeoMeta } from "@/lib/document-seo-geo";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface AdvancedMetaSnapshot {
  tags: string[];
  seoEnabled: boolean;
  geoEnabled: boolean;
  seo: DocumentSeoMeta;
  geo: DocumentGeoMeta;
}

interface AdvancedMetaPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docId: string | null;
  disabled?: boolean;
  initial: AdvancedMetaSnapshot;
  onSaved: (doc: DocumentMeta) => void;
}

function snapshotFromDoc(doc: Partial<DocumentMeta> | null | undefined): AdvancedMetaSnapshot {
  return {
    tags: Array.isArray(doc?.tags) ? [...doc!.tags!] : [],
    seoEnabled: Boolean(doc?.seoEnabled),
    geoEnabled: Boolean(doc?.geoEnabled),
    seo: { ...(doc?.seo || {}) },
    geo: {
      summary: doc?.geo?.summary || "",
      entity: doc?.geo?.entity || "",
      faq: Array.isArray(doc?.geo?.faq)
        ? doc!.geo!.faq!.map((f) => ({ ...f }))
        : [],
    },
  };
}

/**
 * Side drawer for tags + optional SEO / GEO (AEO) fields used by API share.
 */
export function AdvancedMetaPanel({
  open,
  onOpenChange,
  docId,
  disabled = false,
  initial,
  onSaved,
}: AdvancedMetaPanelProps) {
  const t = useExtracted();
  const [draft, setDraft] = useState<AdvancedMetaSnapshot>(initial);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(initial);
      setTagInput("");
    }
  }, [open, initial]);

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
      const updated = await updateDocumentMeta(docId, {
        tags: draft.tags,
        seoEnabled: draft.seoEnabled,
        geoEnabled: draft.geoEnabled,
        seo: draft.seoEnabled ? draft.seo : null,
        geo: draft.geoEnabled ? draft.geo : null,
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px] cursor-pointer"
        aria-label={t({ id: "Close", message: "Close" })}
        onClick={() => onOpenChange(false)}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl animate-in slide-in-from-right">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Settings2 className="h-4 w-4 text-primary" />
            <span>
              {t({ id: "AdvancedMetaTitle", message: "Advanced metadata" })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t({
              id: "AdvancedMetaHint",
              message:
                "Tags are always included in API share. SEO and GEO (AEO) are optional — enable only if you need them; empty fields are omitted from the API.",
            })}
          </p>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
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
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={addTag}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted cursor-pointer disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                {t({ id: "AddTag", message: "Add" })}
              </button>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border p-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-semibold">
                {t({ id: "EnableSeoMeta", message: "Enable SEO fields" })}
              </span>
              <input
                type="checkbox"
                checked={draft.seoEnabled}
                disabled={disabled}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, seoEnabled: e.target.checked }))
                }
                className="h-3.5 w-3.5 rounded border-border text-primary"
              />
            </label>
            {draft.seoEnabled && (
              <div className="space-y-2 animate-in fade-in">
                {(
                  [
                    ["title", "SeoTitle", "SEO title"],
                    ["description", "SeoDescription", "SEO description"],
                    ["ogImage", "SeoOgImage", "Open Graph image URL"],
                    ["canonical", "SeoCanonical", "Canonical URL"],
                  ] as const
                ).map(([key, id, label]) => (
                  <div key={key} className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">
                      {t({ id, message: label })}
                    </label>
                    {key === "description" ? (
                      <textarea
                        rows={3}
                        disabled={disabled}
                        value={draft.seo[key] || ""}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            seo: { ...prev.seo, [key]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
                      />
                    ) : (
                      <input
                        disabled={disabled}
                        value={draft.seo[key] || ""}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            seo: { ...prev.seo, [key]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-border p-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-semibold">
                {t({
                  id: "EnableGeoMeta",
                  message: "Enable GEO / AEO fields",
                })}
              </span>
              <input
                type="checkbox"
                checked={draft.geoEnabled}
                disabled={disabled}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, geoEnabled: e.target.checked }))
                }
                className="h-3.5 w-3.5 rounded border-border text-primary"
              />
            </label>
            {draft.geoEnabled && (
              <div className="space-y-2 animate-in fade-in">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">
                    {t({ id: "GeoSummary", message: "Answer-oriented summary" })}
                  </label>
                  <textarea
                    rows={3}
                    disabled={disabled}
                    value={draft.geo.summary || ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        geo: { ...prev.geo, summary: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">
                    {t({ id: "GeoEntity", message: "Primary entity / topic" })}
                  </label>
                  <input
                    disabled={disabled}
                    value={draft.geo.entity || ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        geo: { ...prev.geo, entity: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-muted-foreground">
                      {t({ id: "GeoFaq", message: "FAQ pairs" })}
                    </label>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          geo: {
                            ...prev.geo,
                            faq: [
                              ...(prev.geo.faq || []),
                              { question: "", answer: "" },
                            ],
                          },
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                      {t({ id: "AddFaq", message: "Add FAQ" })}
                    </button>
                  </div>
                  {(draft.geo.faq || []).map((item, index) => (
                    <div
                      key={index}
                      className="space-y-1.5 rounded-lg border border-border/80 bg-muted/30 p-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          #{index + 1}
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              geo: {
                                ...prev.geo,
                                faq: (prev.geo.faq || []).filter(
                                  (_, i) => i !== index
                                ),
                              },
                            }))
                          }
                          className="text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        disabled={disabled}
                        value={item.question}
                        placeholder={t({
                          id: "FaqQuestionPlaceholder",
                          message: "Question",
                        })}
                        onChange={(e) =>
                          setDraft((prev) => {
                            const faq = [...(prev.geo.faq || [])];
                            faq[index] = {
                              ...faq[index],
                              question: e.target.value,
                            };
                            return { ...prev, geo: { ...prev.geo, faq } };
                          })
                        }
                        className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                      />
                      <textarea
                        rows={2}
                        disabled={disabled}
                        value={item.answer}
                        placeholder={t({
                          id: "FaqAnswerPlaceholder",
                          message: "Answer",
                        })}
                        onChange={(e) =>
                          setDraft((prev) => {
                            const faq = [...(prev.geo.faq || [])];
                            faq[index] = {
                              ...faq[index],
                              answer: e.target.value,
                            };
                            return { ...prev, geo: { ...prev.geo, faq } };
                          })
                        }
                        className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted cursor-pointer"
          >
            {t({ id: "Cancel", message: "Cancel" })}
          </button>
          <button
            type="button"
            disabled={!docId || disabled || saving}
            onClick={handleSave}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-40"
            )}
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {t({ id: "SaveChanges", message: "Save" })}
          </button>
        </div>
      </aside>
    </div>
  );
}

export { snapshotFromDoc };
