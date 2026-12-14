import { PagesContext } from "../../../types";
import {
  jsonResponse,
  errorResponse,
  verifyAuth,
  loadMetadata,
  saveMetadata,
} from "../../../utils";

/**
 * 更新文档元数据（重命名、移动分类）
 */
export async function onRequestPatch(context: PagesContext<"id">): Promise<Response> {
  const { request, env, params } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("未授权访问，请先登录", 401);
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
    };

    const metadata = await loadMetadata(env);
    const doc = metadata.documents.find((d) => d.id === docId);
    if (!doc) {
      return errorResponse("Document not found", 404);
    }

    // Enterprise RBAC: no view ⇒ hide existence; meta changes require edit
    if (env.DB) {
      const { getEnterpriseSession } = await import("../../../lib/rbac");
      const { resolveUserEffectivePermissions } = await import("../../../lib/permission-engine");
      const { getDb } = await import("../../../lib/db");
      const session = await getEnterpriseSession(request, env);
      if (session) {
        const resolved = await resolveUserEffectivePermissions(getDb(env), session.user, {
          id: doc.id,
          type: doc.type,
          categoryId: doc.categoryId,
          tags: doc.tags || [],
        });
        if (!resolved.actions.includes("view")) {
          return errorResponse("Document not found", 404);
        }
        if (!resolved.actions.includes("edit")) {
          return errorResponse("Forbidden: You do not have 'edit' permission for this document", 403);
        }
      }
    }

    if (typeof body.name === "string" && body.name.trim()) {
      doc.name = body.name.trim();
    }

    if ("categoryId" in body) {
      doc.categoryId = body.categoryId || null;
    }

    if ("tags" in body && Array.isArray(body.tags)) {
      doc.tags = body.tags
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean);
    }

    if ("pinned" in body) {
      doc.pinned = Boolean(body.pinned);
      doc.pinnedAt = doc.pinned ? (body.pinnedAt || Date.now()) : undefined;
    }

    if ("order" in body && typeof body.order === "number") {
      doc.order = body.order;
    }

    doc.updatedAt = Date.now();
    await saveMetadata(env, metadata);

    return jsonResponse({
      success: true,
      document: doc,
    });
  } catch (err) {
    return errorResponse("修改元数据失败: " + String(err), 500);
  }
}
