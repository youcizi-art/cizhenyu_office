import { PagesContext } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  loadMetadata,
  saveMetadata,
} from "../../../utils";
import {
  filterApplicableFieldSets,
  loadUnifiedMetaFieldSets,
  resolveDocFieldSetState,
  sanitizeFieldSetValues,
  type MetaFieldSetDef,
} from "../../../lib/meta-field-sets";

/**
 * Update document metadata (rename, category, tags, field sets, pin, order).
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
      fieldSetEnabled?: Record<string, boolean>;
      fieldSetValues?: Record<string, Record<string, unknown>>;
      seoEnabled?: boolean;
      geoEnabled?: boolean;
      seo?: Record<string, unknown> | null;
      geo?: Record<string, unknown> | null;
    };

    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }

    const allSets = loadUnifiedMetaFieldSets(metadata);
    const categories = metadata.categories || [];
    const applicable = filterApplicableFieldSets(allSets, doc, categories);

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

    const { enabled: prevEnabled, values: prevValues } =
      resolveDocFieldSetState(doc);

    let nextEnabled = { ...prevEnabled };
    let nextValues: Record<string, Record<string, unknown>> = {
      ...prevValues,
    };

    if (body.fieldSetEnabled && typeof body.fieldSetEnabled === "object") {
      for (const [key, val] of Object.entries(body.fieldSetEnabled)) {
        nextEnabled[key] = Boolean(val);
      }
    }

    if (typeof body.seoEnabled === "boolean") {
      nextEnabled.seo = body.seoEnabled;
    }
    if (typeof body.geoEnabled === "boolean") {
      nextEnabled.geo = body.geoEnabled;
    }

    if (body.fieldSetValues && typeof body.fieldSetValues === "object") {
      for (const [key, raw] of Object.entries(body.fieldSetValues)) {
        const def = allSets.find((s) => s.key === key);
        if (!def) {
          if (raw && typeof raw === "object" && !Array.isArray(raw)) {
            nextValues[key] = raw as Record<string, unknown>;
          }
          continue;
        }
        const cleaned = sanitizeFieldSetValues(def, raw);
        if (cleaned) nextValues[key] = cleaned;
        else delete nextValues[key];
      }
    }

    if ("seo" in body) {
      const def = allSets.find((s) => s.key === "seo");
      if (def) {
        const cleaned = body.seo ? sanitizeFieldSetValues(def, body.seo) : null;
        if (cleaned) nextValues.seo = cleaned;
        else delete nextValues.seo;
      }
    }
    if ("geo" in body) {
      const def = allSets.find((s) => s.key === "geo");
      if (def) {
        const cleaned = body.geo ? sanitizeFieldSetValues(def, body.geo) : null;
        if (cleaned) nextValues.geo = cleaned;
        else delete nextValues.geo;
      }
    }

    // Persist explicit enable flags (including false) for known / applicable keys
    const applicableKeys = new Set(applicable.map((s) => s.key));
    const enabledOut: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(nextEnabled)) {
      if (applicableKeys.has(key) || key in nextValues) {
        enabledOut[key] = Boolean(val);
      }
    }

    const valuesOut: Record<string, Record<string, unknown>> = {};
    for (const [key, val] of Object.entries(nextValues)) {
      if (!val || typeof val !== "object") continue;
      const def = allSets.find((s) => s.key === key);
      if (def) {
        const cleaned = sanitizeFieldSetValues(def, val);
        if (cleaned) valuesOut[key] = cleaned;
      } else {
        valuesOut[key] = val as Record<string, unknown>;
      }
    }

    if (
      JSON.stringify(prevEnabled) !== JSON.stringify(enabledOut) ||
      JSON.stringify(prevValues) !== JSON.stringify(valuesOut)
    ) {
      publicMetaChanged = true;
    }

    doc.fieldSetEnabled =
      Object.keys(enabledOut).length > 0 ? enabledOut : undefined;
    doc.fieldSetValues =
      Object.keys(valuesOut).length > 0 ? valuesOut : undefined;

    syncLegacySeoGeo(doc, allSets, enabledOut, valuesOut);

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
      metaFieldSets: allSets,
    });
  } catch (err) {
    return errorResponse("Failed to update metadata: " + String(err), 500);
  }
}

function syncLegacySeoGeo(
  doc: {
    seoEnabled?: boolean;
    geoEnabled?: boolean;
    seo?: Record<string, unknown>;
    geo?: Record<string, unknown>;
  },
  fieldSets: MetaFieldSetDef[],
  enabled: Record<string, boolean>,
  values: Record<string, Record<string, unknown>>
) {
  const seoDef = fieldSets.find((s) => s.key === "seo");
  const geoDef = fieldSets.find((s) => s.key === "geo");

  if (enabled.seo !== false && values.seo && seoDef) {
    doc.seoEnabled = true;
    doc.seo = values.seo as typeof doc.seo;
  } else {
    delete doc.seoEnabled;
    delete doc.seo;
  }

  if (enabled.geo !== false && values.geo && geoDef) {
    doc.geoEnabled = true;
    doc.geo = values.geo as typeof doc.geo;
  } else {
    delete doc.geoEnabled;
    delete doc.geo;
  }
}
