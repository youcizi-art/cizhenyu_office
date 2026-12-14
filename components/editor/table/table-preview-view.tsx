"use client";

import React from "react";
import { Download, Table2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { LanguageSwitcher } from "@/components/language-switcher";
import { TableModule } from "./table-module";

interface TablePreviewViewProps {
  content: string;
  docName: string;
  onDownload: () => void;
}

export function TablePreviewView({
  content,
  docName,
  onDownload,
}: TablePreviewViewProps) {
  const t = useExtracted();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Table2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">{docName}</h1>
              <p className="text-[11px] text-muted-foreground">
                {t({ id: "TableSharedPreview", message: "Data Table Preview" })}
              </p>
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
      <main className="flex-1 min-h-0 h-[calc(100vh-57px)]">
        <TableModule initialContent={content} readOnly />
      </main>
    </div>
  );
}
