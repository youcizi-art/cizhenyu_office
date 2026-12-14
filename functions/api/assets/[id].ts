import { PagesContext } from "../../types";
import { errorResponse, getR2Bucket } from "../../utils";

/**
 * Serve a note asset by id (GET).
 * Public by unguessable id so shared .note previews can render images.
 */
export async function onRequestGet(context: PagesContext<"id">): Promise<Response> {
  const { env, params } = context;
  const assetId = (params.id as string || "").trim();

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

    return new Response(object.body, { status: 200, headers });
  } catch (err) {
    return errorResponse("Failed to load asset: " + String(err), 500);
  }
}
