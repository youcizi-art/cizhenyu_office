import { PagesContext, DocumentType } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  loadMetadata,
  getR2Bucket,
  checkAndCleanExpiredShare,
  SHARE_API_CORS_HEADERS,
} from "../../../utils";
import { resolveShareCdn } from "../../../lib/share-cdn";
import {
  buildShareFieldSetFields,
  loadUnifiedMetaFieldSets,
} from "../../../lib/meta-field-sets";

const INLINE_TYPES = new Set<DocumentType>(["note", "table", "md", "code"]);

function corsJson(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return jsonResponse(data, status, {
    ...SHARE_API_CORS_HEADERS,
    ...extraHeaders,
  });
}

function corsError(message: string, status: number): Response {
  return corsJson({ error: message, success: false }, status);
}

function extractShareKey(request: Request): string {
  const url = new URL(request.url);
  return (
    url.searchParams.get("key") ||
    url.searchParams.get("pwd") ||
    request.headers.get("X-Share-Key") ||
    ""
  ).trim();
}

/**
 * Public machine-readable share API (schemaVersion wrapper).
 * Caching only when the share has no password.
 */
export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: SHARE_API_CORS_HEADERS,
  });
}

export async function onRequestGet(context: PagesContext<"token">): Promise<Response> {
  const { env, params, request } = context;
  const token = params.token as string;

  if (!token) {
    return corsError("Missing share token", 400);
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return corsError("Storage service not ready", 500);
  }

  const metadata = await loadMetadata(env);
  const doc = metadata.documents.find((d) => d.shareToken === token);

  if (!doc) {
    return corsError("Share link does not exist or has expired", 404);
  }

  const isExpired = await checkAndCleanExpiredShare(env, doc, metadata);
  if (isExpired) {
    return corsError("Share link has expired", 410);
  }

  if (!doc.apiShareEnabled) {
    return corsError("API share is not enabled for this document", 403);
  }

  const hasPassword = Boolean(doc.sharePassword);
  if (hasPassword) {
    const providedKey = extractShareKey(request);
    if (!providedKey || providedKey !== doc.sharePassword) {
      return corsError("Access passcode is incorrect or missing", 403);
    }
  }

  const origin = new URL(request.url).origin;
  const downloadUrl = `${origin}/api/share/${encodeURIComponent(token)}/download`;
  const cacheVersion = doc.apiCacheVersion || 1;
  const etag = `"${doc.updatedAt}-${cacheVersion}"`;

  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch && ifNoneMatch === etag && !hasPassword) {
    return new Response(null, {
      status: 304,
      headers: {
        ...SHARE_API_CORS_HEADERS,
        ETag: etag,
        "Cache-Control": buildCacheControl(doc.apiCacheMaxAge, false),
      },
    });
  }

  const fieldSets = loadUnifiedMetaFieldSets(metadata);
  const categories = metadata.categories || [];
  const base = {
    schemaVersion: 1 as const,
    type: doc.type,
    name: doc.name,
    size: doc.size,
    updatedAt: doc.updatedAt,
    shareExpiresAt: doc.shareExpiresAt ?? null,
    apiCacheVersion: cacheVersion,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    ...buildShareFieldSetFields(doc, fieldSets, categories),
  };

  let body: Record<string, unknown>;

  if (INLINE_TYPES.has(doc.type)) {
    const object = await bucket.get(doc.r2Key);
    if (!object) {
      return corsError("Document entity not found in storage bucket", 404);
    }
    const textContent = await object.text();

    let payload: unknown = textContent;
    if (doc.type === "note" || doc.type === "table") {
      try {
        payload = JSON.parse(textContent);
      } catch {
        payload = textContent;
      }
    } else {
      // md / code — wrap plain text for a stable object shape
      payload = { text: textContent };
    }

    body = {
      ...base,
      delivery: "inline",
      payload,
      downloadUrl: null,
      cdn: resolveShareCdn(origin, doc.type),
    };
  } else {
    body = {
      ...base,
      delivery: "download",
      payload: null,
      downloadUrl,
      cdn: null,
    };
  }

  const cacheControl = buildCacheControl(doc.apiCacheMaxAge, hasPassword);

  return corsJson(body, 200, {
    ETag: etag,
    "Cache-Control": cacheControl,
  });
}

function buildCacheControl(apiCacheMaxAge: number | undefined, hasPassword: boolean): string {
  if (hasPassword) {
    return "private, no-store";
  }
  const sMaxAge =
    typeof apiCacheMaxAge === "number" && apiCacheMaxAge > 0 ? apiCacheMaxAge : 3600;
  return `public, max-age=60, s-maxage=${sMaxAge}, stale-while-revalidate=86400`;
}
