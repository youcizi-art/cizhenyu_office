import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Catalogs in messages/*.json are maintained manually via use-i18n.
// Do NOT enable next-intl experimental extract — it overwrites en.json with {}
// because call sites no longer use next-intl's useExtracted extractor.
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  /* config options here */
  output: "export",
  images: {
    unoptimized: true,
  },
  async headers() {
    // output: "export" ignores this at runtime; public/_headers is the
    // Cloudflare Pages source of truth (Content-Encoding: br for x2t).
    return [];
  },
};

export default withNextIntl(nextConfig);
