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
    return [
      {
        source: "/x2t-3/x2t.wasm",
        headers: [
          {
            key: "Content-Encoding",
            value: "br",
          },
        ],
      },
      {
        source: "/x2t-:suffix/:path*",
        headers: [
          {
            key: "Content-Encoding",
            value: "br",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=31556952, immutable",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
