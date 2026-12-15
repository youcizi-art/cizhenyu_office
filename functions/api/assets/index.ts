import { PagesContext } from "../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  getR2Bucket,
  generateId,
  getMimeType,
} from "../../utils";

const IMAGE_EXT = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "avif",
  "svg",
  "bmp",
]);
const VIDEO_EXT = new Set(["mp4", "webm", "ogg", "mov", "m4v"]);
const FILE_EXT = new Set(["pdf", "zip", "txt", "csv", "json"]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_FILE_BYTES = 50 * 1024 * 1024;

function classifyExt(ext: string): "image" | "video" | "file" | null {
  if (IMAGE_EXT.has(ext)) return "image";
  if (VIDEO_EXT.has(ext)) return "video";
  if (FILE_EXT.has(ext)) return "file";
  return null;
}

function maxBytesFor(kind: "image" | "video" | "file"): number {
  if (kind === "video") return MAX_VIDEO_BYTES;
  if (kind === "file") return MAX_FILE_BYTES;
  return MAX_IMAGE_BYTES;
}

/**
 * Upload an editor asset to R2 (POST multipart: file).
 * Supports images, videos, and common file attachments for Smart Notes / Markdown.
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
      return errorResponse(
        "Unauthorized, please sign in to your enterprise account",
        401
      );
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
      "upload.bin";
    const ext = (originalName.split(".").pop() || "").toLowerCase();
    const kind = classifyExt(ext);
    if (!kind) {
      return errorResponse(
        "Unsupported file type. Allowed: images, mp4/webm/ogg/mov, pdf/zip/txt/csv/json",
        400
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      return errorResponse("Empty file", 400);
    }
    const limit = maxBytesFor(kind);
    if (arrayBuffer.byteLength > limit) {
      const mb = Math.round(limit / (1024 * 1024));
      return errorResponse(`File exceeds the ${mb} MB upload limit`, 413);
    }

    const assetId = generateId().replace(/-/g, "");
    const r2Key = `assets/${assetId}.${ext}`;
    const contentType = (file as File).type || getMimeType(originalName);
    const origin = new URL(request.url).origin;

    await bucket.put(r2Key, arrayBuffer, {
      httpMetadata: { contentType },
      customMetadata: {
        assetId,
        fileName: encodeURIComponent(originalName),
        kind,
        uploadedAt: String(Date.now()),
      },
    });

    // Absolute URL so API-share / CDN consumers can load media cross-origin.
    const url = `${origin}/api/assets/${assetId}`;
    return jsonResponse({
      success: true,
      id: assetId,
      url,
      name: originalName,
      size: arrayBuffer.byteLength,
      contentType,
      kind,
    });
  } catch (err) {
    return errorResponse("Failed to upload asset: " + String(err), 500);
  }
}
