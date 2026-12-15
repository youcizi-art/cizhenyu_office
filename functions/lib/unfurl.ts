import { assertSafePublicHttpUrl } from "./url-safety";

export interface UnfurlResult {
  url: string;
  title: string;
  description: string;
  image: string;
  favicon: string;
  siteName: string;
}

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function absUrl(base: string, maybeRelative: string): string {
  const value = maybeRelative.trim();
  if (!value) return "";
  try {
    return new URL(value, base).href;
  } catch {
    return "";
  }
}

function metaContent(html: string, key: string): string {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["'][^>]*>`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["'][^>]*>`,
      "i"
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtmlEntities(m[1].trim());
  }
  return "";
}

function parseHtmlMeta(html: string, finalUrl: string): UnfurlResult {
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title =
    metaContent(html, "og:title") ||
    metaContent(html, "twitter:title") ||
    (titleTag?.[1] ? decodeHtmlEntities(titleTag[1].replace(/\s+/g, " ").trim()) : "") ||
    new URL(finalUrl).hostname;

  const description =
    metaContent(html, "og:description") ||
    metaContent(html, "twitter:description") ||
    metaContent(html, "description");

  const image = absUrl(
    finalUrl,
    metaContent(html, "og:image") ||
      metaContent(html, "twitter:image") ||
      metaContent(html, "twitter:image:src")
  );

  const iconMatch =
    html.match(
      /<link[^>]+rel=["'](?:shortcut icon|icon|apple-touch-icon)["'][^>]+href=["']([^"']+)["'][^>]*>/i
    ) ||
    html.match(
      /<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:shortcut icon|icon|apple-touch-icon)["'][^>]*>/i
    );
  const favicon = absUrl(
    finalUrl,
    iconMatch?.[1] || "/favicon.ico"
  );

  const siteName =
    metaContent(html, "og:site_name") || new URL(finalUrl).hostname;

  return {
    url: finalUrl,
    title: title.slice(0, 300),
    description: description.slice(0, 800),
    image,
    favicon,
    siteName: siteName.slice(0, 120),
  };
}

async function readLimitedText(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      chunks.push(value.slice(0, Math.max(0, MAX_BYTES - (total - value.byteLength))));
      break;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

/**
 * Fetch a public URL and extract Open Graph / basic HTML metadata.
 */
export async function unfurlUrl(rawUrl: string): Promise<UnfurlResult> {
  let current = assertSafePublicHttpUrl(rawUrl);

  for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(current.href, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent":
            "CIZHENYUUnfurlBot/1.0 (+https://cizhenyu.com; link-preview)",
          Accept: "text/html,application/xhtml+xml",
        },
      });

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) throw new Error("Redirect without Location header");
        current = assertSafePublicHttpUrl(new URL(location, current).href);
        continue;
      }

      if (!res.ok) {
        throw new Error(`Upstream returned HTTP ${res.status}`);
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (
        contentType &&
        !contentType.includes("text/html") &&
        !contentType.includes("application/xhtml")
      ) {
        // Non-HTML: still return a usable card from the URL itself.
        return {
          url: current.href,
          title: current.hostname,
          description: "",
          image: "",
          favicon: absUrl(current.href, "/favicon.ico"),
          siteName: current.hostname,
        };
      }

      const html = await readLimitedText(res);
      return parseHtmlMeta(html, current.href);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("Too many redirects");
}
