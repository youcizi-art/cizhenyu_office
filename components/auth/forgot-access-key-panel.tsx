"use client";

import { useExtracted } from "next-intl";
import { ArrowLeft, CloudUpload } from "lucide-react";

interface ForgotAccessKeyPanelProps {
  onBack: () => void;
}

/**
 * Explains how to recover a forgotten site access key via R2 emergency reset
 * (takes effect immediately, no redeploy) or via Cloudflare env + redeploy.
 */
export function ForgotAccessKeyPanel({ onBack }: ForgotAccessKeyPanelProps) {
  const t = useExtracted();

  return (
    <div className="relative space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t({ id: "BackToLogin", message: "Back to login" })}
      </button>

      <div className="rounded-xl border border-border/70 bg-muted/40 p-4 text-left">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
          <CloudUpload className="h-4 w-4 text-primary" />
          {t({
            id: "ForgotAccessKeyTitle",
            message: "Recover access key",
          })}
        </div>
        <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
          {t({
            id: "ForgotAccessKeyIntro",
            message:
              "Cloudflare Pages env vars only apply after a new deploy. Prefer the R2 emergency reset below — it takes effect on the next login attempt.",
          })}
        </p>

        <ol className="list-decimal space-y-2 pl-4 text-xs leading-relaxed text-foreground/90">
          <li>
            {t({
              id: "ForgotAccessKeyStep1",
              message:
                "Open Cloudflare Dashboard → R2 → bucket bound to this site (e.g. office-ycz-me).",
            })}
          </li>
          <li>
            {t({
              id: "ForgotAccessKeyStep2",
              message:
                'Upload a file named exactly _app/auth-reset.json. JSON body example: "newPassword" set to YourNewKey.',
            })}
          </li>
          <li>
            {t({
              id: "ForgotAccessKeyStep3",
              message:
                "Return here and sign in with YourNewKey. The reset file is consumed automatically.",
            })}
          </li>
        </ol>

        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          {t({
            id: "ForgotAccessKeyEnvHint",
            message:
              "Alternative: update PASSWORD (or ACCESS_KEY) in Pages → Settings → Variables, then Redeploy. The new value syncs into R2 on the next request.",
          })}
        </p>
      </div>
    </div>
  );
}
