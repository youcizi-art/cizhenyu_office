import { PagesContext } from "../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  getR2Bucket,
  generateId,
  getMimeType,
} from "../../utils";

const MAX_ASSET_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXT = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "svg",
  "bmp",
]);

/**
 * Upload a note/editor asset to R2 (POST multipart: file).
 * Returns a stable URL under /api/assets/:id for BlockNote image blocks.
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  if (env.DB) {
    const { getEnterpriseSession } = await import("../../lib/rbac");
    const session = await getEnterpriseSession(request, env);
    if (!session) {
      return errorResponse("Unauthorized, please sign in to your enterprise account", 401);
    }
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return errorResponse("Cloudflare R2 Bucket not bound (DOCUMENTS_BUCKET)", 500);
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | Blob | null;
    if (!file) {
      return errorResponse("No file uploaded", 400);
    }

    const originalName =
      (file as File).name ||
      ((formData.get("name") as string) || "").trim() ||
      "image.png";
    const ext = (originalName.split(".").pop() || "").toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return errorResponse(
        "Unsupported image type. Allowed: jpg, jpeg, png, gif, webp, avif, svg, bmp",
        400
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      return errorResponse("Empty file", 400);
    }
    if (arrayBuffer.byteLength > MAX_ASSET_BYTES) {
      return errorResponse("Image exceeds the 10 MB upload limit", 413);
    }

    const assetId = generateId().replace(/-/g, "");
    const r2Key = `assets/${assetId}.${ext}`;
    const contentType = (file as File).type || getMimeType(originalName);

    await bucket.put(r2Key, arrayBuffer, {
      httpMetadata: { contentType },
      customMetadata: {
        assetId,
        fileName: encodeURIComponent(originalName),
        uploadedAt: String(Date.now()),
      },
    });

    const url = `/api/assets/${assetId}`;
    return jsonResponse({
      success: true,
      id: assetId,
      url,
      name: originalName,
      size: arrayBuffer.byteLength,
      contentType,
    });
  } catch (err) {
    return errorResponse("Failed to upload asset: " + String(err), 500);
  }
}
