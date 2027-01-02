import type { PagesContext } from "./types";

/**
 * Force HTML shells through the Worker so we can 302 /editor → /edit and
 * attach CDN no-store headers. Static-asset cache on /editor has been
 * ignoring Pages `_headers` no-store for hours.
 */
const NO_STORE = "no-store, no-cache, must-revalidate";

function withNoStore(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", NO_STORE);
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export const onRequest = async (context: PagesContext) => {
  const url = new URL(context.request.url);
  const { pathname } = url;

  if (pathname === "/editor" || pathname === "/editor/") {
    url.pathname = "/edit";
    if (!url.searchParams.get("_e")) {
      url.searchParams.set("_e", "x2t5-20270102e");
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${url.pathname}${url.search}`,
        "Cache-Control": NO_STORE,
        "CDN-Cache-Control": "no-store",
        "Cloudflare-CDN-Cache-Control": "no-store",
      },
    });
  }

  const res = await context.next();

  const isHtmlShell =
    pathname === "/" ||
    pathname === "/edit" ||
    pathname === "/edit/" ||
    pathname === "/documents" ||
    pathname === "/documents/" ||
    pathname.endsWith(".html");

  if (isHtmlShell) {
    return withNoStore(res);
  }

  return res;
};
