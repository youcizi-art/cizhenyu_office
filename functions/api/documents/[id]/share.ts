import { PagesContext } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  loadMetadata,
  saveMetadata,
  generateId,
  clearDocumentShareFields,
} from "../../../utils";

const DEFAULT_API_CACHE_MAX_AGE = 3600;
const MIN_API_CACHE_MAX_AGE = 60;
const MAX_API_CACHE_MAX_AGE = 86400 * 7;

function clampApiCacheMaxAge(value: unknown): number {
  const n = typeof value === "number" ? Math.round(value) : DEFAULT_API_CACHE_MAX_AGE;
  if (!Number.isFinite(n)) return DEFAULT_API_CACHE_MAX_AGE;
  return Math.min(MAX_API_CACHE_MAX_AGE, Math.max(MIN_API_CACHE_MAX_AGE, n));
}

/**
 * Enable or refresh share link (POST). Optional apiShareEnabled in the same write.
 */
export async function onRequestPost(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  const docId = params.id as string;
  try {
    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }

    const body = (await request.json().catch(() => ({}))) as {
      sharePassword?: string;
      shareMode?: "download" | "preview";
      expiresInHours?: number;
      apiShareEnabled?: boolean;
      apiCacheMaxAge?: number;
    };
    const sharePassword =
      typeof body.sharePassword === "string" ? body.sharePassword.trim() : undefined;
    const isPreviewable =
      doc.type === "md" ||
      doc.type === "note" ||
      doc.type === "table" ||
      doc.type === "image" ||
      doc.type === "video" ||
      doc.type === "audio";
    const shareMode = body.shareMode === "preview" && isPreviewable ? "preview" : "download";

    const shareToken = generateId().replace(/-/g, "").substring(0, 16);
    const now = Date.now();
    doc.shareToken = shareToken;
    doc.shareMode = shareMode;
    doc.shareCreatedAt = now;

    const hours = typeof body.expiresInHours === "number" ? Math.round(body.expiresInHours) : 0;
    if (hours > 0 && hours < 168) {
      doc.shareExpiresAt = now + hours * 3600 * 1000;
    } else {
      delete doc.shareExpiresAt;
    }

    if (sharePassword) {
      doc.sharePassword = sharePassword;
    } else {
      delete doc.sharePassword;
    }

    if (body.apiShareEnabled === true) {
      doc.apiShareEnabled = true;
      doc.apiCacheVersion = 1;
      doc.apiCacheMaxAge = clampApiCacheMaxAge(body.apiCacheMaxAge);
    } else {
      delete doc.apiShareEnabled;
      delete doc.apiCacheMaxAge;
      delete doc.apiCacheVersion;
    }

    doc.updatedAt = now;
    await saveMetadata(env, metadata);

    return jsonResponse({
      success: true,
      shareToken,
      document: doc,
    });
  } catch (err) {
    return errorResponse("Failed to configure share link: " + String(err), 500);
  }
}

/**
 * Configure API share on an existing share link.
 * Body: { apiShareEnabled?, apiCacheMaxAge?, bumpCacheVersion? }
 */
export async function onRequestPatch(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  const docId = params.id as string;
  try {
    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }
    if (!doc.shareToken) {
      return errorResponse("Enable the share link before configuring API share", 400);
    }

    const body = (await request.json().catch(() => ({}))) as {
      apiShareEnabled?: boolean;
      apiCacheMaxAge?: number;
      bumpCacheVersion?: boolean;
    };

    if (typeof body.apiShareEnabled === "boolean") {
      if (body.apiShareEnabled) {
        doc.apiShareEnabled = true;
        if (doc.apiCacheVersion == null) doc.apiCacheVersion = 1;
        if (doc.apiCacheMaxAge == null) doc.apiCacheMaxAge = DEFAULT_API_CACHE_MAX_AGE;
      } else {
        delete doc.apiShareEnabled;
      }
    }

    if (body.apiCacheMaxAge !== undefined) {
      doc.apiCacheMaxAge = clampApiCacheMaxAge(body.apiCacheMaxAge);
    }

    if (body.bumpCacheVersion) {
      if (!doc.apiShareEnabled) {
        return errorResponse("Enable API share before refreshing cache", 400);
      }
      doc.apiCacheVersion = (doc.apiCacheVersion || 0) + 1;
    }

    doc.updatedAt = Date.now();
    await saveMetadata(env, metadata);

    return jsonResponse({
      success: true,
      document: doc,
    });
  } catch (err) {
    return errorResponse("Failed to configure API share: " + String(err), 500);
  }
}

export async function onRequestDelete(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  const docId = params.id as string;
  try {
    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }

    clearDocumentShareFields(doc);
    doc.updatedAt = Date.now();
    await saveMetadata(env, metadata);

    return jsonResponse({
      success: true,
      message: "Share link closed successfully",
      document: doc,
    });
  } catch (err) {
    return errorResponse("Failed to close share link: " + String(err), 500);
  }
}
