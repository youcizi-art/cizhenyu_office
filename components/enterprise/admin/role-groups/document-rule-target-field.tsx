"use client";

import React, { useState } from "react";
import { useExtracted } from "@/hooks/use-i18n";
import { DocumentAction } from "@/functions/lib/permission-types";
import { FolderOpen } from "lucide-react";
import {
  DocumentScopeRulePickerModal,
  DocumentScopeRuleDraft,
} from "@/components/enterprise/permissions/document-scope-rule-picker-modal";

interface Props {
  drafts: DocumentScopeRuleDraft[];
  defaultAllowActions: DocumentAction[];
  defaultDenyActions: DocumentAction[];
  onChange: (drafts: DocumentScopeRuleDraft[]) => void;
}

export function DocumentRuleTargetField({
  drafts,
  defaultAllowActions,
  defaultDenyActions,
  onChange,
}: Props) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full min-h-9 px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted/50 flex items-center justify-between text-xs transition-colors cursor-pointer"
      >
        <span className="truncate text-left">
          {drafts.length > 0
            ? t(
                {
                  id: "Enterprise.RBAC.DocsSelectedSummary",
                  message: "{count} document(s) selected — click to edit",
                },
                { count: drafts.length },
              )
            : t({
                id: "Enterprise.RBAC.ClickToPickDoc",
                message:
                  "Browse & Select Documents (multi-select with per-doc permissions)...",
              })}
        </span>
        <FolderOpen className="w-3.5 h-3.5 text-muted-foreground shrink-0 ml-2" />
      </button>

      {drafts.length > 0 && (
        <div className="rounded-lg border border-border/70 bg-background/80 p-2 space-y-1.5 max-h-40 overflow-y-auto">
          {drafts.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-2 text-[11px] px-2 py-1.5 rounded-md bg-muted/40"
            >
              <span className="truncate font-medium text-foreground">{d.name}</span>
              <span className="shrink-0 text-muted-foreground">
                <span className="text-emerald-600">+{d.allowActions.length}</span>
                {" / "}
                <span className="text-rose-600">-{d.denyActions.length}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      <DocumentScopeRulePickerModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t({
          id: "Enterprise.RBAC.SelectDocumentTitle",
          message: "Select Target Documents for Rule",
        })}
        initialDrafts={drafts}
        defaultAllowActions={defaultAllowActions}
        defaultDenyActions={defaultDenyActions}
        onConfirm={onChange}
      />
    </div>
  );
}
