"use client";

import React, { useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Download,
  Eye,
  HardDrive,
  Clock,
  StickyNote,
} from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { formatRelativeTime } from "@/utils/recent-files";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getShareEmbeddedTableContent } from "@/lib/api";

const NoteEditor = dynamic(
  () =>
    import("@/components/editor/note-editor").then((m) => m.NoteEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[60vh] items-center justify-center text-sm text-muted-foreground">
        Loading note…
      </div>
    ),
  }
);

interface NotePreviewViewProps {
  content: string;
  docName: string;
  docSize: number;
  updatedAt: number;
  onDownload: () => void;
  /** When set, embedded tables load via the public share embed API. */
  shareToken?: string;
  sharePasscode?: string;
}

/**
 * Notion-like read-only share surface for `.note` documents.
 */
export function NotePreviewView({
  content,
  docName,
  docSize,
  updatedAt,
  onDownload,
  shareToken,
  sharePasscode,
}: NotePreviewViewProps) {
  const t = useExtracted();
  const sizeLabel =
    docSize >= 1024 * 1024
      ? `${(docSize / (1024 * 1024)).toFixed(1)} MB`
      : docSize >= 1024
        ? `${(docSize / 1024).toFixed(1)} KB`
        : `${docSize} B`;

  const loadEmbeddedTableContent = useCallback(
    async (tableFileId: string) => {
      if (!shareToken) {
        throw new Error("Share token missing for embedded table");
      }
      return getShareEmbeddedTableContent(
        shareToken,
        tableFileId,
        sharePasscode
      );
    },
    [shareToken, sharePasscode]
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <StickyNote className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">{docName}</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3 w-3" />
                  {t({ id: "NoteSharedPreview", message: "Smart Note Preview" })}
                </span>
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="h-3 w-3" />
                  {sizeLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatRelativeTime(updatedAt)}
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {t({ id: "DownloadToLocal", message: "Download to Local" })}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <NoteEditor
          initialContent={content}
          fileName={docName}
          readOnly
          loadEmbeddedTableContent={
            shareToken ? loadEmbeddedTableContent : undefined
          }
        />
      </main>
    </div>
  );
}
