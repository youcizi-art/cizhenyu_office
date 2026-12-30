import { Env } from "../types";
import {
  OFFICE_KERNEL,
  isOfficeKernelDir,
  officeFontUpstreamUrl,
} from "./office-kernel";

type FontContext = {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
};

function fontHeaders(): Headers {
  const headers = new Headers();
  headers.set("Content-Type", "application/octet-stream");
  headers.set("Cache-Control", "public, max-age=31556952, immutable");
  headers.set("Access-Control-Allow-Origin", "*");
  return headers;
}

/**
 * Serve OnlyOffice fonts from R2 with write-through upstream fallback.
 * `kernelDir` selects the upstream path; R2 keys stay `fonts/<id>` so the
 * existing production cache keeps working across pin changes.
 */
export async function serveOfficeFont(
  context: FontContext,
  fontId: string | undefined,
  kernelDir = OFFICE_KERNEL.dir,
): Promise<Response> {
  if (!fontId) {
    return new Response("Not found", { status: 404 });
  }

  const resolvedKernel = isOfficeKernelDir(kernelDir)
    ? kernelDir
    : OFFICE_KERNEL.dir;

  const bucket = context.env.DOCUMENTS_BUCKET || context.env.DOCUMENTS;
  const r2Key = `fonts/${fontId}`;

  if (bucket) {
    try {
      const obj = await bucket.get(r2Key);
      if (obj) {
        const headers = fontHeaders();
        obj.writeHttpMetadata(headers);
        headers.set("Content-Type", "application/octet-stream");
        headers.set("Cache-Control", "public, max-age=31556952, immutable");
        headers.set("Access-Control-Allow-Origin", "*");
        return new Response(obj.body, { headers });
      }
    } catch (err) {
      console.error("[Fonts R2 Get Error]", err);
    }
  }

  try {
    const upstreamUrl = officeFontUpstreamUrl(fontId, resolvedKernel);
    const res = await fetch(upstreamUrl);
    if (!res.ok) {
      return new Response("Font not found", { status: res.status });
    }

    const buf = await res.arrayBuffer();

    if (bucket) {
      context.waitUntil(
        bucket
          .put(r2Key, buf, {
            httpMetadata: { contentType: "application/octet-stream" },
          })
          .catch((e) => console.error("[Fonts R2 Put Error]", e)),
      );
    }

    return new Response(buf, { headers: fontHeaders() });
  } catch (err) {
    console.error("[Fonts Upstream Error]", err);
    return new Response("Failed to fetch font", { status: 502 });
  }
}
