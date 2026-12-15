import { PagesContext } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  generateId,
  clearDocumentShareFields,
  mutateMetadata,
  loadMetadata,
} from "../../../utils";

const DEFAULT_API_CACHE_MAX_AGE = 3600;
const MIN_API_CACHE_MAX_AGE = 60;
const MAX_API_CACHE_MAX_AGE = 86400 * 7;

async function assertSharePermission(
  request: Request,
  env: PagesContext["env"],
  doc: { id: string; name: string; type: string; categoryId: string | null; tags?: string[] },
  options?: { auditAction?: string }
): Promise<Response | null> {
  const { getEnterpriseSession, recordAuditLog } = await import("../../../lib/rbac");
  const { resolveUserEffectivePermissions } = await import("../../../lib/permission-engine");
  const { getDb } = await import("../../../lib/db");

  const session = await getEnterpriseSession(request, env);
  if (session && env.DB) {
    const db = getDb(env);
    const resolved = await resolveUserEffectivePermissions(db, session.user, {
      id: doc.id,
      type: doc.type,
      categoryId: doc.categoryId,
      tags: doc.tags || [],
    });

    if (!resolved.actions.includes("view")) {
      return errorResponse("Document not found", 404);
    }
    if (!resolved.actions.includes("share")) {
      return errorResponse("Forbidden: You do not have 'share' permission for this document", 403);
    }

    if (options?.auditAction) {
      await recordAuditLog(db, {
        orgId: session.org.id,
        userId: session.user.id,
        userName: session.user.name,
        action: options.auditAction,
        targetId: doc.id,
        details: { docName: doc.name },
        ipAddress: request.headers.get("CF-Connecting-IP") || undefined,
      });
    }
  }
  return null;
}

function clampApiCacheMaxAge(value: unknown): number {
  const n = typeof value === "number" ? Math.round(value) : DEFAULT_API_CACHE_MAX_AGE;
  if (!Number.isFinite(n)) return DEFAULT_API_CACHE_MAX_AGE;
  return Math.min(MAX_API_CACHE_MAX_AGE, Math.max(MIN_API_CACHE_MAX_AGE, n));
}

function statusFromError(err: unknown): number | undefined {
  return (err as { status?: number })?.status;
}

/**
 * Enable or refresh the human share link.
 */
export async function onRequestPost(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  const docId = params.id as string;
  try {
    const preview = await loadMetadata(env);
    const existing = preview.documents.find((d) => d.id === docId);
    if (!existing) {
      return errorResponse("Document not found", 404);
    }
    const denied = await assertSharePermission(request, env, existing, {
      auditAction: "doc_share_created",
    });
    if (denied) return denied;

    const body = (await request.json().catch(() => ({}))) as {
      sharePassword?: string;
      shareMode?: "download" | "preview";
      expiresInHours?: number;
      /** Optional: enable API share in the same write as the share link */
      apiShareEnabled?: boolean;
      apiCacheMaxAge?: number;
    };

    const metadata = await mutateMetadata(env, (meta) => {
      const doc = meta.documents.find((d) => d.id === docId);
      if (!doc) {
        throw Object.assign(new Error("Document not found"), { status: 404 });
      }

      const sharePassword =
        typeof body.sharePassword === "string" ? body.sharePassword.trim() : undefined;
      const isPreviewable =
        doc.type === "md" ||
        doc.type === "note" ||
        doc.type === "table" ||
        doc.type === "code" ||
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

      // Atomic: link share + API share in one metadata write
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
    });

    const doc = metadata.documents.find((d) => d.id === docId)!;
    return jsonResponse({
      success: true,
      shareToken: doc.shareToken,
      document: doc,
    });
  } catch (err: unknown) {
    if (statusFromError(err) === 404) {
      return errorResponse("Document not found", 404);
    }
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
    const preview = await loadMetadata(env);
    const existing = preview.documents.find((d) => d.id === docId);
    if (!existing) {
      return errorResponse("Document not found", 404);
    }
    if (!existing.shareToken) {
      return errorResponse("Enable the share link before configuring API share", 400);
    }
    const denied = await assertSharePermission(request, env, existing);
    if (denied) return denied;

    const body = (await request.json().catch(() => ({}))) as {
      apiShareEnabled?: boolean;
      apiCacheMaxAge?: number;
      bumpCacheVersion?: boolean;
    };

    const metadata = await mutateMetadata(env, (meta) => {
      const doc = meta.documents.find((d) => d.id === docId);
      if (!doc) {
        throw Object.assign(new Error("Document not found"), { status: 404 });
      }
      if (!doc.shareToken) {
        throw Object.assign(new Error("Enable the share link before configuring API share"), {
          status: 400,
        });
      }

      if (typeof body.apiShareEnabled === "boolean") {
        if (body.apiShareEnabled) {
          doc.apiShareEnabled = true;
          if (doc.apiCacheVersion == null) {
            doc.apiCacheVersion = 1;
          }
          if (doc.apiCacheMaxAge == null) {
            doc.apiCacheMaxAge = DEFAULT_API_CACHE_MAX_AGE;
          }
        } else {
          delete doc.apiShareEnabled;
        }
      }

      if (body.apiCacheMaxAge !== undefined) {
        doc.apiCacheMaxAge = clampApiCacheMaxAge(body.apiCacheMaxAge);
      }

      if (body.bumpCacheVersion) {
        if (!doc.apiShareEnabled) {
          throw Object.assign(new Error("Enable API share before refreshing cache"), {
            status: 400,
          });
        }
        doc.apiCacheVersion = (doc.apiCacheVersion || 0) + 1;
      }

      doc.updatedAt = Date.now();
    });

    const doc = metadata.documents.find((d) => d.id === docId)!;
    return jsonResponse({
      success: true,
      document: doc,
    });
  } catch (err: unknown) {
    const status = statusFromError(err);
    const message = err instanceof Error ? err.message : String(err);
    if (status === 404) return errorResponse("Document not found", 404);
    if (status === 400) return errorResponse(message, 400);
    return errorResponse("Failed to configure API share: " + message, 500);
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
    const metadata = await mutateMetadata(env, (meta) => {
      const doc = meta.documents.find((d) => d.id === docId);
      if (!doc) {
        throw Object.assign(new Error("Document not found"), { status: 404 });
      }
      clearDocumentShareFields(doc);
      doc.updatedAt = Date.now();
    });

    const doc = metadata.documents.find((d) => d.id === docId)!;
    return jsonResponse({
      success: true,
      message: "Share link closed successfully",
      document: doc,
    });
  } catch (err: unknown) {
    if (statusFromError(err) === 404) {
      return errorResponse("Document not found", 404);
    }
    return errorResponse("Failed to close share link: " + String(err), 500);
  }
}
