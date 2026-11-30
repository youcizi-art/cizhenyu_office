"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useExtracted } from "@/hooks/use-i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileText, Settings2, X } from "lucide-react";
import { DocumentMeta, Category } from "@/lib/api";
import { DocumentAction } from "@/functions/lib/permission-types";
import { DocumentScopeBrowserPanel } from "@/components/enterprise/permissions/document-scope-browser-panel";
import {
  ActionsPermissionValue,
  DocumentPermissionConfigDialog,
  DocumentPermissionMode,
  MemberDocRole,
} from "@/components/enterprise/permissions/document-permission-config-dialog";
import { sanitizeDraftActions } from "@/lib/document-permission-capabilities";

export interface DocumentPermissionDraftBase {
  id: string;
  name: string;
  type: string;
}

export interface DocumentActionsDraft extends DocumentPermissionDraftBase {
  allowActions: DocumentAction[];
  denyActions: DocumentAction[];
}

export interface DocumentRoleDraft extends DocumentPermissionDraftBase {
  permission: MemberDocRole;
}

type DraftMapValue = DocumentActionsDraft | DocumentRoleDraft;

interface CommonProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
}

interface ActionsModeProps extends CommonProps {
  mode: "actions";
  initialDrafts?: DocumentActionsDraft[];
  defaultAllowActions?: DocumentAction[];
  defaultDenyActions?: DocumentAction[];
  onConfirm: (drafts: DocumentActionsDraft[]) => void;
}

interface RoleModeProps extends CommonProps {
  mode: "role";
  initialDrafts?: DocumentRoleDraft[];
  defaultRole?: MemberDocRole;
  onConfirm: (drafts: DocumentRoleDraft[]) => void;
}

export type DocumentPermissionPickerModalProps = ActionsModeProps | RoleModeProps;

function cloneActions(actions: DocumentAction[]): DocumentAction[] {
  return [...actions];
}

function isActionsDraft(d: DraftMapValue): d is DocumentActionsDraft {
  return "allowActions" in d;
}

export function DocumentPermissionPickerModal(props: DocumentPermissionPickerModalProps) {
  const t = useExtracted();
  const { isOpen, onClose, title, mode } = props;

  const defaultAllow: DocumentAction[] =
    mode === "actions"
      ? props.defaultAllowActions ?? (["view", "download"] as DocumentAction[])
      : (["view", "download"] as DocumentAction[]);
  const defaultDeny: DocumentAction[] =
    mode === "actions"
      ? props.defaultDenyActions ?? ([] as DocumentAction[])
      : ([] as DocumentAction[]);
  const defaultRole: MemberDocRole =
    mode === "role" ? props.defaultRole ?? "editor" : "editor";
  const initialDrafts = props.initialDrafts || [];

  const [loading, setLoading] = useState(false);
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCatId, setSelectedCatId] = useState("all");
  const [selectedTag, setSelectedTag] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [draftMap, setDraftMap] = useState<Map<string, DraftMapValue>>(new Map());
  const [batchTargetIds, setBatchTargetIds] = useState<Set<string>>(new Set());
  const [mobileTab, setMobileTab] = useState<"browse" | "selected">("browse");

  const [configOpen, setConfigOpen] = useState(false);
  const [configTargetIds, setConfigTargetIds] = useState<string[]>([]);
  const [configSeedActions, setConfigSeedActions] = useState<ActionsPermissionValue>({
    allowActions: ["view", "download"],
    denyActions: [],
  });
  const [configSeedRole, setConfigSeedRole] = useState<MemberDocRole>("editor");

  useEffect(() => {
    if (!isOpen) return;
    const next = new Map<string, DraftMapValue>();
    initialDrafts.forEach((d) => {
      if (mode === "actions" && isActionsDraft(d as DraftMapValue)) {
        const a = d as DocumentActionsDraft;
        next.set(a.id, {
          ...a,
          allowActions: [...a.allowActions],
          denyActions: [...a.denyActions],
        });
      } else if (mode === "role") {
        const r = d as DocumentRoleDraft;
        next.set(r.id, { ...r, permission: r.permission });
      }
    });
    setDraftMap(next);
    setBatchTargetIds(new Set(initialDrafts.map((d) => d.id)));
    setSearch("");
    setSelectedCatId("all");
    setSelectedTag("all");
    setPage(1);
    setMobileTab("browse");
    setConfigOpen(false);
  }, [isOpen]); // intentionally reset from initialDrafts when opening

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("pageSize", "10");
    if (search.trim()) params.set("search", search.trim());
    if (selectedCatId !== "all") params.set("categoryId", selectedCatId);
    if (selectedTag !== "all") params.set("tag", selectedTag);

    fetch(`/api/documents?${params.toString()}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setDocuments(data.documents || []);
        if (data.categories) setCategories(data.categories);
        if (data.allTags) setTags(data.allTags);
        if (data.pagination) {
          setTotalPages(data.pagination.totalPages || 1);
          setTotal(data.pagination.total || 0);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, page, search, selectedCatId, selectedTag]);

  const selectedDrafts = useMemo(() => Array.from(draftMap.values()), [draftMap]);
  const selectedIds = useMemo(() => new Set(draftMap.keys()), [draftMap]);
  const pageIds = documents.map((d) => d.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => draftMap.has(id));

  const makeDefaultDraft = (doc: DocumentMeta): DraftMapValue => {
    if (mode === "actions") {
      return {
        id: doc.id,
        name: doc.name,
        type: doc.type,
        allowActions: cloneActions(defaultAllow),
        denyActions: cloneActions(defaultDeny),
      };
    }
    return {
      id: doc.id,
      name: doc.name,
      type: doc.type,
      permission: defaultRole,
    };
  };

  const upsertDraft = (doc: DocumentMeta) => {
    setDraftMap((prev) => {
      const next = new Map(prev);
      if (next.has(doc.id)) {
        next.delete(doc.id);
        setBatchTargetIds((ids) => {
          const copy = new Set(ids);
          copy.delete(doc.id);
          return copy;
        });
      } else {
        next.set(doc.id, makeDefaultDraft(doc));
        setBatchTargetIds((ids) => new Set(ids).add(doc.id));
        setMobileTab("selected");
      }
      return next;
    });
  };

  const toggleSelectAllPage = () => {
    setDraftMap((prev) => {
      const next = new Map(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
        setBatchTargetIds((ids) => {
          const copy = new Set(ids);
          pageIds.forEach((id) => copy.delete(id));
          return copy;
        });
      } else {
        documents.forEach((doc) => {
          if (!next.has(doc.id)) next.set(doc.id, makeDefaultDraft(doc));
        });
        setBatchTargetIds((ids) => {
          const copy = new Set(ids);
          pageIds.forEach((id) => copy.add(id));
          return copy;
        });
        setMobileTab("selected");
      }
      return next;
    });
  };

  const openConfigForDocs = (ids: string[]) => {
    if (ids.length === 0) return;
    const first = draftMap.get(ids[0]);
    if (mode === "actions" && first && isActionsDraft(first)) {
      setConfigSeedActions({
        allowActions: [...first.allowActions],
        denyActions: [...first.denyActions],
      });
    } else if (mode === "role" && first && !isActionsDraft(first)) {
      setConfigSeedRole(first.permission);
    } else if (mode === "actions") {
      setConfigSeedActions({
        allowActions: cloneActions(defaultAllow),
        denyActions: cloneActions(defaultDeny),
      });
    } else {
      setConfigSeedRole(defaultRole);
    }
    setConfigTargetIds(ids);
    setConfigOpen(true);
  };

  const applyConfigActions = (value: ActionsPermissionValue) => {
    setDraftMap((prev) => {
      const next = new Map(prev);
      configTargetIds.forEach((id) => {
        const cur = next.get(id);
        if (!cur || !isActionsDraft(cur)) return;
        const sanitized = sanitizeDraftActions(
          cur.type,
          value.allowActions,
          value.denyActions,
        );
        next.set(id, {
          ...cur,
          allowActions: cloneActions(sanitized.allowActions),
          denyActions: cloneActions(sanitized.denyActions),
        });
      });
      return next;
    });
  };

  const applyConfigRole = (value: { permission: MemberDocRole }) => {
    setDraftMap((prev) => {
      const next = new Map(prev);
      configTargetIds.forEach((id) => {
        const cur = next.get(id);
        if (!cur || isActionsDraft(cur)) return;
        next.set(id, { ...cur, permission: value.permission });
      });
      return next;
    });
  };

  const handleConfirm = () => {
    const list = Array.from(draftMap.values());
    if (mode === "actions") {
      props.onConfirm(list.filter(isActionsDraft));
    } else {
      props.onConfirm(list.filter((d): d is DocumentRoleDraft => !isActionsDraft(d)));
    }
    onClose();
  };

  const batchCheckedCount = selectedDrafts.filter((d) => batchTargetIds.has(d.id)).length;
  const isBatchConfig = configTargetIds.length > 1;
  const configTitle = isBatchConfig
    ? t({ id: "Enterprise.RBAC.ConfigureBatchTitle", message: "Batch configure permissions" })
    : t({ id: "Enterprise.RBAC.ConfigurePermTitle", message: "Configure document permissions" });
  const configDesc = isBatchConfig
    ? t(
        {
          id: "Enterprise.RBAC.ConfigureBatchHint",
          message: "Changes apply to all checked selected documents ({count}).",
        },
        { count: configTargetIds.length },
      )
    : t({
        id: "Enterprise.RBAC.ConfigureSingleHint",
        message: "Changes apply only to this document.",
      });

  const browser = (
    <DocumentScopeBrowserPanel
      loading={loading}
      documents={documents}
      categories={categories}
      tags={tags}
      search={search}
      selectedCatId={selectedCatId}
      selectedTag={selectedTag}
      page={page}
      totalPages={totalPages}
      total={total}
      selectedIds={selectedIds}
      activeDocId={null}
      onSearchChange={(value) => {
        setSearch(value);
        setPage(1);
      }}
      onCategoryChange={(value) => {
        setSelectedCatId(value);
        setPage(1);
      }}
      onTagChange={(value) => {
        setSelectedTag(value);
        setPage(1);
      }}
      onPageChange={setPage}
      onToggleDoc={upsertDraft}
      onActivateDoc={() => setMobileTab("selected")}
      onToggleSelectAllPage={toggleSelectAllPage}
    />
  );

  const selectedPane = (
    <div className="flex flex-col min-h-0 bg-muted/10 h-full">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-foreground">
          {t({ id: "Enterprise.RBAC.SelectedDocsTitle", message: "Selected documents" })}
        </h4>
        <button
          type="button"
          disabled={batchCheckedCount === 0}
          onClick={() =>
            openConfigForDocs(
              selectedDrafts.filter((d) => batchTargetIds.has(d.id)).map((d) => d.id),
            )
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-[11px] font-semibold text-primary-foreground disabled:opacity-40 cursor-pointer"
        >
          <Settings2 className="h-3 w-3" />
          {t({ id: "Enterprise.RBAC.OpenBatchConfig", message: "Batch configure" })}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-[200px]">
        {selectedDrafts.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center text-muted-foreground border border-dashed border-border rounded-xl px-4">
            <FileText className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-xs">
              {t({
                id: "Enterprise.RBAC.NoDocSelectedYet",
                message:
                  "Select documents on the left. Permission settings open in a nested dialog.",
              })}
            </p>
          </div>
        ) : (
          selectedDrafts.map((draft) => {
            const inBatch = batchTargetIds.has(draft.id);
            const summary = isActionsDraft(draft)
              ? t(
                  {
                    id: "Enterprise.RBAC.PermSummaryActions",
                    message: "Allow {allow} / Deny {deny}",
                  },
                  { allow: draft.allowActions.length, deny: draft.denyActions.length },
                )
              : t(
                  { id: "Enterprise.RBAC.PermSummaryRole", message: "{role}" },
                  {
                    role:
                      draft.permission === "editor"
                        ? t({ id: "Enterprise.Permission.Editor", message: "Can Edit" })
                        : t({ id: "Enterprise.Permission.Viewer", message: "Can View" }),
                  },
                );

            return (
              <div
                key={draft.id}
                className="rounded-xl border border-border bg-background p-3 flex items-start gap-2"
              >
                <input
                  type="checkbox"
                  checked={inBatch}
                  onChange={() => {
                    setBatchTargetIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(draft.id)) next.delete(draft.id);
                      else next.add(draft.id);
                      return next;
                    });
                  }}
                  className="mt-1 accent-primary cursor-pointer"
                  title={t({ id: "Enterprise.RBAC.AddToBatch", message: "Check for batch" })}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-foreground truncate">{draft.name}</div>
                  <div className="text-[10px] text-muted-foreground uppercase font-mono mt-0.5">
                    {draft.type}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">{summary}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openConfigForDocs([draft.id])}
                    className="h-7 px-2 rounded-lg border border-border text-[11px] font-semibold text-primary hover:bg-primary/5 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Settings2 className="h-3 w-3" />
                    {t({ id: "Enterprise.RBAC.EditDocPerm", message: "Configure permissions" })}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      upsertDraft({
                        id: draft.id,
                        name: draft.name,
                        type: draft.type,
                      } as DocumentMeta)
                    }
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                    title={t({ id: "Delete", message: "Remove" })}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-[min(96vw,1120px)] w-full h-[min(90vh,820px)] flex flex-col p-0 overflow-hidden gap-0 sm:max-w-[min(96vw,1120px)]">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-border shrink-0">
            <DialogTitle className="text-base font-bold text-foreground flex items-center justify-between gap-3 pr-8">
              <span>
                {title ||
                  t({
                    id: "Enterprise.RBAC.SelectDocumentTitle",
                    message: "Select Target Documents for Rule",
                  })}
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {selectedDrafts.length} {t({ id: "Selected", message: "selected" })}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t({
                id: "Enterprise.RBAC.MultiDocPermDesc",
                message:
                  "Select documents on the left. Use Configure on each row, or Batch, to set permissions in a nested dialog.",
              })}
            </DialogDescription>

            {/* Mobile tabs */}
            <div className="mt-3 grid grid-cols-2 gap-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileTab("browse")}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  mobileTab === "browse"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {t({ id: "Enterprise.RBAC.BrowseTab", message: "Browse" })}
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("selected")}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  mobileTab === "selected"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {t(
                  { id: "Enterprise.RBAC.SelectedTab", message: "Selected ({count})" },
                  { count: selectedDrafts.length },
                )}
              </button>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-hidden">
            {/* Desktop split */}
            <div className="hidden lg:grid lg:grid-cols-2 h-full min-h-0">
              {browser}
              {selectedPane}
            </div>
            {/* Mobile single pane */}
            <div className="lg:hidden h-full min-h-0">
              {mobileTab === "browse" ? browser : selectedPane}
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-border gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-border text-foreground hover:bg-muted cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedDrafts.length === 0}
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground shadow hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
            >
              {t({ id: "ConfirmSelection", message: "Confirm Selection" })} (
              {selectedDrafts.length})
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentPermissionConfigDialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        mode={mode as DocumentPermissionMode}
        title={configTitle}
        description={configDesc}
        fileType={
          configTargetIds.length === 1
            ? draftMap.get(configTargetIds[0])?.type
            : undefined
        }
        fileTypes={configTargetIds
          .map((id) => draftMap.get(id)?.type)
          .filter((ft): ft is string => Boolean(ft))}
        initialActions={configSeedActions}
        initialRole={configSeedRole}
        onApplyActions={applyConfigActions}
        onApplyRole={applyConfigRole}
      />
    </>
  );
}
