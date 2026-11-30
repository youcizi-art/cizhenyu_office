"use client";

import React, { useMemo } from "react";
import { DocumentMeta } from "@/lib/api";
import {
  DocumentPermissionPickerModal,
  DocumentRoleDraft,
} from "@/components/enterprise/permissions/document-permission-picker-modal";
import { MemberDocRole } from "@/components/enterprise/permissions/document-permission-config-dialog";

interface DocumentSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Legacy: document metas only (roles discarded). Prefer onConfirmDrafts. */
  onSelect?: (selectedDocs: DocumentMeta[]) => void;
  /** Role-aware confirm used by members flows. */
  onConfirmDrafts?: (drafts: DocumentRoleDraft[]) => void;
  initialSelectedIds?: string[];
  /** Optional known drafts (id/name/role) for re-open editing. */
  initialDrafts?: DocumentRoleDraft[];
  multiSelect?: boolean;
  title?: string;
  defaultRole?: MemberDocRole;
}

/**
 * Role-mode wrapper around the shared document permission picker.
 * `multiSelect` is always true in the shared picker (legacy prop kept for call-site compat).
 */
export function DocumentSelectorModal({
  isOpen,
  onClose,
  onSelect,
  onConfirmDrafts,
  initialSelectedIds = [],
  initialDrafts,
  title,
  defaultRole = "editor",
}: DocumentSelectorModalProps) {
  const drafts = useMemo<DocumentRoleDraft[]>(() => {
    if (initialDrafts && initialDrafts.length > 0) return initialDrafts;
    return initialSelectedIds.map((id) => ({
      id,
      name: id,
      type: "doc",
      permission: defaultRole,
    }));
  }, [initialDrafts, initialSelectedIds, defaultRole]);

  return (
    <DocumentPermissionPickerModal
      mode="role"
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      initialDrafts={drafts}
      defaultRole={defaultRole}
      onConfirm={(next) => {
        onConfirmDrafts?.(next);
        if (onSelect) {
          onSelect(
            next.map(
              (d) =>
                ({
                  id: d.id,
                  name: d.name,
                  type: d.type,
                }) as DocumentMeta,
            ),
          );
        }
      }}
    />
  );
}
