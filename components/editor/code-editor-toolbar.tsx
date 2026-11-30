"use client";

import React from "react";
import { AlignLeft, Braces, Minimize2, ShieldAlert, ShieldCheck, Loader2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";

interface CodeEditorToolbarProps {
  showJsonTools: boolean;
  lintEnabled: boolean;
  isFormatting: boolean;
  onFormat: () => void;
  onBeautifyJson: () => void;
  onMinifyJson: () => void;
  onToggleLint: () => void;
}

export function CodeEditorToolbar({
  showJsonTools,
  lintEnabled,
  isFormatting,
  onFormat,
  onBeautifyJson,
  onMinifyJson,
  onToggleLint,
}: CodeEditorToolbarProps) {
  const t = useExtracted();

  const btnClass =
    "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none";

  return (
    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
      <button
        type="button"
        className={btnClass}
        onClick={onFormat}
        disabled={isFormatting}
        title={t({ id: "CodeEditor.FormatHint", message: "Format document (Shift+Alt+F)" })}
      >
        {isFormatting ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <AlignLeft className="w-3 h-3" />
        )}
        <span>{t({ id: "CodeEditor.Format", message: "Format" })}</span>
      </button>

      {showJsonTools && (
        <>
          <button type="button" className={btnClass} onClick={onBeautifyJson} disabled={isFormatting}>
            <Braces className="w-3 h-3" />
            <span>{t({ id: "CodeEditor.BeautifyJson", message: "Beautify JSON" })}</span>
          </button>
          <button type="button" className={btnClass} onClick={onMinifyJson} disabled={isFormatting}>
            <Minimize2 className="w-3 h-3" />
            <span>{t({ id: "CodeEditor.MinifyJson", message: "Minify JSON" })}</span>
          </button>
        </>
      )}

      <button
        type="button"
        className={cn(btnClass, lintEnabled && "border-primary/40 bg-primary/5 text-primary")}
        onClick={onToggleLint}
        title={t({
          id: "CodeEditor.LintToggleHint",
          message: "Toggle syntax diagnostics",
        })}
      >
        {lintEnabled ? (
          <ShieldCheck className="w-3 h-3" />
        ) : (
          <ShieldAlert className="w-3 h-3 text-muted-foreground" />
        )}
        <span>
          {lintEnabled
            ? t({ id: "CodeEditor.LintOn", message: "Lint On" })
            : t({ id: "CodeEditor.LintOff", message: "Lint Off" })}
        </span>
      </button>
    </div>
  );
}
