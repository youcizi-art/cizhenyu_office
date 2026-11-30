"use client";

import React from "react";
import { DocumentAction } from "@/functions/lib/permission-types";
import {
  DocumentActionsDraft,
  DocumentPermissionPickerModal,
} from "@/components/enterprise/permissions/document-permission-picker-modal";

/** @deprecated Prefer DocumentActionsDraft from document-permission-picker-modal */
export type DocumentScopeRuleDraft = DocumentActionsDraft;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (drafts: DocumentActionsDraft[]) => void;
  title?: string;
  initialDrafts?: DocumentActionsDraft[];
  defaultAllowActions?: DocumentAction[];
  defaultDenyActions?: DocumentAction[];
}

/** Thin actions-mode wrapper around the shared document permission picker. */
export function DocumentScopeRulePickerModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  initialDrafts,
  defaultAllowActions,
  defaultDenyActions,
}: Props) {
  return (
    <DocumentPermissionPickerModal
      mode="actions"
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={title}
      initialDrafts={initialDrafts}
      defaultAllowActions={defaultAllowActions}
      defaultDenyActions={defaultDenyActions}
    />
  );
}
