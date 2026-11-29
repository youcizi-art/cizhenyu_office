"use client";

import React, { useState, useEffect } from "react";
import {
  FolderPlus,
  Share2,
  Copy,
  Check,
  Globe,
  Upload,
  FileUp,
  X,
  Tag,
  KeyRound,
  RefreshCw,
  AlertTriangle,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Category, DocumentMeta } from "@/lib/api";

// 随机生成 4 位字母数字提取密钥
function generatePasscode(): string {
  const chars = "23456789abcdefghjkmnpqrstuvwxyz";
  let result = "";
  for (let i = 0; i < 4; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * 分类创建与重命名弹窗
 */
export function CategoryModal({
  open,
  mode,
  catName,
  onChangeCatName,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "rename";
  catName: string;
  onChangeCatName: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useExtracted();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-xl bg-primary/10 text-primary">
            <FolderPlus className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-foreground">
            {mode === "create"
              ? t({ id: "CreateCategoryTitle", message: "New Category" })
              : t({ id: "RenameCategoryTitle", message: "Rename Category" })}
          </h2>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <input
            type="text"
            value={catName}
            onChange={(e) => onChangeCatName(e.target.value)}
            placeholder={t({ id: "CategoryNamePlaceholder", message: "Enter category name..." })}
            className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-sm focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="submit"
              disabled={!catName.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {t({ id: "Save", message: "Save" })}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * 文档重命名弹窗
 */
export function RenameDocModal({
  open,
  docName,
  onChangeDocName,
  onClose,
  onSubmit,
}: {
  open: boolean;
  docName: string;
  onChangeDocName: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const t = useExtracted();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95">
        <h2 className="text-base font-semibold text-foreground mb-4">
          {t({ id: "RenameDocTitle", message: "Rename Document" })}
        </h2>
        <form onSubmit={onSubmit} className="space-y-4">
          <input
            type="text"
            value={docName}
            onChange={(e) => onChangeDocName(e.target.value)}
            placeholder={t({ id: "DocNamePlaceholder", message: "Enter document name..." })}
            className="w-full px-3.5 py-2 rounded-xl border border-border bg-background text-sm focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="submit"
              disabled={!docName.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {t({ id: "Save", message: "Save" })}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { CategoryTreeSelector } from "./category-tree-selector";

/**
 * 移动文档分类弹窗 (树形层级展示 + 选中状态 + 明确确认按钮)
 */
export function MoveDocModal({
  open,
  categories,
  currentCatId,
  onClose,
  onSelectCategory,
}: {
  open: boolean;
  categories: Category[];
  currentCatId: string | null;
  onClose: () => void;
  onSelectCategory: (catId: string | null) => void;
}) {
  const t = useExtracted();
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedCatId(currentCatId);
    }
  }, [open, currentCatId]);

  if (!open) return null;

  const handleConfirm = () => {
    onSelectCategory(selectedCatId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95">
        <h2 className="text-base font-semibold text-foreground mb-1">
          {t({ id: "MoveDocTitle", message: "Move Document to Category" })}
        </h2>
        <p className="text-xs text-muted-foreground mb-3">
          {t({ id: "SelectTargetCategoryHint", message: "Select target category and click Confirm to move." })}
        </p>

        <div className="my-3">
          <CategoryTreeSelector
            categories={categories}
            selectedCatId={selectedCatId}
            onSelect={setSelectedCatId}
            maxHeightClass="max-h-64"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors cursor-pointer"
          >
            {t({ id: "Cancel", message: "Cancel" })}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
          >
            {t({ id: "ConfirmMove", message: "Confirm Move" })}
          </button>
        </div>
      </div>
    </div>
  );
}

export { EditTagsModal } from "./tags-modal";
export { ShareModal } from "./share-modal";


/**
 * 本地文档与文件夹上传弹窗
 */
export function UploadModal({
  open,
  categories,
  uploadFile,
  targetCatId,
  isUploading,
  onSelectFile,
  onChangeTargetCat,
  onClose,
  onSubmit,
  onUploadFolder,
}: {
  open: boolean;
  categories: Category[];
  uploadFile: File | null;
  targetCatId: string | null;
  isUploading: boolean;
  onSelectFile: (file: File | null) => void;
  onChangeTargetCat: (catId: string | null) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onUploadFolder?: (files: File[], parentCatId: string | null) => void | Promise<void>;
}) {
  const t = useExtracted();
  const [uploadMode, setUploadMode] = useState<"file" | "folder">("file");
  const [folderFiles, setFolderFiles] = useState<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const folderInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setUploadMode("file");
      setFolderFiles([]);
    }
  }, [open]);

  if (!open) return null;

  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    setFolderFiles(files);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadMode === "folder") {
      if (folderFiles.length === 0) return;
      if (onUploadFolder) {
        await onUploadFolder(folderFiles, targetCatId);
      }
    } else {
      onSubmit(e);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Upload className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              {uploadMode === "folder"
                ? t({ id: "UploadFolderModalTitle", message: "Upload Folder & Auto-Categorize" })
                : t({ id: "UploadModalTitle", message: "Upload File to Cloud" })}
            </h2>
          </div>

          {/* 上传模式切换 Tabs */}
          <div className="flex items-center p-0.5 rounded-lg bg-muted text-xs">
            <button
              type="button"
              onClick={() => {
                setUploadMode("file");
                setFolderFiles([]);
              }}
              className={cn(
                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer",
                uploadMode === "file"
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t({ id: "UploadFileMode", message: "File" })}
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMode("folder");
                onSelectFile(null);
              }}
              className={cn(
                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer",
                uploadMode === "folder"
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t({ id: "UploadFolderMode", message: "Folder" })}
            </button>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* 单文件模式 Input */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => onSelectFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          {/* 文件夹模式 Input */}
          <input
            ref={folderInputRef}
            type="file"
            /* @ts-ignore */
            webkitdirectory=""
            directory=""
            multiple
            onChange={handleFolderChange}
            className="hidden"
          />

          {uploadMode === "file" ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all",
                uploadFile
                  ? "border-primary/50 bg-primary/5"
                  : "border-border hover:border-primary/40 hover:bg-muted/30"
              )}
            >
              <div className="mx-auto w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                <FileUp className="w-6 h-6" />
              </div>
              {uploadFile ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground truncate">{uploadFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(uploadFile.size / 1024).toFixed(1)} KB · {t({ id: "ClickToReselect", message: "Click to reselect" })}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    {t({ id: "ClickToSelectFile", message: "Click to select a file" })}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t({
                      id: "AllFormatsSupportedHint",
                      message: "All file types supported (Office, PDF, Markdown, Images, Videos, Audio, etc.)",
                    })}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => folderInputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all",
                folderFiles.length > 0
                  ? "border-emerald-500/50 bg-emerald-500/5"
                  : "border-border hover:border-emerald-500/40 hover:bg-muted/30"
              )}
            >
              <div className="mx-auto w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
                <FolderPlus className="w-6 h-6" />
              </div>
              {folderFiles.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {folderFiles[0].webkitRelativePath ? folderFiles[0].webkitRelativePath.split("/")[0] : "Folder"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {folderFiles.length} {t({ id: "FilesInFolder", message: "files detected across folders" })} · {t({ id: "ClickToReselect", message: "Click to reselect" })}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    {t({ id: "ClickToSelectFolder", message: "Click to select a directory/folder" })}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t({
                      id: "FolderUploadHint",
                      message: "Sub-folders will automatically map to nested categories seamlessly.",
                    })}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              {t({ id: "SaveToCategoryLabel", message: "Save to Category:" })}
            </label>
            <CategoryTreeSelector
              categories={categories}
              selectedCatId={targetCatId}
              onSelect={onChangeTargetCat}
              maxHeightClass="max-h-40"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors cursor-pointer"
            >
              {t({ id: "Cancel", message: "Cancel" })}
            </button>
            <button
              type="submit"
              disabled={(uploadMode === "file" && !uploadFile) || (uploadMode === "folder" && folderFiles.length === 0) || isUploading}
              className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {isUploading ? t({ id: "Uploading", message: "Uploading..." }) : t({ id: "ConfirmUpload", message: "Confirm Upload" })}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * 通用操作确认弹窗
 */
export function ConfirmModal({
  open,
  title,
  description,
  confirmText,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmText?: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const t = useExtracted();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-center gap-2 mb-2">
          <div className="p-2 rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed mb-6">{description}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors cursor-pointer"
          >
            {t({ id: "Cancel", message: "Cancel" })}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors cursor-pointer"
          >
            {confirmText || t({ id: "Confirm", message: "Confirm" })}
          </button>
        </div>
      </div>
    </div>
  );
}
