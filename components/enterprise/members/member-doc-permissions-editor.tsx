"use client";

import React from "react";
import { useExtracted } from "@/hooks/use-i18n";
import { FileText, Plus, Trash2, Shield, Layers } from "lucide-react";
import { DocPermissionBadge } from "@/components/enterprise/permissions/permission-badge";

export interface MemberDocOverrideItem {
  docId: string;
  docName: string;
  permission: "editor" | "viewer";
}

interface MemberDocPermissionsEditorProps {
  items: MemberDocOverrideItem[];
  onOpenDocPicker: () => void;
  onUpdateRole: (docId: string, permission: "editor" | "viewer") => void;
  onRemove: (docId: string) => void;
}

/**
 * 成员单文档专属权限编辑器 (与 /documents 页面设计完全对齐)
 * 展示优雅卡片式看板、权限级别徽章与切换、一键解除专属授权
 */
export function MemberDocPermissionsEditor({
  items,
  onOpenDocPicker,
  onUpdateRole,
  onRemove,
}: MemberDocPermissionsEditorProps) {
  const t = useExtracted();

  return (
    <div className="space-y-2.5 pt-2 border-t border-border/70">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Shield className="w-3.5 h-3.5 text-brand-accent dark:text-brand-accent" />
            <span>
              {t({
                id: "Enterprise.Members.DocPermissionsTitle",
                message: "Individual Document Permission Overrides (Highest Priority)",
              })}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-brand-accent/10 text-brand-accent dark:text-brand-accent font-mono">
              {items.length}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t({
              id: "Enterprise.Members.DocPermissionsTip",
              message: "Explicit permissions defined here will override role group defaults for this specific member.",
            })}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDocPicker}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-accent/10 hover:bg-brand-accent/20 text-brand-accent dark:text-brand-accent text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t({ id: "Enterprise.Members.PickDocsBtn", message: "Assign Specific Documents" })}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 px-4 text-center rounded-xl border border-dashed border-border bg-muted/20">
          <Layers className="w-6 h-6 text-muted-foreground/40 mb-1.5" />
          <p className="text-xs text-muted-foreground">
            {t({
              id: "Enterprise.Members.NoDocOverrides",
              message: "No specific document permissions assigned yet. User inherits from role groups.",
            })}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.docId}
              className="flex items-center justify-between p-2.5 rounded-xl border border-border/80 bg-background hover:bg-muted/30 transition-colors text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-3">
                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary dark:text-primary flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-foreground truncate max-w-[240px] sm:max-w-[320px]">
                    {item.docName}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono">
                    ID: {item.docId.slice(0, 8)}...
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={item.permission}
                  onChange={(e) => onUpdateRole(item.docId, e.target.value as "editor" | "viewer")}
                  className="text-xs bg-muted/60 border border-border rounded-lg px-2.5 py-1.5 text-foreground font-medium focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="editor">
                    {t({ id: "Enterprise.Permission.Editor", message: "Can Edit" })}
                  </option>
                  <option value="viewer">
                    {t({ id: "Enterprise.Permission.Viewer", message: "Can View" })}
                  </option>
                </select>

                <DocPermissionBadge permission={item.permission} size="sm" />

                <button
                  type="button"
                  onClick={() => onRemove(item.docId)}
                  title={t({ id: "Enterprise.Permissions.RevokeAction", message: "Revoke Access" })}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
