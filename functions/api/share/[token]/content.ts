import { PagesContext } from "../../../types";
import {
  errorResponse,
  loadMetadata,
  getR2Bucket,
  checkAndCleanExpiredShare,
  getMimeType,
} from "../../../utils";

/**
 * Public API: plain-text / JSON preview content for shareable document types
 * (md / note / table). Supports passcode and expiry checks.
 */
export async function onRequestGet(context: PagesContext<"token">): Promise<Response> {
  const { env, params, request } = context;
  const token = params.token as string;

  if (!token) {
    return errorResponse("Missing share token", 400);
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return errorResponse("Storage service not ready", 500);
  }

  const metadata = await loadMetadata(env);
  const doc = metadata.documents.find((d) => d.shareToken === token);

  if (!doc) {
    return errorResponse("Share link does not exist or has expired", 404);
  }

  // Lazy expiry: clear share metadata when past shareExpiresAt
  const isExpired = await checkAndCleanExpiredShare(env, doc, metadata);
  if (isExpired) {
    return errorResponse("Share link has expired", 410);
  }

  if (doc.type !== "md" && doc.type !== "note" && doc.type !== "table") {
    return errorResponse("This document type does not support plain text preview", 400);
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
      return errorResponse("Access passcode is incorrect or missing", 403);
    }
  }

  const object = await bucket.get(doc.r2Key);
  if (!object) {
    return errorResponse("Document entity not found in storage bucket", 404);
  }

  const textContent = await object.text();
  const contentType = getMimeType(
    doc.name || `file.${doc.type}`,
    doc.type === "md"
      ? "text/markdown; charset=utf-8"
      : doc.type === "note"
        ? "application/vnd.cizhenyu.note+json; charset=utf-8"
        : "application/vnd.cizhenyu.table+json; charset=utf-8",
  );

  return new Response(textContent, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=60",
    },
  });
}
