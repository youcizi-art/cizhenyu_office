"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  CLIENT_ASSET_EPOCH,
  CLIENT_ASSET_EPOCH_STORAGE_KEY,
} from "@/lib/client-asset-epoch";

/**
 * Service Worker / PWA registrar.
 *
 * Until document save (x2t) is stable across Cloudflare deploys, we never
 * register a fetch-intercepting SW. Stale HTML + chunk graphs after deploy
 * caused persistent ChunkLoadError / wasm magic mismatches for users.
 */
export function PwaRegistrar() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isPublicSharePage = pathname?.startsWith("/share");

    if (isPublicSharePage) {
      const suppressInstall = (e: Event) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      window.addEventListener("beforeinstallprompt", suppressInstall, true);
      const manifestLink = document.querySelector('link[rel="manifest"]');
      if (manifestLink) manifestLink.remove();
      return () => {
        window.removeEventListener("beforeinstallprompt", suppressInstall, true);
      };
    }

    const clearClientCaches = async () => {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    };

    let previousEpoch: string | null = null;
    try {
      previousEpoch = localStorage.getItem(CLIENT_ASSET_EPOCH_STORAGE_KEY);
    } catch {
      previousEpoch = null;
    }

    if (previousEpoch !== CLIENT_ASSET_EPOCH) {
      void clearClientCaches().finally(() => {
        try {
          localStorage.setItem(
            CLIENT_ASSET_EPOCH_STORAGE_KEY,
            CLIENT_ASSET_EPOCH,
          );
        } catch {
          /* ignore quota / private mode */
        }
        // Had an older epoch → hard reload to drop stale module graphs.
        if (previousEpoch != null) {
          window.location.reload();
        }
      });
      return;
    }

    void clearClientCaches();
  }, [pathname]);

  return null;
}
