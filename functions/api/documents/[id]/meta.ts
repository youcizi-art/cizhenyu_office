import { PagesContext } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  loadMetadata,
  saveMetadata,
} from "../../../utils";
import {
  sanitizeGeoMeta,
  sanitizeSeoMeta,
  type DocumentGeoMeta,
  type DocumentSeoMeta,
} from "../../../lib/document-seo-geo";

/**
 * Update document metadata (rename, category, tags, SEO/GEO, pin, order).
 */
export async function onRequestPatch(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  const docId = params.id as string;
  try {
    const body = (await request.json()) as {
      name?: string;
      categoryId?: string | null;
      tags?: string[];
      pinned?: boolean;
      pinnedAt?: number;
      order?: number;
      seoEnabled?: boolean;
      geoEnabled?: boolean;
      seo?: DocumentSeoMeta | null;
      geo?: DocumentGeoMeta | null;
    };

    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }

    if (env.DB) {
      const { getEnterpriseSession } = await import("../../../lib/rbac");
      const { resolveUserEffectivePermissions } = await import(
        "../../../lib/permission-engine"
      );
      const { getDb } = await import("../../../lib/db");
      const session = await getEnterpriseSession(request, env);
      if (session) {
        const resolved = await resolveUserEffectivePermissions(
          getDb(env),
          session.user,
          {
            id: doc.id,
            type: doc.type,
            categoryId: doc.categoryId,
            tags: doc.tags || [],
          }
        );
        if (!resolved.actions.includes("view")) {
          return errorResponse("Document not found", 404);
        }
        if (!resolved.actions.includes("edit")) {
          return errorResponse(
            "Forbidden: You do not have 'edit' permission for this document",
            403
          );
        }
      }
    }

    let publicMetaChanged = false;

    if (typeof body.name === "string" && body.name.trim()) {
      doc.name = body.name.trim();
    }

    if ("categoryId" in body) {
      doc.categoryId = body.categoryId || null;
    }

    if ("tags" in body && Array.isArray(body.tags)) {
      const nextTags = body.tags
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean);
      const prev = JSON.stringify(doc.tags || []);
      const next = JSON.stringify(nextTags);
      if (prev !== next) publicMetaChanged = true;
      doc.tags = nextTags;
    }

    if (typeof body.seoEnabled === "boolean") {
      if (Boolean(doc.seoEnabled) !== body.seoEnabled) publicMetaChanged = true;
      if (body.seoEnabled) {
        doc.seoEnabled = true;
      } else {
        delete doc.seoEnabled;
      }
    }

    if (typeof body.geoEnabled === "boolean") {
      if (Boolean(doc.geoEnabled) !== body.geoEnabled) publicMetaChanged = true;
      if (body.geoEnabled) {
        doc.geoEnabled = true;
      } else {
        delete doc.geoEnabled;
      }
    }

    if ("seo" in body) {
      const cleaned = body.seo ? sanitizeSeoMeta(body.seo) : null;
      const prev = JSON.stringify(doc.seo || null);
      const next = JSON.stringify(cleaned);
      if (prev !== next) publicMetaChanged = true;
      if (cleaned) doc.seo = cleaned;
      else delete doc.seo;
    }

    if ("geo" in body) {
      const cleaned = body.geo ? sanitizeGeoMeta(body.geo) : null;
      const prev = JSON.stringify(doc.geo || null);
      const next = JSON.stringify(cleaned);
      if (prev !== next) publicMetaChanged = true;
      if (cleaned) doc.geo = cleaned;
      else delete doc.geo;
    }

    if ("pinned" in body) {
      doc.pinned = Boolean(body.pinned);
      doc.pinnedAt = doc.pinned ? body.pinnedAt || Date.now() : undefined;
    }

    if ("order" in body && typeof body.order === "number") {
      doc.order = body.order;
    }

    if (publicMetaChanged && doc.apiShareEnabled) {
      doc.apiCacheVersion = (doc.apiCacheVersion || 1) + 1;
    }

    doc.updatedAt = Date.now();
    await saveMetadata(env, metadata);

    return jsonResponse({
      success: true,
      document: doc,
    });
  } catch (err) {
    return errorResponse("Failed to update metadata: " + String(err), 500);
  }
}
