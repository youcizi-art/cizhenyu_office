"use client";

import React from "react";
import { useExtracted } from "@/hooks/use-i18n";
import { PermissionRule } from "@/lib/enterprise-permissions-api";
import {
  PermissionScopeType,
  SCOPE_WILDCARD,
  UNCLASSIFIED_SCOPE_ID,
} from "@/functions/lib/permission-types";
import { Edit2, Trash2, Shield, Layers, Tag, FileText, Check, X } from "lucide-react";

interface Props {
  rules: PermissionRule[];
  onEdit: (rule: PermissionRule) => void;
  onDelete: (ruleId: string) => void;
}

function ScopeIcon({ type }: { type: PermissionScopeType }) {
  switch (type) {
    case "document":
      return <FileText className="h-3.5 w-3.5 text-primary" />;
    case "category":
      return <Layers className="h-3.5 w-3.5 text-amber-500" />;
    case "tag":
      return <Tag className="h-3.5 w-3.5 text-emerald-500" />;
    case "file_type":
      return <Shield className="h-3.5 w-3.5 text-brand-accent" />;
  }
}

function formatScopeIdLabel(
  t: ReturnType<typeof useExtracted>,
  scopeType: PermissionScopeType,
  scopeId: string,
): string {
  if (scopeId === SCOPE_WILDCARD) {
    if (scopeType === "category") {
      return t({
        id: "Enterprise.RBAC.AllCategories",
        message: "All categories (current & future)",
      });
    }
    if (scopeType === "tag") {
      return t({
        id: "Enterprise.RBAC.AllTags",
        message: "All tags (current & future)",
      });
    }
    if (scopeType === "file_type") {
      return t({
        id: "Enterprise.RBAC.AllFileTypes",
        message: "All file types (current & future)",
      });
    }
  }
  if (scopeId === UNCLASSIFIED_SCOPE_ID) {
    return t({ id: "Uncategorized", message: "Uncategorized" });
  }
  if (scopeType === "tag") return `#${scopeId}`;
  return scopeId;
}

export function PermissionRuleList({ rules, onEdit, onDelete }: Props) {
  const t = useExtracted();

  if (rules.length === 0) {
    return (
      <div className="text-center py-6 border border-dashed border-border rounded-xl">
        <p className="text-xs text-muted-foreground">
          {t({
            id: "Enterprise.RBAC.NoRulesConfigured",
            message: "No custom rules defined for this role group. Fallback defaults apply.",
          })}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {rules.map((r) => (
        <div
          key={r.id}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-border/80 bg-background/50 hover:bg-background transition-all"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted">
              <ScopeIcon type={r.scopeType} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-muted">
                  {r.scopeType}
                </span>
                <span
                  className={
                    r.scopeId === SCOPE_WILDCARD
                      ? "text-xs font-medium text-foreground"
                      : "text-xs font-mono font-medium text-foreground"
                  }
                >
                  {formatScopeIdLabel(t, r.scopeType, r.scopeId)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {r.allowActions.map((a) => (
                  <span
                    key={a}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded"
                  >
                    <Check className="h-2.5 w-2.5" />
                    {a}
                  </span>
                ))}
                {r.denyActions.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded"
                  >
                    <X className="h-2.5 w-2.5" />
                    {d}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 self-end sm:self-center">
            <button
              type="button"
              onClick={() => onEdit(r)}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              title={t({ id: "Edit", message: "Edit" })}
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(r.id)}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
              title={t({ id: "Delete", message: "Delete" })}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
