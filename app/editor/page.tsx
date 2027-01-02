"use client";

import { useEffect } from "react";

/**
 * Legacy /editor path — permanently redirect to /edit so clients escape
 * Cloudflare edge HTML HITs that still serve pre-x2t-5 shells.
 */
export default function EditorLegacyRedirectPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("_e", "x2t5-only-20270102a");
    window.location.replace(`/edit?${params.toString()}`);
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        fontFamily: "system-ui, sans-serif",
        color: "#334155",
      }}
    >
      <p>Opening editor…</p>
    </main>
  );
}
