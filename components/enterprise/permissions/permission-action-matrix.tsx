"use client";

import React from "react";
import { Check, X } from "lucide-react";
import {
  DocumentAction,
  PermissionScopeType,
  isActionApplicableToScope,
} from "@/functions/lib/permission-types";

const ALL_ACTIONS: DocumentAction[] = ["view", "edit", "upload", "download", "share"];

interface Props {
  scopeType: PermissionScopeType;
  /**
   * Scope identifier: category/tag/file_type id, or document id for rule targeting.
   * For document/file_type applicability, prefer `fileType` — do NOT pass a document UUID here.
   */
  scopeId?: string;
  /** File extension / type (md, docx, pdf…). Required for accurate document-scope capability checks. */
  fileType?: string;
  /** When batching mixed file types, action is applicable only if every type supports it. */
  fileTypes?: string[];
  allowActions: DocumentAction[];
  denyActions: DocumentAction[];
  onToggleAllow: (action: DocumentAction) => void;
  onToggleDeny: (action: DocumentAction) => void;
  columnsClassName?: string;
  /** Hide Deny controls (e.g. member ACL which only maps to allow levels). */
  hideDeny?: boolean;
}

function resolveApplicability(
  action: DocumentAction,
  scopeType: PermissionScopeType,
  scopeId: string,
  fileType: string | undefined,
  fileTypes: string[] | undefined,
) {
  if (scopeType === "document" && fileTypes && fileTypes.length > 0) {
    const results = fileTypes.map((ft) =>
      isActionApplicableToScope(action, "document", ft),
    );
    const allOk = results.every((r) => r.applicable);
    return {
      applicable: allOk,
      reason: allOk
        ? undefined
        : results.find((r) => !r.applicable)?.reason ||
          "Not supported for every selected file type",
    };
  }

  const typeArg =
    scopeType === "document"
      ? fileType || ""
      : scopeType === "file_type"
        ? fileType || scopeId
        : scopeId;

  return isActionApplicableToScope(action, scopeType, typeArg);
}

export function PermissionActionMatrix({
  scopeType,
  scopeId = "*",
  fileType,
  fileTypes,
  allowActions,
  denyActions,
  onToggleAllow,
  onToggleDeny,
  columnsClassName = "grid-cols-1 sm:grid-cols-2",
  hideDeny = false,
}: Props) {
  return (
    <div className={`grid ${columnsClassName} gap-1.5`}>
      {ALL_ACTIONS.map((act) => {
        const applicability = resolveApplicability(
          act,
          scopeType,
          scopeId,
          fileType,
          fileTypes,
        );
        const isApplicable = applicability.applicable;
        const isAllowed = isApplicable && allowActions.includes(act);
        const isDenied = isApplicable && denyActions.includes(act);
        return (
          <div
            key={act}
            title={!isApplicable ? applicability.reason : undefined}
            className={`flex items-center justify-between p-2 rounded-lg border text-xs transition-all ${
              !isApplicable
                ? "border-dashed border-border/50 bg-muted/30 opacity-40 select-none"
                : "border-border/60 bg-background"
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 pr-1">
              <span
                className={`font-medium capitalize truncate ${
                  !isApplicable ? "line-through text-muted-foreground" : ""
                }`}
              >
                {act}
              </span>
              {!isApplicable && (
                <span className="text-[10px] px-1 rounded bg-muted text-muted-foreground font-mono">
                  N/A
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!isApplicable}
                onClick={() => onToggleAllow(act)}
                className={`h-6 px-2 rounded flex items-center gap-1 text-[11px] font-semibold transition-all ${
                  !isApplicable
                    ? "bg-muted text-muted-foreground/40 cursor-not-allowed"
                    : isAllowed
                      ? "bg-emerald-500 text-white shadow-xs cursor-pointer"
                      : "bg-muted text-muted-foreground hover:bg-emerald-500/20 cursor-pointer"
                }`}
              >
                <Check className="h-3 w-3" />
                Allow
              </button>
              {!hideDeny && (
                <button
                  type="button"
                  disabled={!isApplicable}
                  onClick={() => onToggleDeny(act)}
                  className={`h-6 px-2 rounded flex items-center gap-1 text-[11px] font-semibold transition-all ${
                    !isApplicable
                      ? "bg-muted text-muted-foreground/40 cursor-not-allowed"
                      : isDenied
                        ? "bg-rose-500 text-white shadow-xs cursor-pointer"
                        : "bg-muted text-muted-foreground hover:bg-rose-500/20 cursor-pointer"
                  }`}
                >
                  <X className="h-3 w-3" />
                  Deny
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { ALL_ACTIONS };
