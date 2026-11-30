"use client";

import React from "react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import {
  CODE_CREATE_EXTENSIONS,
  setStoredCreateExtension,
} from "@/components/editor/code-file-types";

interface CodeCreateExtBarProps {
  currentExt: string;
  onChangeExt: (ext: string) => void;
}

export function CodeCreateExtBar({ currentExt, onChangeExt }: CodeCreateExtBarProps) {
  const t = useExtracted();

  return (
    <div className="shrink-0 px-3 py-1.5 border-b border-border bg-muted/30 flex items-center gap-2 flex-wrap">
      <span className="text-[10px] font-medium text-muted-foreground shrink-0">
        {t({ id: "CodeEditor.ChooseExtension", message: "File extension" })}
      </span>
      <div className="flex items-center gap-1 flex-wrap">
        {CODE_CREATE_EXTENSIONS.map((ext) => {
          const active = currentExt === ext;
          return (
            <button
              key={ext}
              type="button"
              onClick={() => {
                setStoredCreateExtension(ext);
                onChangeExt(ext);
              }}
              className={cn(
                "px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition-colors cursor-pointer",
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-foreground border-border hover:bg-muted"
              )}
            >
              .{ext}
            </button>
          );
        })}
      </div>
    </div>
  );
}
