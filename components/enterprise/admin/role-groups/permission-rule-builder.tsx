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
} from "@/functions/lib/permission-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Edit2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CategoryHierarchySelector } from "@/components/enterprise/permissions/category-hierarchy-selector";
import { DocumentScopeRuleDraft } from "@/components/enterprise/permissions/document-scope-rule-picker-modal";
import { PermissionActionMatrix } from "@/components/enterprise/permissions/permission-action-matrix";
import { PermissionRuleList } from "@/components/enterprise/admin/role-groups/permission-rule-list";
import { DocumentRuleTargetField } from "@/components/enterprise/admin/role-groups/document-rule-target-field";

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
  { value: "code", label: "Source Code / Text (*.ts, *.json, *.py, *.txt...)" },
  { value: "image", label: "Media: Image (*.png, *.jpg, *.svg...)" },
  { value: "video", label: "Media: Video (*.mp4, *.webm...)" },
  { value: "audio", label: "Media: Audio (*.mp3, *.wav...)" },
  { value: "other", label: "Generic / Other Archives" },
];

export function PermissionRuleBuilder({
  roleGroupId,
  roleGroupName,
  rules,
  onRulesChanged,
}: Props) {
  const t = useExtracted();
  const [isAdding, setIsAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [scopeType, setScopeType] = useState<PermissionScopeType>("category");
  const [scopeId, setScopeId] = useState("");
  const [scopeDisplayName, setScopeDisplayName] = useState("");
  const [allowActions, setAllowActions] = useState<DocumentAction[]>(["view", "download"]);
  const [denyActions, setDenyActions] = useState<DocumentAction[]>([]);

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  const [tags, setTags] = useState<string[]>([]);
  const [docDrafts, setDocDrafts] = useState<DocumentScopeRuleDraft[]>([]);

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

  const handleScopeTypeChange = (newType: PermissionScopeType) => {
    setScopeType(newType);
    setScopeId("");
    setScopeDisplayName("");
    setDocDrafts([]);
    if (newType === "file_type" && FILE_TYPE_OPTIONS.length > 0) {
      setScopeId(FILE_TYPE_OPTIONS[0].value);
    }
  };

  const toggleAllow = (action: DocumentAction) => {
    if (allowActions.includes(action)) {
      setAllowActions(allowActions.filter((a) => a !== action));
    } else {
      setAllowActions([...allowActions, action]);
      setDenyActions(denyActions.filter((a) => a !== action));
    }
  };

  const toggleDeny = (action: DocumentAction) => {
    if (denyActions.includes(action)) {
      setDenyActions(denyActions.filter((a) => a !== action));
    } else {
      setDenyActions([...denyActions, action]);
      setAllowActions(allowActions.filter((a) => a !== action));
    }
  };

  const handleStartEdit = (rule: PermissionRule) => {
    setEditingRuleId(rule.id);
    setIsAdding(false);
    setScopeType(rule.scopeType);
    setScopeId(rule.scopeId);
    setScopeDisplayName(rule.scopeId);
    setAllowActions([...rule.allowActions]);
    setDenyActions([...rule.denyActions]);
    if (rule.scopeType === "document") {
      setDocDrafts([
        {
          id: rule.scopeId,
          name: rule.scopeId,
          type: "doc",
          allowActions: [...rule.allowActions],
          denyActions: [...rule.denyActions],
        },
      ]);
    } else {
      setDocDrafts([]);
    }
  };

  const handleCancelForm = () => {
    setIsAdding(false);
    setEditingRuleId(null);
    setScopeId("");
    setScopeDisplayName("");
    setDocDrafts([]);
    setAllowActions(["view", "download"]);
    setDenyActions([]);
  };

  const applyDocDraftsSelection = (drafts: DocumentScopeRuleDraft[]) => {
    setDocDrafts(drafts);
    if (drafts.length === 1) {
      setScopeId(drafts[0].id);
      setScopeDisplayName(drafts[0].name);
    } else if (drafts.length > 1) {
      setScopeId(drafts.map((d) => d.id).join(","));
      setScopeDisplayName(
        t(
          { id: "Enterprise.RBAC.MultiDocsLabel", message: "{count} documents" },
          { count: drafts.length },
        ),
      );
    } else {
      setScopeId("");
      setScopeDisplayName("");
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();

    if (scopeType === "document" && !editingRuleId) {
      if (docDrafts.length === 0) {
        toast.error(
          t({
            id: "Enterprise.RBAC.ScopeIdRequired",
            message: "Target Scope value must be selected",
          }),
        );
        return;
      }
      setSubmitting(true);
      try {
        let created = 0;
        for (const draft of docDrafts) {
          await createPermissionRule({
            roleGroupId,
            scopeType: "document",
            scopeId: draft.id,
            allowActions: draft.allowActions,
            denyActions: draft.denyActions,
          });
          created += 1;
        }
        toast.success(
          t(
            {
              id: "Enterprise.RBAC.MultiDocRulesCreated",
              message: "Created {count} document permission rule(s)",
            },
            { count: created },
          ),
        );
        handleCancelForm();
        onRulesChanged();
      } catch (err: any) {
        toast.error(err.message || "Failed to save rule");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (scopeType === "document" && editingRuleId) {
      if (docDrafts.length === 0) {
        toast.error(
          t({
            id: "Enterprise.RBAC.ScopeIdRequired",
            message: "Target Scope value must be selected",
          }),
        );
        return;
      }
      setSubmitting(true);
      try {
        const primary = docDrafts[0];
        await updatePermissionRule({
          id: editingRuleId,
          scopeType: "document",
          scopeId: primary.id,
          allowActions: primary.allowActions,
          denyActions: primary.denyActions,
        });
        let created = 0;
        for (const draft of docDrafts.slice(1)) {
          await createPermissionRule({
            roleGroupId,
            scopeType: "document",
            scopeId: draft.id,
            allowActions: draft.allowActions,
            denyActions: draft.denyActions,
          });
          created += 1;
        }
        toast.success(
          created > 0
            ? t(
                {
                  id: "Enterprise.RBAC.MultiDocRulesCreated",
                  message: "Created {count} document permission rule(s)",
                },
                { count: created + 1 },
              )
            : t({
                id: "Enterprise.RBAC.RuleUpdated",
                message: "Permission rule updated successfully",
              }),
        );
        handleCancelForm();
        onRulesChanged();
      } catch (err: any) {
        toast.error(err.message || "Failed to save rule");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!scopeId.trim()) {
      toast.error(
        t({
          id: "Enterprise.RBAC.ScopeIdRequired",
          message: "Target Scope value must be selected",
        }),
      );
      return;
    }
    setSubmitting(true);
    try {
      if (editingRuleId) {
        await updatePermissionRule({
          id: editingRuleId,
          scopeType,
          scopeId: scopeId.trim(),
          allowActions,
          denyActions,
        });
        toast.success(
          t({
            id: "Enterprise.RBAC.RuleUpdated",
            message: "Permission rule updated successfully",
          }),
        );
      } else {
        await createPermissionRule({
          roleGroupId,
          scopeType,
          scopeId: scopeId.trim(),
          allowActions,
          denyActions,
        });
        toast.success(
          t({ id: "Enterprise.RBAC.RuleCreated", message: "Permission rule added" }),
        );
      }
      handleCancelForm();
      onRulesChanged();
    } catch (err: any) {
      toast.error(err.message || "Failed to save rule");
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
            onClick={() => {
              setIsAdding(true);
              setEditingRuleId(null);
              setScopeType("category");
              setScopeId("");
              setScopeDisplayName("");
              setDocDrafts([]);
              setAllowActions(["view", "download"]);
              setDenyActions([]);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t({ id: "Enterprise.RBAC.AddRule", message: "Add Rule" })}</span>
          </button>
        )}
      </div>

      {(isAdding || editingRuleId) && (
        <form
          onSubmit={handleSaveRule}
          className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between pb-2 border-b border-primary/10">
            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              {editingRuleId ? (
                <>
                  <Edit2 className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {t({
                      id: "Enterprise.RBAC.EditRule",
                      message: "Edit Permission Rule",
                    })}
                  </span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-primary" />
                  <span>{t({ id: "Enterprise.RBAC.AddRule", message: "Add Rule" })}</span>
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                {t({
                  id: "Enterprise.RBAC.DimensionScope",
                  message: "Dimension Scope",
                })}
              </label>
              <Select
                value={scopeType}
                onValueChange={(val) =>
                  handleScopeTypeChange(val as PermissionScopeType)
                }
              >
                <SelectTrigger className="w-full h-9 bg-background">
                  <SelectValue placeholder="Select Dimension" />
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
                <span className="text-rose-500 ml-1">*</span>
              </label>

              {scopeType === "category" && (
                <CategoryHierarchySelector
                  value={scopeId}
                  onChange={(val, cat) => {
                    setScopeId(val);
                    setScopeDisplayName(cat ? cat.name : val);
                  }}
                  placeholder={t({
                    id: "Enterprise.RBAC.SelectCategoryHierarchy",
                    message: "Select category (with nested structure)",
                  })}
                />
              )}

              {scopeType === "tag" &&
                (tags.length === 0 ? (
                  <p className="text-xs text-amber-500 py-2">
                    {t({
                      id: "Enterprise.RBAC.NoTags",
                      message: "No tags currently assigned to documents.",
                    })}
                  </p>
                ) : (
                  <Select
                    value={scopeId}
                    onValueChange={(val) => {
                      setScopeId(val);
                      setScopeDisplayName(`#${val}`);
                    }}
                  >
                    <SelectTrigger className="w-full h-9 bg-background">
                      <SelectValue placeholder="Select a Tag" />
                    </SelectTrigger>
                    <SelectContent>
                      {tags.map((tg) => (
                        <SelectItem key={tg} value={tg}>
                          #{tg}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ))}

              {scopeType === "file_type" && (
                <Select
                  value={scopeId}
                  onValueChange={(val) => {
                    setScopeId(val);
                    const opt = FILE_TYPE_OPTIONS.find((o) => o.value === val);
                    setScopeDisplayName(opt ? opt.label : val);
                  }}
                >
                  <SelectTrigger className="w-full h-9 bg-background">
                    <SelectValue placeholder="Select File Type" />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {scopeType === "document" && (
                <DocumentRuleTargetField
                  drafts={docDrafts}
                  defaultAllowActions={allowActions}
                  defaultDenyActions={denyActions}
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
                scopeId={scopeId || "*"}
                fileType={scopeType === "file_type" ? scopeId : undefined}
                allowActions={allowActions}
                denyActions={denyActions}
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCancelForm}
              className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:bg-muted cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t({ id: "Save", message: "Save Rule" })}</span>
            </button>
          </div>
        </form>
      )}

      <PermissionRuleList
        rules={rules}
        onEdit={handleStartEdit}
        onDelete={handleDeleteRule}
      />
    </div>
  );
}
