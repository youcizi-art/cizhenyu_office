"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Code2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import { DocumentMeta, getShareApiJsonUrl } from "@/lib/api";

const CACHE_PRESETS = [
  { value: 300, labelId: "ApiShareCache5m", label: "5 minutes" },
  { value: 3600, labelId: "ApiShareCache1h", label: "1 hour" },
  { value: 86400, labelId: "ApiShareCache24h", label: "24 hours" },
] as const;

export interface ApiShareDraft {
  enabled: boolean;
  cacheMaxAge: number;
}

interface ApiSharePanelProps {
  doc: DocumentMeta;
  busy?: boolean;
  /** When false, panel is draft-only and applies with Enable Sharing. */
  shareLinkReady: boolean;
  onDraftChange?: (draft: ApiShareDraft) => void;
  onUpdate: (params: {
    apiShareEnabled?: boolean;
    apiCacheMaxAge?: number;
    bumpCacheVersion?: boolean;
  }) => void | Promise<void>;
  onCopy: (text: string) => void;
}

/**
 * API share controls for every document type.
 * - Before share link: draft checkbox (applied when enabling the link).
 * - After share link: draft + Confirm before writing server/cache settings.
 */
export function ApiSharePanel({
  doc,
  busy = false,
  shareLinkReady,
  onDraftChange,
  onUpdate,
  onCopy,
}: ApiSharePanelProps) {
  const t = useExtracted();
  const [copied, setCopied] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const isBusy = busy || localBusy;

  const serverEnabled = Boolean(doc.apiShareEnabled);
  const serverCacheMaxAge = doc.apiCacheMaxAge ?? 3600;
  const cacheVersion = doc.apiCacheVersion ?? 1;
  const hasPassword = Boolean(doc.sharePassword);

  const [draftEnabled, setDraftEnabled] = useState(serverEnabled);
  const [draftCacheMaxAge, setDraftCacheMaxAge] = useState(serverCacheMaxAge);

  useEffect(() => {
    setDraftEnabled(shareLinkReady ? serverEnabled : false);
    setDraftCacheMaxAge(serverCacheMaxAge);
  }, [doc.id, doc.shareToken, shareLinkReady, serverEnabled, serverCacheMaxAge]);

  useEffect(() => {
    onDraftChange?.({ enabled: draftEnabled, cacheMaxAge: draftCacheMaxAge });
  }, [draftEnabled, draftCacheMaxAge, onDraftChange]);

  const dirty =
    shareLinkReady &&
    (draftEnabled !== serverEnabled ||
      (draftEnabled && !hasPassword && draftCacheMaxAge !== serverCacheMaxAge));

  const apiUrl = useMemo(() => {
    if (!shareLinkReady || !doc.shareToken || !serverEnabled) return "";
    return getShareApiJsonUrl(doc.shareToken, {
      passcode: hasPassword ? doc.sharePassword : undefined,
      cacheVersion,
    });
  }, [
    shareLinkReady,
    doc.shareToken,
    doc.sharePassword,
    hasPassword,
    serverEnabled,
    cacheVersion,
  ]);

  const run = async (fn: () => void | Promise<void>) => {
    if (isBusy) return;
    setLocalBusy(true);
    try {
      await fn();
    } finally {
      setLocalBusy(false);
    }
  };

  const handleConfirm = () =>
    run(async () => {
      await onUpdate({
        apiShareEnabled: draftEnabled,
        ...(draftEnabled && !hasPassword
          ? { apiCacheMaxAge: draftCacheMaxAge }
          : {}),
      });
    });

  const handleReset = () => {
    setDraftEnabled(serverEnabled);
    setDraftCacheMaxAge(serverCacheMaxAge);
  };

  const handleCopy = () => {
    if (!apiUrl) return;
    onCopy(apiUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Code2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span>{t({ id: "ApiShareTitle", message: "API Share" })}</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
            {shareLinkReady
              ? t({
                  id: "ApiShareHint",
                  message:
                    "Expose a stable JSON endpoint for SSG and static sites. Requires an active share link.",
                })
              : t({
                  id: "ApiSharePendingHint",
                  message:
                    "Available for every file type. Check this box, then enable the share link — API share is applied together.",
                })}
          </p>
        </div>
        <label className="flex items-center gap-1.5 shrink-0 cursor-pointer text-[11px] font-medium">
          <input
            type="checkbox"
            checked={draftEnabled}
            disabled={isBusy}
            onChange={(e) => setDraftEnabled(e.target.checked)}
            className="rounded border-border text-primary focus:ring-primary w-3.5 h-3.5"
          />
          <span>
            {draftEnabled
              ? t({ id: "ApiShareOn", message: "On" })
              : t({ id: "ApiShareOff", message: "Off" })}
          </span>
        </label>
      </div>

      {draftEnabled && (
        <div className="space-y-3 animate-in fade-in">
          {hasPassword && shareLinkReady ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-500/10 rounded-lg px-2.5 py-2 leading-relaxed">
              {t({
                id: "ApiShareNoCacheWithPassword",
                message:
                  "Passcode is enabled — API responses are not CDN-cached (private, no-store).",
              })}
            </p>
          ) : !hasPassword ? (
            <div className="space-y-2">
              <span className="text-[11px] font-medium text-foreground">
                {t({ id: "ApiShareCacheTtl", message: "CDN cache TTL" })}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {CACHE_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDraftCacheMaxAge(preset.value)}
                    className={cn(
                      "px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-all cursor-pointer disabled:opacity-50",
                      draftCacheMaxAge === preset.value
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {t({ id: preset.labelId, message: preset.label })}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {shareLinkReady ? (
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              {t({
                id: "ApiShareConfirmHint",
                message:
                  "Toggle and TTL stay local until you confirm. Confirm applies API share and cache settings.",
              })}
            </p>
          ) : (
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              {t({
                id: "ApiShareApplyWithLinkHint",
                message:
                  "No separate confirm here — click Enable Sharing below to create the link and apply API share.",
              })}
            </p>
          )}
        </div>
      )}

      {shareLinkReady && dirty && (
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/50">
          <button
            type="button"
            disabled={isBusy || !dirty}
            onClick={handleReset}
            className="px-3 py-1.5 text-xs font-medium rounded-xl border border-border hover:bg-muted transition-colors disabled:opacity-40 cursor-pointer"
          >
            {t({ id: "ApiShareDiscard", message: "Reset" })}
          </button>
          <button
            type="button"
            disabled={isBusy || !dirty}
            onClick={handleConfirm}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5"
          >
            {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {t({ id: "ApiShareConfirm", message: "Confirm" })}
          </button>
        </div>
      )}

      {shareLinkReady && serverEnabled && (
        <div className="space-y-2 pt-1 border-t border-border/50">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={apiUrl}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-border bg-background text-[11px] font-mono select-all focus:outline-hidden"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied
                ? t({ id: "Copied", message: "Copied" })
                : t({ id: "Copy", message: "Copy" })}
            </button>
          </div>

          {!hasPassword && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] text-muted-foreground">
                {t({
                  id: "ApiShareCacheVersionLabel",
                  message: "Cache version",
                })}
                {": "}
                <span className="font-mono text-foreground">v{cacheVersion}</span>
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => run(() => onUpdate({ bumpCacheVersion: true }))}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
                title={t({
                  id: "ApiShareRefreshCacheHint",
                  message: "Bump cache version so clients fetch fresh JSON",
                })}
              >
                {isBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                {t({ id: "ApiShareRefreshCache", message: "Refresh cache" })}
              </button>
            </div>
          )}

          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {t({
              id: "ApiShareSchemaHint",
              message:
                "Response includes tags and schemaVersion wrapping. note/table/md/code return inline payload; other types return downloadUrl only. md/note/table also return cdn.css/scripts. Optional seo/geo appear only when enabled in Advanced metadata.",
            })}
          </p>

          {(doc.type === "md" ||
            doc.type === "note" ||
            doc.type === "table") && (
            <p className="text-[10px] text-sky-800 dark:text-sky-300 leading-relaxed bg-sky-500/10 rounded-lg px-2.5 py-2">
              {t({
                id: "ApiShareCdnPreviewHint",
                message:
                  "This file type includes an official cdn field (css/scripts + CizhenyuShareRender.mount). Load those assets for near–preview-share rendering, or render the payload yourself.",
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
