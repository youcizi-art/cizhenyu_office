"use client";

import React, { useState } from "react";
import { useExtracted } from "next-intl";
import { KeyRound, Loader2, ShieldCheck, X } from "lucide-react";
import { changeAccessKey } from "@/lib/api";

interface ChangeAccessKeyModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangeAccessKeyModal({ open, onClose }: ChangeAccessKeyModalProps) {
  const t = useExtracted();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const current = currentPassword.trim();
    const next = newPassword.trim();
    const confirm = confirmPassword.trim();

    if (!current || !next || !confirm) {
      setErrorMessage(
        t({ id: "ChangeAccessKeyRequired", message: "Please fill in all fields" })
      );
      return;
    }
    if (next !== confirm) {
      setErrorMessage(
        t({ id: "ChangeAccessKeyMismatch", message: "New access keys do not match" })
      );
      return;
    }
    if (next.length < 4) {
      setErrorMessage(
        t({
          id: "ChangeAccessKeyTooShort",
          message: "New access key must be at least 4 characters",
        })
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changeAccessKey(current, next);
      if (!res.success) {
        setErrorMessage(
          res.error ||
            t({ id: "ChangeAccessKeyFailed", message: "Failed to update access key" })
        );
        return;
      }
      setSuccessMessage(
        t({ id: "ChangeAccessKeySuccess", message: "Access key updated successfully" })
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => onClose(), 1200);
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
          aria-label={t({ id: "Close", message: "Close" })}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">
            {t({ id: "ChangeAccessKeyTitle", message: "Change Access Key" })}
          </h2>
        </div>
        <p className="mb-4 text-xs text-muted-foreground">
          {t({
            id: "ChangeAccessKeyDesc",
            message:
              "Updates take effect immediately via R2. No Cloudflare redeploy required.",
          })}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder={t({
              id: "CurrentAccessKeyPlaceholder",
              message: "Current access key",
            })}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
            autoFocus
            required
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={t({
              id: "NewAccessKeyPlaceholder",
              message: "New access key",
            })}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
            required
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t({
              id: "ConfirmAccessKeyPlaceholder",
              message: "Confirm new access key",
            })}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
            required
          />

          {errorMessage && (
            <div className="rounded-lg bg-destructive/10 p-2.5 text-xs font-medium text-destructive">
              {errorMessage}
            </div>
          )}
          {successMessage && (
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {successMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {t({ id: "SaveAccessKey", message: "Save Access Key" })}
          </button>
        </form>
      </div>
    </div>
  );
}
