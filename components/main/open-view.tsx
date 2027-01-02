"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FolderOpen, Clock, Cloud, ArrowRight, Loader2, Sparkles, Database } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import { FilePickerCard } from "@/components/file-picker-card";
import { DocumentIcon } from "@/components/document-icon";
import { getDocConfig } from "@/lib/document-types";
import { usePageTitle } from "@/hooks/use-page-title";
import { useAppStore } from "@/store";
import { fetchDocumentsAndCategories, DocumentMeta, Category } from "@/lib/api";
import { MetaDatasetsPanel } from "@/components/editor/meta-datasets-panel";
import {
  getRecentFiles,
  openRecentFile,
  removeRecentFile,
  addRecentFile,
  formatRelativeTime,
  type RecentFileRecord,
} from "@/utils/recent-files";
import { CODE_EXTENSIONS } from "@/components/editor/code-file-types";
import { openLocalFile } from "@/lib/open-local-file";
import { editorUrl, openEditor } from "@/lib/client-asset-epoch";
import { toast } from "sonner";

export function OpenView() {
  const t = useExtracted();
  usePageTitle(t({ id: "HomeTitle", message: "Online Office Suite | CIZHENYU" }));

  const [onlineDocs, setOnlineDocs] = useState<DocumentMeta[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isOnlineLoading, setIsOnlineLoading] = useState(true);

  const [recentFiles, setRecentFiles] = useState<RecentFileRecord[]>([]);
  const [isLocalLoading, setIsLocalLoading] = useState(true);
  const [metaDatasetsOpen, setMetaDatasetsOpen] = useState(false);

  const server = useAppStore((state) => state.server);

  useEffect(() => {
    loadOnlineDocs();
    loadLocalRecentFiles();
  }, []);

  const loadOnlineDocs = async () => {
    try {
      setIsOnlineLoading(true);
      const res = await fetchDocumentsAndCategories();
      setCategories(res.categories || []);
      // 仅展示系统支持编辑与查看的核心文档：Word, Excel, PowerPoint, PDF, Markdown
      const supportedTypes = new Set([
        "docx",
        "doc",
        "xlsx",
        "xls",
        "csv",
        "pptx",
        "ppt",
        "pdf",
        "md",
        "code",
        "markdown",
      ]);
      const validDocs = (res.documents || []).filter((d) => supportedTypes.has(d.type));
      // 按最后修改时间倒序排列
      const sorted = validDocs.sort((a, b) => b.updatedAt - a.updatedAt);
      setOnlineDocs(sorted.slice(0, 8));
    } catch (err) {
      console.warn("加载在线文档失败:", err);
    } finally {
      setIsOnlineLoading(false);
    }
  };

  const loadLocalRecentFiles = async () => {
    try {
      setIsLocalLoading(true);
      const files = await getRecentFiles();
      setRecentFiles(files);
    } catch (error) {
      console.error("Failed to load local recent files:", error);
    } finally {
      setIsLocalLoading(false);
    }
  };

  const handleRecentLocalFileClick = async (record: RecentFileRecord) => {
    try {
      const file = await openRecentFile(record);
      if (file) {
        await handleFileSelectWithHandle(file, record.handle);
      } else {
        await loadLocalRecentFiles();
      }
    } catch (error) {
      console.error("Failed to open recent local file:", error);
      await loadLocalRecentFiles();
    }
  };

  const handleRemoveLocalRecentFile = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await removeRecentFile(id);
      await loadLocalRecentFiles();
    } catch (error) {
      console.error("Failed to remove recent local file:", error);
    }
  };

  const handleFileSelectWithHandle = async (
    file: File,
    handle?: FileSystemFileHandle,
  ) => {
    if (handle) {
      try {
        await addRecentFile(handle);
        await loadLocalRecentFiles();
      } catch (error) {
        console.error("Failed to add to recent files:", error);
      }
    }

    const result = await openLocalFile(file, server);
    if (!result.ok) {
      toast.error(
        t({
          id: "UnsupportedLocalFileType",
          message:
            "This file type is not supported. Please open Office, PDF, Markdown, or a known source file.",
        }),
      );
      return;
    }
    if (
      result.route.startsWith("/editor") ||
      result.route.startsWith("/edit")
    ) {
      const q = result.route.includes("?")
        ? result.route.slice(result.route.indexOf("?") + 1)
        : "";
      openEditor(q);
    } else {
      window.location.assign(result.route);
    }
  };

  const codeAccept = CODE_EXTENSIONS.map((ext) => `.${ext}`).join(",");
  const pickerAccept = `.docx,.doc,.xlsx,.xls,.csv,.pptx,.ppt,.pdf,.md,.markdown,.note,.table,${codeAccept}`;

  const getCategoryName = (catId: string | null) => {
    if (!catId) return t({ id: "Uncategorized", message: "Uncategorized" });
    const cat = categories.find((c) => c.id === catId);
    return cat ? cat.name : t({ id: "Uncategorized", message: "Uncategorized" });
  };

  const newDocTypes = [
    { type: "docx", label: t({ id: "Document", message: "Document" }) },
    { type: "xlsx", label: t({ id: "Spreadsheet", message: "Spreadsheet" }) },
    { type: "pptx", label: t({ id: "Presentation", message: "Presentation" }) },
    { type: "pdf", label: t({ id: "PDF", message: "PDF" }) },
    { type: "md", label: t({ id: "NewMarkdown", message: "Markdown" }) },
    { type: "note", label: t({ id: "NewSmartNote", message: "Smart Note" }) },
    { type: "table", label: t({ id: "NewDataTable", message: "Data Table" }) },
    { type: "code", label: t({ id: "NewCodeFile", message: "Code" }) },
  ];

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* File Picker Card for uploading files */}
      <section>
        <FilePickerCard
          onFileSelectWithHandle={handleFileSelectWithHandle}
          accept={pickerAccept}
        />
      </section>

      {/* Quick Start Section */}
      <section>
        <div className="flex items-center justify-between mb-4 gap-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            {t({ id: "QuickNewDoc", message: "Quick New Document" })}
          </h2>
          <button
            type="button"
            onClick={() => setMetaDatasetsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {t({ id: "MetaDatasetsShort", message: "Metadata" })}
          </button>
        </div>
        <div className="grid grid-cols-2 md:flex md:flex-nowrap items-stretch gap-3 mb-4">
          {newDocTypes.map(({ type, label }) => {
            const doc = getDocConfig(type);
            return (
              <a
                key={type}
                href={editorUrl(`new=${type}`)}
                className={cn(
                  "flex-1 p-4 rounded-xl border transition-all duration-300 group flex flex-col justify-between",
                  "bg-card hover:shadow-md",
                  doc.hoverBorderColor,
                )}
              >
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110 duration-300",
                      doc.lightBgColor,
                    )}
                  >
                    <doc.icon className={cn("w-6 h-6", doc.color)} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground group-hover:text-primary transition-colors">
                    {type}
                  </span>
                </div>
                <div>
                  <h3 className="font-semibold text-sm group-hover:text-primary transition-colors">
                    {label}
                  </h3>
                  <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                    {t({ id: "CreateBlankDocPrefix", message: "Create blank" })} {label}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* 最近编辑的在线云端文档模块 (替换原模板板块) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-bold">
              {t({ id: "RecentlyEditedOnlineDocs", message: "Recently Edited Online Documents" })}
            </h2>
            <span className="text-xs bg-primary/10 text-primary font-medium px-2 py-0.5 rounded-full">
              {t({ id: "R2CloudSync", message: "R2 Cloud Sync" })}
            </span>
          </div>
          <Link
            href="/documents"
            className="text-xs text-primary font-medium hover:underline flex items-center gap-1 group"
          >
            {t({ id: "ViewAllOnlineDocs", message: "View all online documents" })}
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        {isOnlineLoading ? (
          <div className="bg-card/50 border border-border rounded-xl p-8 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-xs">{t({ id: "LoadingR2Docs", message: "Loading documents from R2 cloud storage..." })}</p>
            </div>
          </div>
        ) : onlineDocs.length === 0 ? (
          <div className="bg-card/50 border border-dashed border-border rounded-xl p-8 text-center">
            <Cloud className="w-10 h-10 mx-auto mb-2 text-muted-foreground/40" />
            <p className="text-sm font-medium text-foreground mb-1">
              {t({ id: "NoCloudDocs", message: "No documents in cloud storage" })}
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              {t({ id: "NoCloudDocsHint", message: "Edit documents and press Ctrl+S to save directly to Cloudflare R2" })}
            </p>
            <a
              href={editorUrl("new=docx")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-medium rounded-lg shadow-sm hover:bg-primary/90 transition-all"
            >
              {t({ id: "NewWordDoc", message: "New Word Document" })}
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {onlineDocs.map((doc) => {
              const docCfg = getDocConfig(doc.type);
              return (
                <div
                  key={doc.id}
                  onClick={() =>
                    openEditor(
                      `docId=${encodeURIComponent(doc.id)}&type=${doc.type}`,
                    )
                  }
                  className="group relative flex flex-col justify-between p-4 rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200 cursor-pointer text-left"
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div
                      className={cn(
                        "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                        docCfg.lightBgColor,
                      )}
                    >
                      <docCfg.icon className={cn("w-5 h-5", docCfg.color)} />
                    </div>
                    <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full truncate max-w-[100px]">
                      {getCategoryName(doc.categoryId)}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-semibold text-sm truncate text-foreground group-hover:text-primary transition-colors">
                      {doc.name}
                    </h3>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2">
                      <span>{formatRelativeTime(doc.updatedAt)}</span>
                      <span>{(doc.size / 1024).toFixed(1)} KB</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 本地历史打开文件记录 */}
      {recentFiles.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Clock className="w-5 h-5 text-muted-foreground" />
              {t({ id: "LocalOpenHistory", message: "Local Temporary Open History" })}
            </h2>
          </div>
          <div className="rounded-xl border border-border bg-card/60 overflow-hidden divide-y divide-border">
            {recentFiles.map((file) => (
              <div
                key={file.path}
                onClick={() => handleRecentLocalFileClick(file)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-sidebar-hover transition-colors group cursor-pointer"
                title={t({ id: "ReopenLocalFile", message: "Reopen this local file" })}
              >
                <div className="flex items-center gap-3">
                  <DocumentIcon type={file.type} size="sm" />
                  <div className="text-left">
                    <p className="font-medium text-sm text-foreground">{file.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatRelativeTime(file.updatedAt)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={(e) => handleRemoveLocalRecentFile(e, file.path)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-border/50 rounded"
                  title={t({ id: "RemoveRecord", message: "Remove record" })}
                >
                  <span className="text-xs text-muted-foreground hover:text-foreground">×</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <MetaDatasetsPanel
        open={metaDatasetsOpen}
        onOpenChange={setMetaDatasetsOpen}
      />
    </div>
  );
}
