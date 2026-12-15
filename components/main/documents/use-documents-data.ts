"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useExtracted } from "@/hooks/use-i18n";
import {
  fetchDocumentsAndCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  deleteDocument,
  updateDocumentMeta,
  reorderDocuments,
  enableShare,
  disableShare,
  updateApiShare,
  saveNewDocument,
  DocumentMeta,
  Category,
  DocumentQueryParams,
  PaginationInfo,
} from "@/lib/api";
import { detectFileType } from "@/lib/document-types";

export function useDocumentsData(queryParams?: DocumentQueryParams) {
  const t = useExtracted();
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // 弹窗状态
  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    mode: "create" | "rename";
    parentId: string | null;
    targetCat?: Category;
  }>({ open: false, mode: "create", parentId: null });
  const [catNameInput, setCatNameInput] = useState<string>("");

  const [renameDocModal, setRenameDocModal] = useState<{
    open: boolean;
    doc: DocumentMeta | null;
  }>({ open: false, doc: null });
  const [docNameInput, setDocNameInput] = useState<string>("");

  const [moveDocModal, setMoveDocModal] = useState<{
    open: boolean;
    doc: DocumentMeta | null;
  }>({ open: false, doc: null });

  const [editingTagsDoc, setEditingTagsDoc] = useState<DocumentMeta | null>(null);

  const [shareModal, setShareModal] = useState<{
    open: boolean;
    doc: DocumentMeta | null;
    shareUrl: string;
    copied: boolean;
  }>({ open: false, doc: null, shareUrl: "", copied: false });

  const [uploadModalOpen, setUploadModalOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTargetCatId, setUploadTargetCatId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmText?: string;
    onConfirm: () => void | Promise<void>;
  }>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => {},
  });

  const [totalAllDocs, setTotalAllDocs] = useState<number>(0);
  const [unclassifiedCount, setUnclassifiedCount] = useState<number>(0);

  const loadData = async (params = queryParams) => {
    try {
      setIsLoading(true);
      const res = await fetchDocumentsAndCategories(params);
      setDocuments(res.documents || []);
      setCategories(res.categories || []);
      if (res.allTags) setAllTags(res.allTags);
      if (res.pagination) setPagination(res.pagination);
      if (typeof res.totalCount === "number") {
        setTotalAllDocs(res.totalCount);
      } else if (!params?.categoryId && !params?.search && !params?.type && !params?.tag) {
        setTotalAllDocs(res.pagination?.total ?? (res.documents || []).length);
      }
      if (typeof res.unclassifiedCount === "number") {
        setUnclassifiedCount(res.unclassifiedCount);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData(queryParams);
  }, [
    queryParams?.page,
    queryParams?.pageSize,
    queryParams?.search,
    queryParams?.type,
    queryParams?.categoryId,
    queryParams?.tag,
  ]);

  // 保存分类
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = catNameInput.trim();
    if (!name) return;

    try {
      if (categoryModal.mode === "create") {
        const newCat = await createCategory(name, categoryModal.parentId);
        setCategories((prev) => [...prev, newCat]);
        toast.success(name);
      } else if (categoryModal.mode === "rename" && categoryModal.targetCat) {
        const updated = await updateCategory(categoryModal.targetCat.id, name);
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        toast.success(name);
      }
      setCategoryModal({ open: false, mode: "create", parentId: null });
      setCatNameInput("");
    } catch (err) {
      toast.error(String(err));
    }
  };

  // 删除分类
  const handleDeleteCategory = (cat: Category, onDeleted?: (id: string) => void) => {
    setConfirmModal({
      open: true,
      title: t({ id: "DeleteCategoryTitle", message: "Delete Category" }),
      description: `${cat.name}?`,
      confirmText: t({ id: "Delete", message: "Delete" }),
      onConfirm: async () => {
        try {
          const deletedIds = await deleteCategory(cat.id);
          setCategories((prev) => prev.filter((c) => !deletedIds.includes(c.id)));
          setDocuments((prev) =>
            prev.map((d) =>
              d.categoryId && deletedIds.includes(d.categoryId)
                ? { ...d, categoryId: null }
                : d
            )
          );
          onDeleted?.(cat.id);
          toast.success(t({ id: "DeleteCategorySuccess", message: "Category deleted" }));
        } catch (err) {
          toast.error(String(err));
        }
      },
    });
  };

  // 一键置顶 / 取消置顶 (采用 Optimistic UI 毫秒级瞬间响应)
  const handleTogglePin = async (doc: DocumentMeta) => {
    const nextPinned = !doc.pinned;
    const now = Date.now();
    const optimisticDoc: DocumentMeta = {
      ...doc,
      pinned: nextPinned,
      pinnedAt: nextPinned ? now : undefined,
    };

    // 立即更新前端状态，零延迟响应
    setDocuments((prev) => prev.map((d) => (d.id === doc.id ? optimisticDoc : d)));
    toast.success(
      nextPinned
        ? t({ id: "PinSuccess", message: "Document pinned to top" })
        : t({ id: "UnpinSuccess", message: "Document unpinned" })
    );

    try {
      await updateDocumentMeta(doc.id, {
        pinned: nextPinned,
        pinnedAt: nextPinned ? now : undefined,
      });
    } catch (err) {
      // 失败自动回滚
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? doc : d)));
      toast.error(String(err));
    }
  };

  // 保存标签
  const handleSaveTags = async (tags: string[]) => {
    if (!editingTagsDoc) return;
    try {
      const updated = await updateDocumentMeta(editingTagsDoc.id, { tags });
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setEditingTagsDoc(null);
      toast.success(t({ id: "UpdateTagsSuccess", message: "Tags updated successfully" }));
    } catch (err) {
      toast.error(String(err));
    }
  };

  // 开启外链 (支持提取密钥、展示/下载模式与有效期时效；可同请求开启 API 分享)
  const handleEnableShare = async (
    passcode?: string,
    shareMode?: "download" | "preview",
    expiresInHours?: number,
    apiShare?: { enabled: boolean; cacheMaxAge?: number }
  ) => {
    if (!shareModal.doc) return;
    try {
      const res = await enableShare(
        shareModal.doc.id,
        passcode,
        shareMode,
        expiresInHours,
        apiShare
      );
      const updatedDoc: DocumentMeta = {
        ...shareModal.doc,
        ...res.document,
        shareToken: res.shareToken || res.document.shareToken,
      };
      if (!res.document.apiShareEnabled) {
        delete updatedDoc.apiShareEnabled;
        delete updatedDoc.apiCacheMaxAge;
        delete updatedDoc.apiCacheVersion;
      }
      setDocuments((prev) => prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)));
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const mode = updatedDoc.shareMode;
      const queryParam =
        mode === "preview"
          ? `?token=${updatedDoc.shareToken}&mode=preview`
          : `?token=${updatedDoc.shareToken}`;
      setShareModal({
        open: true,
        doc: updatedDoc,
        shareUrl: `${origin}/share${queryParam}`,
        copied: false,
      });
      toast.success(t({ id: "ShareEnabled", message: "Share link enabled" }));
      if (res.document.apiShareEnabled) {
        toast.success(t({ id: "ApiShareEnabled", message: "API share enabled" }));
      }
    } catch (err) {
      toast.error(String(err));
      throw err;
    }
  };

  // 关闭分享
  const handleDisableShare = async () => {
    if (!shareModal.doc) return;
    const targetId = shareModal.doc.id;
    try {
      await disableShare(targetId);
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== targetId) return d;
          const next: DocumentMeta = { ...d };
          delete next.shareToken;
          delete next.sharePassword;
          delete next.shareMode;
          delete next.shareExpiresAt;
          delete next.shareCreatedAt;
          delete next.apiShareEnabled;
          delete next.apiCacheMaxAge;
          delete next.apiCacheVersion;
          return next;
        })
      );
      setShareModal({ open: false, doc: null, shareUrl: "", copied: false });
      toast.success(t({ id: "ShareDisabled", message: "Share link disabled" }));
      // Re-sync list so other docs' share/API flags stay correct after meta writes
      await loadData();
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleUpdateApiShare = async (params: {
    apiShareEnabled?: boolean;
    apiCacheMaxAge?: number;
    bumpCacheVersion?: boolean;
  }) => {
    if (!shareModal.doc) return;
    try {
      const document = await updateApiShare(shareModal.doc.id, params);
      const merged: DocumentMeta = { ...document };
      if (!document.apiShareEnabled) {
        delete merged.apiShareEnabled;
      }
      setDocuments((prev) => prev.map((d) => (d.id === merged.id ? { ...d, ...merged } : d)));
      setShareModal((prev) => ({
        ...prev,
        doc: prev.doc ? { ...prev.doc, ...merged } : merged,
      }));
      if (params.bumpCacheVersion) {
        toast.success(
          t({ id: "ApiShareCacheRefreshed", message: "API cache version updated" })
        );
      } else if (params.apiShareEnabled === true) {
        toast.success(t({ id: "ApiShareEnabled", message: "API share enabled" }));
      } else if (params.apiShareEnabled === false) {
        toast.success(t({ id: "ApiShareDisabled", message: "API share disabled" }));
      } else if (params.apiCacheMaxAge != null) {
        toast.success(t({ id: "ApiShareCacheUpdated", message: "API cache TTL updated" }));
      }
    } catch (err) {
      toast.error(String(err));
      throw err;
    }
  };

  // 复制分享
  const handleCopyShare = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setShareModal((prev) => ({ ...prev, copied: true }));
      toast.success(t({ id: "ShareCopySuccess", message: "Share information copied to clipboard" }));
      setTimeout(() => setShareModal((prev) => ({ ...prev, copied: false })), 2500);
    } catch {
      toast.error(t({ id: "CopyFailed", message: "Copy failed, please copy manually" }));
    }
  };

  // 上传本地文档
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    try {
      setIsUploading(true);
      const type = detectFileType(uploadFile.name);
      const newDoc = await saveNewDocument({
        file: uploadFile,
        name: uploadFile.name,
        type,
        categoryId: uploadTargetCatId,
      });
      setDocuments((prev) => [newDoc, ...prev]);
      setUploadModalOpen(false);
      setUploadFile(null);
      toast.success(t({ id: "UploadSuccess", message: "File uploaded successfully" }));
    } catch (err) {
      toast.error(String(err));
    } finally {
      setIsUploading(false);
    }
  };

  // 清理转义特殊符号，确保文件夹名称安全合法
  const sanitizeCategoryName = (name: string): string => {
    return name
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim() || "Untitled Folder";
  };

  // 批量上传文件夹并递归建立分类层级
  const handleUploadFolder = async (files: File[], parentCatId: string | null) => {
    if (!files || files.length === 0) return;

    try {
      setIsUploading(true);
      // 维护路径到分类 ID 的内存缓存（避免重复调用接口建同名分类）
      // 路径格式：相对层级，例如 "sub1/sub2"
      const pathToCatIdMap = new Map<string, string>();
      const currentCategories = [...categories];

      const getOrCreateCategoryPath = async (segments: string[]): Promise<string | null> => {
        let currentParent = parentCatId;
        let cumulativePath = "";

        for (const seg of segments) {
          const sanitizedSeg = sanitizeCategoryName(seg);
          cumulativePath = cumulativePath ? `${cumulativePath}/${sanitizedSeg}` : sanitizedSeg;

          if (pathToCatIdMap.has(cumulativePath)) {
            currentParent = pathToCatIdMap.get(cumulativePath)!;
            continue;
          }

          // 检查已有分类中是否已存在该同名兄弟节点
          const existing = currentCategories.find(
            (c) => c.name.toLowerCase() === sanitizedSeg.toLowerCase() && c.parentId === currentParent
          );

          if (existing) {
            currentParent = existing.id;
            pathToCatIdMap.set(cumulativePath, existing.id);
          } else {
            // 新建分类
            const newCat = await createCategory(sanitizedSeg, currentParent);
            currentCategories.push(newCat);
            currentParent = newCat.id;
            pathToCatIdMap.set(cumulativePath, newCat.id);
          }
        }

        return currentParent;
      };

      const uploadedDocs: DocumentMeta[] = [];

      for (const file of files) {
        // webkitRelativePath 格式如 "my-folder/sub-folder/file.docx"
        const relPath = file.webkitRelativePath || file.name;
        const parts = relPath.split("/").filter(Boolean);
        const fileName = parts.pop() || file.name;
        const folderSegments = parts;

        const targetCategoryId = folderSegments.length > 0
          ? await getOrCreateCategoryPath(folderSegments)
          : parentCatId;

        const type = detectFileType(fileName);
        const newDoc = await saveNewDocument({
          file,
          name: fileName,
          type,
          categoryId: targetCategoryId,
        });

        uploadedDocs.push(newDoc);
      }

      setCategories(currentCategories);
      setDocuments((prev) => [...uploadedDocs, ...prev]);
      setUploadModalOpen(false);
      setUploadFile(null);
      toast.success(
        t({
          id: "UploadFolderSuccess",
          message: "Folder and all contained files uploaded and categorized successfully",
        })
      );
      await loadData();
    } catch (err) {
      toast.error(String(err));
    } finally {
      setIsUploading(false);
    }
  };

  return {
    documents,
    setDocuments,
    categories,
    setCategories,
    isLoading,
    categoryModal,
    setCategoryModal,
    catNameInput,
    setCatNameInput,
    renameDocModal,
    setRenameDocModal,
    docNameInput,
    setDocNameInput,
    moveDocModal,
    setMoveDocModal,
    editingTagsDoc,
    setEditingTagsDoc,
    shareModal,
    setShareModal,
    uploadModalOpen,
    setUploadModalOpen,
    uploadFile,
    setUploadFile,
    uploadTargetCatId,
    setUploadTargetCatId,
    isUploading,
    confirmModal,
    setConfirmModal,
    pagination,
    setPagination,
    totalAllDocs,
    unclassifiedCount,
    allTags,
    loadData,
    handleSaveCategory,
    handleDeleteCategory,
    handleTogglePin,
    handleSaveTags,
    handleEnableShare,
    handleDisableShare,
    handleUpdateApiShare,
    handleCopyShare,
    handleUploadSubmit,
    handleUploadFolder,
  };
}
