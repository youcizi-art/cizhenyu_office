"use client";

import React, { useEffect, useState } from "react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DocumentAction } from "@/functions/lib/permission-types";
import { PermissionActionMatrix } from "@/components/enterprise/permissions/permission-action-matrix";
import {
  MemberDocRole,
  actionsFromMemberRole,
  availableMemberRoles,
  capabilitiesForFileType,
  memberRoleFromActions,
} from "@/lib/document-permission-capabilities";

export type DocumentPermissionMode = "actions" | "role";

export interface ActionsPermissionValue {
  allowActions: DocumentAction[];
  denyActions: DocumentAction[];
}

export interface RolePermissionValue {
  permission: MemberDocRole;
}

interface Props {
  open: boolean;
  onClose: () => void;
  mode: DocumentPermissionMode;
  title: string;
  description: string;
  /** Single-doc file type (md, docx…). */
  fileType?: string;
  /** Batch: all selected file types (intersection for applicability). */
  fileTypes?: string[];
  initialActions?: ActionsPermissionValue;
  initialRole?: MemberDocRole;
  onApplyActions?: (value: ActionsPermissionValue) => void;
  onApplyRole?: (value: RolePermissionValue) => void;
}

export type { MemberDocRole };

export function DocumentPermissionConfigDialog({
  open,
  onClose,
  mode,
  title,
  description,
  fileType,
  fileTypes,
  initialActions,
  initialRole = "editor",
  onApplyActions,
  onApplyRole,
}: Props) {
  const t = useExtracted();
  const effectiveType = fileType || fileTypes?.[0] || "md";
  const [allowActions, setAllowActions] = useState<DocumentAction[]>(
    initialActions?.allowActions || ["view", "download"],
  );
  const [denyActions, setDenyActions] = useState<DocumentAction[]>(
    initialActions?.denyActions || [],
  );
  const [role, setRole] = useState<MemberDocRole>(initialRole);

  useEffect(() => {
    if (!open) return;
    if (mode === "actions") {
      setAllowActions(initialActions?.allowActions || ["view", "download"]);
      setDenyActions(initialActions?.denyActions || []);
    } else {
      setRole(initialRole);
      setAllowActions(actionsFromMemberRole(initialRole, effectiveType));
      setDenyActions([]);
    }
  }, [open, initialActions, initialRole, mode, effectiveType]);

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

  const handleApply = () => {
    if (mode === "actions") {
      onApplyActions?.({
        allowActions: [...allowActions],
        denyActions: [...denyActions],
      });
    } else {
      // Role ACL is coarse; map the configured allow set (or explicit role radio) to editor/viewer.
      const permission =
        availableMemberRoles(effectiveType).length > 1
          ? memberRoleFromActions(allowActions)
          : role;
      onApplyRole?.({ permission });
    }
    onClose();
  };

  const roles = availableMemberRoles(effectiveType);
  const capsLabel = capabilitiesForFileType(effectiveType).join(", ");

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="z-[70] max-w-lg w-[min(96vw,32rem)]"
        overlayClassName="z-[65]"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {mode === "actions" ? (
          <PermissionActionMatrix
            scopeType="document"
            fileType={fileType}
            fileTypes={fileTypes}
            allowActions={allowActions}
            denyActions={denyActions}
            onToggleAllow={toggleAllow}
            onToggleDeny={toggleDeny}
            columnsClassName="grid-cols-1"
          />
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
              {t(
                {
                  id: "Enterprise.Members.TypeCapsHint",
                  message: "Supported actions for this file type: {caps}",
                },
                { caps: capsLabel || "—" },
              )}
            </p>

            {/* Fine-grained allow toggles (mapped to Editor/Viewer on apply) */}
            <PermissionActionMatrix
              scopeType="document"
              fileType={fileType}
              fileTypes={fileTypes}
              allowActions={allowActions}
              denyActions={[]}
              onToggleAllow={toggleAllow}
              onToggleDeny={() => {}}
              columnsClassName="grid-cols-1"
              hideDeny
            />

            {roles.length > 1 && (
              <div className="space-y-2 pt-1 border-t border-border">
                <p className="text-[11px] text-muted-foreground">
                  {t({
                    id: "Enterprise.Members.RoleLevelHint",
                    message:
                      "Saved as a document ACL level: Editor grants all supported actions; Viewer grants view only.",
                  })}
                </p>
                {roles.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setRole(value);
                      setAllowActions(actionsFromMemberRole(value, effectiveType));
                    }}
                    className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border text-xs cursor-pointer ${
                      memberRoleFromActions(allowActions) === value
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/40"
                    }`}
                  >
                    <span className="font-semibold text-foreground">
                      {value === "editor"
                        ? t({ id: "Enterprise.Permission.Editor", message: "Can Edit" })
                        : t({ id: "Enterprise.Permission.Viewer", message: "Can View" })}
                    </span>
                    <span className="text-muted-foreground truncate">
                      {actionsFromMemberRole(value, effectiveType).join(", ")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-xl border border-border text-foreground hover:bg-muted cursor-pointer"
          >
            {t({ id: "Cancel", message: "Cancel" })}
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-5 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer"
          >
            {t({ id: "Enterprise.RBAC.ApplyPermConfig", message: "Apply" })}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
