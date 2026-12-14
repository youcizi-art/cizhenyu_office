"use client";

import React, { useState, useEffect } from "react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  PermissionRule,
  createPermissionRule,
  updatePermissionRule,
  deletePermissionRule,
} from "@/lib/enterprise-permissions-api";
import {
  DocumentAction,
  PermissionScopeType,
  SCOPE_WILDCARD,
  UNCLASSIFIED_SCOPE_ID,
} from "@/functions/lib/permission-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CategoryHierarchySelector } from "@/components/enterprise/permissions/category-hierarchy-selector";
import { DocumentScopeRuleDraft } from "@/components/enterprise/permissions/document-scope-rule-picker-modal";
import { PermissionActionMatrix } from "@/components/enterprise/permissions/permission-action-matrix";
import { PermissionRuleList } from "@/components/enterprise/admin/role-groups/permission-rule-list";
import { DocumentRuleTargetField } from "@/components/enterprise/admin/role-groups/document-rule-target-field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  roleGroupId: string;
  roleGroupName: string;
  rules: PermissionRule[];
  onRulesChanged: () => void;
}

const FILE_TYPE_OPTIONS = [
  { value: "docx", label: "Word Document (*.docx, *.doc)" },
  { value: "xlsx", label: "Excel Spreadsheet (*.xlsx, *.xls, *.csv)" },
  { value: "csv", label: "CSV Spreadsheet (*.csv)" },
  { value: "pptx", label: "PowerPoint (*.pptx, *.ppt)" },
  { value: "pdf", label: "PDF Document (*.pdf)" },
  { value: "md", label: "Markdown Document (*.md)" },
  { value: "note", label: "Smart Note (*.note)" },
  { value: "table", label: "Data Table (*.table)" },
  { value: "code", label: "Source Code / Text (*.ts, *.json, *.py, *.txt...)" },
  { value: "image", label: "Media: Image (*.png, *.jpg, *.svg...)" },
  { value: "video", label: "Media: Video (*.mp4, *.webm...)" },
  { value: "audio", label: "Media: Audio (*.mp3, *.wav...)" },
  { value: "other", label: "Generic / Other Archives" },
];

const DIM_TYPES: PermissionScopeType[] = ["category", "tag", "file_type", "document"];

interface DimensionDraft {
  scopeId: string;
  allowActions: DocumentAction[];
  denyActions: DocumentAction[];
  docDrafts: DocumentScopeRuleDraft[];
  dirty: boolean;
}

function defaultDraft(type: PermissionScopeType): DimensionDraft {
  const baseAllow: DocumentAction[] = ["view", "download"];
  if (type === "category" || type === "tag" || type === "file_type") {
    return {
      scopeId: SCOPE_WILDCARD,
      allowActions: [...baseAllow],
      denyActions: [],
      docDrafts: [],
      dirty: false,
    };
  }
  return {
    scopeId: "",
    allowActions: [...baseAllow],
    denyActions: [],
    docDrafts: [],
    dirty: false,
  };
}

function createEmptyDrafts(): Record<PermissionScopeType, DimensionDraft> {
  return {
    category: defaultDraft("category"),
    tag: defaultDraft("tag"),
    file_type: defaultDraft("file_type"),
    document: defaultDraft("document"),
  };
}

export function PermissionRuleBuilder({
  roleGroupId,
  roleGroupName,
  rules,
  onRulesChanged,
}: Props) {
  const t = useExtracted();
  const [isAdding, setIsAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  const [scopeType, setScopeType] = useState<PermissionScopeType>("category");
  const [drafts, setDrafts] = useState(createEmptyDrafts);
  const [tags, setTags] = useState<string[]>([]);

  const [pendingSwitch, setPendingSwitch] = useState<PermissionScopeType | null>(null);

  const allCategoriesLabel = t({
    id: "Enterprise.RBAC.AllCategories",
    message: "All categories (current & future)",
  });
  const allTagsLabel = t({
    id: "Enterprise.RBAC.AllTags",
    message: "All tags (current & future)",
  });
  const allFileTypesLabel = t({
    id: "Enterprise.RBAC.AllFileTypes",
    message: "All file types (current & future)",
  });
  const unclassifiedLabel = t({
    id: "Uncategorized",
    message: "Uncategorized",
  });

  const active = drafts[scopeType];

  useEffect(() => {
    if (isAdding || editingRuleId) {
      fetch(`/api/documents?page=1&pageSize=1`, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.allTags) setTags(data.allTags);
        })
        .catch(() => {});
    }
  }, [isAdding, editingRuleId]);

  const patchActive = (partial: Partial<DimensionDraft>, markDirty = true) => {
    setDrafts((prev) => ({
      ...prev,
      [scopeType]: {
        ...prev[scopeType],
        ...partial,
        dirty: markDirty ? true : (partial.dirty ?? prev[scopeType].dirty),
      },
    }));
  };

  const resolveScopeId = (type: PermissionScopeType, raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (type === "category" || type === "tag" || type === "file_type") {
        return SCOPE_WILDCARD;
      }
    }
    return trimmed;
  };

  const handleStartAdd = () => {
    setIsAdding(true);
    setEditingRuleId(null);
    setScopeType("category");
    setDrafts(createEmptyDrafts());
  };

  const handleCancelForm = () => {
    setIsAdding(false);
    setEditingRuleId(null);
    setPendingSwitch(null);
    setDrafts(createEmptyDrafts());
    setScopeType("category");
  };

  const handleStartEdit = (rule: PermissionRule) => {
    setEditingRuleId(rule.id);
    setIsAdding(false);
    setScopeType(rule.scopeType);
    const next = createEmptyDrafts();
    next[rule.scopeType] = {
      scopeId: rule.scopeId,
      allowActions: [...rule.allowActions],
      denyActions: [...rule.denyActions],
      docDrafts:
        rule.scopeType === "document"
          ? [
              {
                id: rule.scopeId,
                name: rule.scopeId,
                type: "doc",
                allowActions: [...rule.allowActions],
                denyActions: [...rule.denyActions],
              },
            ]
          : [],
      dirty: false,
    };
    setDrafts(next);
  };

  const commitSwitch = (newType: PermissionScopeType) => {
    setScopeType(newType);
    setPendingSwitch(null);
  };

  const requestScopeTypeChange = (newType: PermissionScopeType) => {
    if (newType === scopeType) return;
    if (isAdding && active.dirty) {
      setPendingSwitch(newType);
      return;
    }
    commitSwitch(newType);
  };

  const toggleAllow = (action: DocumentAction) => {
    const allowActions = active.allowActions.includes(action)
      ? active.allowActions.filter((a) => a !== action)
      : [...active.allowActions, action];
    const denyActions = active.denyActions.filter((a) => a !== action);
    patchActive({ allowActions, denyActions });
  };

  const toggleDeny = (action: DocumentAction) => {
    const denyActions = active.denyActions.includes(action)
      ? active.denyActions.filter((a) => a !== action)
      : [...active.denyActions, action];
    const allowActions = active.allowActions.filter((a) => a !== action);
    patchActive({ allowActions, denyActions });
  };

  const applyDocDraftsSelection = (nextDrafts: DocumentScopeRuleDraft[]) => {
    patchActive({
      docDrafts: nextDrafts,
      scopeId:
        nextDrafts.length === 1
          ? nextDrafts[0].id
          : nextDrafts.map((d) => d.id).join(","),
    });
  };

  const persistDimension = async (
    type: PermissionScopeType,
    draft: DimensionDraft,
  ): Promise<number> => {
    if (type === "document") {
      if (draft.docDrafts.length === 0) {
        throw new Error(
          t({
            id: "Enterprise.RBAC.ScopeIdRequired",
            message: "Target Scope value must be selected",
          }),
        );
      }
      let created = 0;
      for (const doc of draft.docDrafts) {
        await createPermissionRule({
          roleGroupId,
          scopeType: "document",
          scopeId: doc.id,
          allowActions: doc.allowActions,
          denyActions: doc.denyActions,
        });
        created += 1;
      }
      return created;
    }

    const scopeId = resolveScopeId(type, draft.scopeId);
    await createPermissionRule({
      roleGroupId,
      scopeType: type,
      scopeId,
      allowActions: draft.allowActions,
      denyActions: draft.denyActions,
    });
    return 1;
  };

  const handleSaveCurrent = async () => {
    setSubmitting(true);
    try {
      if (editingRuleId) {
        if (scopeType === "document") {
          if (active.docDrafts.length === 0) {
            toast.error(
              t({
                id: "Enterprise.RBAC.ScopeIdRequired",
                message: "Target Scope value must be selected",
              }),
            );
            return;
          }
          const primary = active.docDrafts[0];
          await updatePermissionRule({
            id: editingRuleId,
            scopeType: "document",
            scopeId: primary.id,
            allowActions: primary.allowActions,
            denyActions: primary.denyActions,
          });
          for (const draft of active.docDrafts.slice(1)) {
            await createPermissionRule({
              roleGroupId,
              scopeType: "document",
              scopeId: draft.id,
              allowActions: draft.allowActions,
              denyActions: draft.denyActions,
            });
          }
        } else {
          await updatePermissionRule({
            id: editingRuleId,
            scopeType,
            scopeId: resolveScopeId(scopeType, active.scopeId),
            allowActions: active.allowActions,
            denyActions: active.denyActions,
          });
        }
        toast.success(
          t({
            id: "Enterprise.RBAC.RuleUpdated",
            message: "Permission rule updated successfully",
          }),
        );
        handleCancelForm();
        onRulesChanged();
        return;
      }

      const count = await persistDimension(scopeType, active);
      toast.success(
        t(
          {
            id: "Enterprise.RBAC.RulesSavedCount",
            message: "Saved {count} permission rule(s)",
          },
          { count },
        ),
      );
      setDrafts((prev) => ({
        ...prev,
        [scopeType]: { ...prev[scopeType], dirty: false },
      }));
      onRulesChanged();
    } catch (err: any) {
      toast.error(err.message || "Failed to save rule");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAll = async () => {
    if (editingRuleId) {
      await handleSaveCurrent();
      return;
    }
    setSubmitting(true);
    try {
      let total = 0;
      const next = { ...drafts };
      // Save every dirty dimension, and always include the currently visible one
      const typesToSave = DIM_TYPES.filter(
        (type) => drafts[type].dirty || type === scopeType,
      );

      for (const type of typesToSave) {
        const draft = next[type];
        if (type === "document" && draft.docDrafts.length === 0) {
          if (type === scopeType) {
            toast.error(
              t({
                id: "Enterprise.RBAC.ScopeIdRequired",
                message: "Target Scope value must be selected",
              }),
            );
            return;
          }
          continue;
        }
        const count = await persistDimension(type, draft);
        total += count;
        next[type] = { ...draft, dirty: false };
      }

      setDrafts(next);
      toast.success(
        t(
          {
            id: "Enterprise.RBAC.RulesSavedCount",
            message: "Saved {count} permission rule(s)",
          },
          { count: total },
        ),
      );
      handleCancelForm();
      onRulesChanged();
    } catch (err: any) {
      toast.error(err.message || "Failed to save rules");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await deletePermissionRule(ruleId);
      toast.success(
        t({ id: "Enterprise.RBAC.RuleDeleted", message: "Permission rule removed" }),
      );
      if (editingRuleId === ruleId) handleCancelForm();
      onRulesChanged();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove rule");
    }
  };

  const handleSaveCurrentAndSwitch = async () => {
    if (!pendingSwitch) return;
    setSubmitting(true);
    try {
      await persistDimension(scopeType, active);
      setDrafts((prev) => ({
        ...prev,
        [scopeType]: { ...prev[scopeType], dirty: false },
      }));
      onRulesChanged();
      commitSwitch(pendingSwitch);
    } catch (err: any) {
      toast.error(err.message || "Failed to save rule");
    } finally {
      setSubmitting(false);
    }
  };

  const dirtyCount = DIM_TYPES.filter((d) => drafts[d].dirty).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <span>{roleGroupName}</span>
            <span className="text-xs font-normal text-muted-foreground">
              ({rules.length}{" "}
              {t({ id: "Enterprise.RBAC.RulesCount", message: "active rules" })})
            </span>
          </h4>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t({
              id: "Enterprise.RBAC.RuleBuilderTip",
              message:
                "Rules apply dynamically to all current and future documents under this scope.",
            })}
          </p>
        </div>

        {!isAdding && !editingRuleId && (
          <button
            type="button"
            onClick={handleStartAdd}
            className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t({ id: "Enterprise.RBAC.AddRule", message: "Add Rule" })}</span>
          </button>
        )}
      </div>

      {(isAdding || editingRuleId) && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-primary/10">
            <span className="text-xs font-semibold text-foreground">
              {editingRuleId
                ? t({ id: "Enterprise.RBAC.EditRule", message: "Edit Permission Rule" })
                : t({ id: "Enterprise.RBAC.AddRule", message: "Add Rule" })}
            </span>
            {isAdding && dirtyCount > 0 ? (
              <span className="text-[10px] text-amber-600 dark:text-amber-400">
                {t(
                  {
                    id: "Enterprise.RBAC.UnsavedDimensions",
                    message: "{count} dimension(s) with unsaved changes",
                  },
                  { count: dirtyCount },
                )}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                {t({ id: "Enterprise.RBAC.DimensionScope", message: "Dimension Scope" })}
              </label>
              <Select
                value={scopeType}
                onValueChange={(val) =>
                  requestScopeTypeChange(val as PermissionScopeType)
                }
                disabled={!!editingRuleId}
              >
                <SelectTrigger className="w-full h-9 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="category">
                    {t({
                      id: "Enterprise.RBAC.ScopeCategory",
                      message: "Category (Inherited by new docs)",
                    })}
                  </SelectItem>
                  <SelectItem value="tag">
                    {t({
                      id: "Enterprise.RBAC.ScopeTag",
                      message: "Tag (Inherited by tagged docs)",
                    })}
                  </SelectItem>
                  <SelectItem value="file_type">
                    {t({
                      id: "Enterprise.RBAC.ScopeFileType",
                      message: "File Type (e.g. docx, pdf, md)",
                    })}
                  </SelectItem>
                  <SelectItem value="document">
                    {t({
                      id: "Enterprise.RBAC.ScopeDocument",
                      message: "Specific Document (Highest Priority)",
                    })}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                {t({
                  id: "Enterprise.RBAC.ScopeIdentifier",
                  message: "Target Item (Linked System Data)",
                })}
              </label>

              {scopeType === "category" && (
                <div className="space-y-1.5">
                  <CategoryHierarchySelector
                    value={active.scopeId || SCOPE_WILDCARD}
                    onChange={(val) => {
                      patchActive({
                        scopeId: val || SCOPE_WILDCARD,
                      });
                    }}
                    placeholder={t({
                      id: "Enterprise.RBAC.SelectCategoryHierarchy",
                      message: "Select category (with nested structure)",
                    })}
                    allOptionLabel={allCategoriesLabel}
                    unclassifiedOptionLabel={unclassifiedLabel}
                    unclassifiedOptionValue={UNCLASSIFIED_SCOPE_ID}
                  />
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    {t({
                      id: "Enterprise.RBAC.WildcardCategoryHint",
                      message:
                        "All categories applies to every current and future folder, including Unclassified. A later rule on a specific category overrides this baseline.",
                    })}
                  </p>
                </div>
              )}

              {scopeType === "tag" && (
                <div className="space-y-1.5">
                  <Select
                    value={active.scopeId || SCOPE_WILDCARD}
                    onValueChange={(val) => patchActive({ scopeId: val })}
                  >
                    <SelectTrigger className="w-full h-9 bg-background">
                      <SelectValue placeholder="Select a Tag" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SCOPE_WILDCARD}>{allTagsLabel}</SelectItem>
                      {tags.map((tg) => (
                        <SelectItem key={tg} value={tg}>
                          #{tg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    {t({
                      id: "Enterprise.RBAC.WildcardTagHint",
                      message:
                        "All tags applies to every current and future tag, and also to untagged documents. A later rule on a specific tag overrides this baseline.",
                    })}
                  </p>
                </div>
              )}

              {scopeType === "file_type" && (
                <div className="space-y-1.5">
                  <Select
                    value={active.scopeId || SCOPE_WILDCARD}
                    onValueChange={(val) => patchActive({ scopeId: val })}
                  >
                    <SelectTrigger className="w-full h-9 bg-background">
                      <SelectValue placeholder="Select File Type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SCOPE_WILDCARD}>{allFileTypesLabel}</SelectItem>
                      {FILE_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    {t({
                      id: "Enterprise.RBAC.WildcardFileTypeHint",
                      message:
                        "All file types applies as a baseline. Unsupported actions for a type (e.g. edit on images) are ignored automatically. A later rule on a specific type overrides this baseline.",
                    })}
                  </p>
                </div>
              )}

              {scopeType === "document" && (
                <DocumentRuleTargetField
                  drafts={active.docDrafts}
                  defaultAllowActions={active.allowActions}
                  defaultDenyActions={active.denyActions}
                  onChange={applyDocDraftsSelection}
                />
              )}
            </div>
          </div>

          {scopeType !== "document" && (
            <div>
              <label className="block text-xs font-medium text-foreground mb-1.5">
                {t({
                  id: "Enterprise.RBAC.ActionsMatrix",
                  message: "Action Permissions (Allow vs Deny)",
                })}
              </label>
              <PermissionActionMatrix
                scopeType={scopeType}
                scopeId={active.scopeId || SCOPE_WILDCARD}
                fileType={
                  scopeType === "file_type" && active.scopeId !== SCOPE_WILDCARD
                    ? active.scopeId
                    : undefined
                }
                allowActions={active.allowActions}
                denyActions={active.denyActions}
                onToggleAllow={toggleAllow}
                onToggleDeny={toggleDeny}
                columnsClassName="grid-cols-2 sm:grid-cols-3"
              />
            </div>
          )}

          {scopeType === "document" && (
            <p className="text-[11px] text-muted-foreground">
              {t({
                id: "Enterprise.RBAC.DocScopePermHint",
                message:
                  "Document permissions are configured inside the picker: assign the same Allow/Deny to many documents, or customize each document individually.",
              })}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCancelForm}
              className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:bg-muted cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSaveCurrent}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-primary/30 bg-background text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {t({ id: "Enterprise.RBAC.SaveCurrent", message: "Save Current" })}
              </span>
            </button>
            {isAdding ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveAll}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {t({ id: "Enterprise.RBAC.SaveAll", message: "Save All" })}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      <PermissionRuleList
        rules={rules}
        onEdit={handleStartEdit}
        onDelete={handleDeleteRule}
      />

      <Dialog
        open={!!pendingSwitch}
        onOpenChange={(open) => {
          if (!open) setPendingSwitch(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              {t({
                id: "Enterprise.RBAC.SwitchDimensionTitle",
                message: "Unsaved changes in this dimension",
              })}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {t({
                id: "Enterprise.RBAC.SwitchDimensionDesc",
                message:
                  "You have unsaved edits on the current dimension. Save them, discard them, or stay here.",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:justify-end">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg border border-border text-xs cursor-pointer"
              onClick={() => setPendingSwitch(null)}
            >
              {t({ id: "Enterprise.RBAC.StayHere", message: "Cancel Switch" })}
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg border border-border text-xs text-rose-600 cursor-pointer"
              onClick={() => {
                if (!pendingSwitch) return;
                setDrafts((prev) => ({
                  ...prev,
                  [scopeType]: { ...prev[scopeType], dirty: false },
                }));
                commitSwitch(pendingSwitch);
              }}
            >
              {t({ id: "Enterprise.RBAC.DiscardAndSwitch", message: "Discard" })}
            </button>
            <button
              type="button"
              disabled={submitting}
              className="px-3 py-1.5 rounded-lg bg-primary text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
              onClick={handleSaveCurrentAndSwitch}
            >
              {t({
                id: "Enterprise.RBAC.SaveCurrentAndSwitch",
                message: "Save Current",
              })}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
