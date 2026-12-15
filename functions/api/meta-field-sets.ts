import { PagesContext } from "../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  loadMetadata,
  saveMetadata,
} from "../utils";
import {
  loadUnifiedMetaFieldSets,
  sanitizeMetaFieldSetsDetailed,
  ensureDefaultMetaFieldSets,
} from "../lib/meta-field-sets";

/**
 * GET unified metadata field-set catalog.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  try {
    const metadata = await loadMetadata(env);
    const metaFieldSets = loadUnifiedMetaFieldSets(metadata);
    return jsonResponse({
      success: true,
      metaFieldSets,
      categories: metadata.categories || [],
    });
  } catch (err) {
    return errorResponse("Failed to load field sets: " + String(err), 500);
  }
}

/**
 * PUT replace unified field-set catalog.
 * Body: { metaFieldSets: [...] }
 */
export async function onRequestPut(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  try {
    const body = (await request.json()) as { metaFieldSets?: unknown };
    const { sets: cleaned, errors } = sanitizeMetaFieldSetsDetailed(
      body.metaFieldSets
    );
    if (!cleaned) {
      return errorResponse(
        errors.length > 0
          ? errors.join("; ")
          : "Invalid metaFieldSets: need a non-empty array of named sets with fields",
        400
      );
    }

    const metaFieldSets = ensureDefaultMetaFieldSets(cleaned);
    const metadata = await loadMetadata(env);
    metadata.metaFieldSets = metaFieldSets;
    delete metadata.metaFieldSetsByType;

    for (const doc of metadata.documents) {
      if (!doc.apiShareEnabled) continue;
      const enabled = doc.fieldSetEnabled || {};
      const legacyOn = Boolean(doc.seoEnabled || doc.geoEnabled);
      if (legacyOn || Object.values(enabled).some((v) => v !== false)) {
        doc.apiCacheVersion = (doc.apiCacheVersion || 1) + 1;
      }
    }

    await saveMetadata(env, metadata);
    return jsonResponse({
      success: true,
      metaFieldSets,
      warnings: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    return errorResponse("Failed to save field sets: " + String(err), 500);
  }
}
