import { PagesContext } from "../../../types";
import {
  errorResponse,
  jsonResponse,
  loadMetadata,
  getR2Bucket,
  getMimeType,
  checkAndCleanExpiredShare,
  SHARE_API_CORS_HEADERS,
} from "../../../utils";

function corsError(message: string, status: number): Response {
  return jsonResponse(
    { error: message, success: false },
    status,
    SHARE_API_CORS_HEADERS
  );
}

/**
 * Public binary download / inline display for a share token.
 * CORS enabled so API-share consumers can fetch downloadUrl cross-origin.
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

  // Lazy expiry: close share and persist when past shareExpiresAt
  const isExpired = await checkAndCleanExpiredShare(env, doc, metadata);
  if (isExpired) {
    return corsError("Share link has expired", 410);
  }

  if (doc.sharePassword) {
    const url = new URL(request.url);
    const providedKey = (
      url.searchParams.get("key") ||
      url.searchParams.get("pwd") ||
      request.headers.get("X-Share-Key") ||
      ""
    ).trim();
    if (!providedKey || providedKey !== doc.sharePassword) {
      return corsError("Access passcode is incorrect or missing", 403);
    }
  }

  const object = await bucket.get(doc.r2Key);
  if (!object) {
    return corsError("Document entity not found in storage bucket", 404);
  }

  const url = new URL(request.url);
  const isInline = url.searchParams.get("inline") === "true";
  const contentType = getMimeType(doc.name);
  const encodedFileName = encodeURIComponent(doc.name);
  const dispositionType = isInline ? "inline" : "attachment";
  const isHead = request.method === "HEAD";

  return new Response(isHead ? null : object.body, {
    status: 200,
    headers: {
      ...SHARE_API_CORS_HEADERS,
      "Content-Type": contentType,
      "Content-Disposition": `${dispositionType}; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`,
      "Content-Length": String(object.size),
      "Accept-Ranges": "bytes",
    },
  });
}

export const onRequestHead = onRequestGet;

