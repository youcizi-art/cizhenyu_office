"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useExtracted } from "next-intl";
import { checkAuth, login, logout } from "@/lib/api";
import { Lock, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { ForgotAccessKeyPanel } from "@/components/auth/forgot-access-key-panel";

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  requiresPassword: boolean;
  handleLogout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  isLoading: true,
  requiresPassword: false,
  handleLogout: async () => {},
  refreshAuth: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [requiresPassword, setRequiresPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [password, setPassword] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [showForgot, setShowForgot] = useState(false);

  const refreshAuth = async () => {
    try {
      const res = await checkAuth();
      if (res.authenticated) {
        setIsAuthenticated(true);
        setRequiresPassword(res.requiresPassword);
        return;
      }

      if (res.requiresPassword) {
        setRequiresPassword(true);
        setIsAuthenticated(false);
        return;
      }

      setIsAuthenticated(true);
      setRequiresPassword(false);
    } catch {
      setIsAuthenticated(false);
      setRequiresPassword(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshAuth();

    const onUnauthorized = () => {
      setIsAuthenticated(false);
      setRequiresPassword(true);
      setShowForgot(false);
      setErrorMessage(
        t({
          id: "AuthSessionExpiredHint",
          message:
            "Login session expired or access key changed, please re-enter access key to continue",
        })
      );
    };

    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", onUnauthorized);
    };
  }, [t]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedInput = password.trim();
    if (!trimmedInput) return;

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const res = await login(trimmedInput);
      if (res.success) {
        setIsAuthenticated(true);
        setPassword("");
        setErrorMessage("");
        window.location.reload();
      } else {
        setErrorMessage(
          res.error ||
            t({ id: "InvalidAccessKey", message: "Invalid access key, please try again" })
        );
      }
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout().catch(() => {});
    setIsAuthenticated(false);
    setPassword("");
    setShowForgot(false);
  };

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            {t({ id: "Verifying", message: "Verifying..." })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        requiresPassword,
        handleLogout,
        refreshAuth,
      }}
    >
      {children}

      {requiresPassword && !isAuthenticated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-8 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#141416]/95 text-foreground">
            <div className="pointer-events-none absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl dark:bg-primary/10" />

            <div className="relative mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-8 ring-primary/5">
                <Lock className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">
                {t({ id: "PrivateWorkspace", message: "Private Workspace" })}
              </h2>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {t({
                  id: "EnterAccessKeyDesc",
                  message: "Please enter your access key to continue",
                })}
              </p>
            </div>

            {showForgot ? (
              <ForgotAccessKeyPanel onBack={() => setShowForgot(false)} />
            ) : (
              <form onSubmit={handleLoginSubmit} className="relative space-y-4">
                <div>
                  <label
                    htmlFor="access-key"
                    className="mb-1.5 block text-xs font-medium text-muted-foreground"
                  >
                    {t({ id: "AccessKey", message: "Access Key" })}
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      id="access-key"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t({
                        id: "EnterAccessKeyPlaceholder",
                        message: "Enter access key...",
                      })}
                      autoFocus
                      required
                      className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-4 text-sm text-foreground shadow-xs transition-colors placeholder:text-muted-foreground focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>

                {errorMessage && (
                  <div className="rounded-lg bg-destructive/10 p-2.5 text-xs font-medium text-destructive">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground shadow-md transition-all hover:bg-primary/90 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t({ id: "Verifying", message: "Verifying..." })}</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {t({ id: "UnlockSystem", message: "Unlock & Enter" })}
                      </span>
                    </>
                  )}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(true);
                      setErrorMessage("");
                    }}
                    className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline cursor-pointer"
                  >
                    {t({ id: "ForgotAccessKeyLink", message: "Forgot access key?" })}
                  </button>
                </div>
              </form>
            )}

            <div className="relative mt-6 border-t border-border/50 pt-4 text-center">
              <p className="text-[11px] text-muted-foreground">
                {t({ id: "AccessKeyProtected", message: "Protected by Access Key" })}
              </p>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
