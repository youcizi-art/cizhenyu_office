import { PagesContext } from "../../types";
import { errorResponse, getR2Bucket } from "../../utils";

const ASSET_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Expose-Headers": "ETag, Content-Type, Content-Length, Cache-Control",
  "Access-Control-Max-Age": "86400",
};

/**
 * Serve a note asset by id (GET).
 * Public by unguessable id so shared .note previews and cross-origin sites can render media.
 */
export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: ASSET_CORS_HEADERS });
}

export async function onRequestGet(context: PagesContext<"id">): Promise<Response> {
  const { env, params } = context;
  const assetId = ((params.id as string) || "").trim();

  if (!assetId || !/^[a-zA-Z0-9]+$/.test(assetId)) {
    return errorResponse("Invalid asset id", 400);
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return errorResponse("Cloudflare R2 Bucket not bound (DOCUMENTS_BUCKET)", 500);
  }

  try {
    const listed = await bucket.list({ prefix: `assets/${assetId}.`, limit: 5 });
    const match = listed.objects.find((obj) => {
      const base = obj.key.split("/").pop() || "";
      return base.startsWith(`${assetId}.`);
    });

    if (!match) {
      return errorResponse("Asset not found", 404);
    }

    const object = await bucket.get(match.key);
    if (!object) {
      return errorResponse("Asset not found", 404);
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("ETag", object.httpEtag);
    for (const [key, value] of Object.entries(ASSET_CORS_HEADERS)) {
      headers.set(key, value);
    }

    return new Response(object.body, { status: 200, headers });
  } catch (err) {
    return errorResponse("Failed to load asset: " + String(err), 500);
  }
}

export const onRequestHead = onRequestGet;
