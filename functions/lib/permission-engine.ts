import { DatabaseClient } from "./db";
import { EnterpriseUser } from "../types";
import {
  DocumentAction,
  PermissionScopeType,
  EffectivePermissionsResult,
  ResolvedPermissionDetail,
  getResourceType,
  RESOURCE_TYPE_CAPABILITIES,
  SCOPE_WILDCARD,
  UNCLASSIFIED_SCOPE_ID,
} from "./permission-types";

interface RuleRow {
  id: string;
  role_group_id: string;
  scope_type: PermissionScopeType;
  scope_id: string;
  allow_actions: string;
  deny_actions: string;
}

interface TargetDocInfo {
  id: string;
  type: string;
  categoryId: string | null;
  tags: string[];
}

const ALL_ACTIONS: DocumentAction[] = ["view", "edit", "upload", "download", "share"];

/**
 * 核心四维权限判定引擎
 * 维度优先级 (高 -> 低):
 * 1. document (具体文档级别，单用户单文档最高优先级覆盖)
 * 2. category (分类级别，新创建文档自动继承该分类规则)
 * 3. tag (标签级别，新创建文档自动继承该标签规则)
 * 4. file_type (文件类型级别，如 docx/xlsx/md/pdf/image)
 * 
 * 冲突策略：
 * 1. 同一维度内，多角色组冲突策略：Deny 优先 (任意角色组 Deny 则拒绝)
 * 2. 同维内精确 scope_id 优先于通配符 SCOPE_WILDCARD ("*")；无精确命中时回退通配基线
 * 3. 高优先级维度的决策完全遮蔽低优先级维度（如 document 明确配置了，则不再受 category 限制）
 * 4. 角色判定：Owner / Admin 拥有所有客观支持的操作
 * 5. 客观文件类型能力硬约束（例如压缩包或图片不能 edit）
 * 6. view 是硬门槛：无 view 时文档对用户完全不可见，且其余动作一律失效
 *
 * 通配说明：category/tag/file_type 的 "*" 覆盖当前及后续目标；
 * 未分类文档视为 UNCLASSIFIED_SCOPE_ID，并可命中 category "*"；
 * 无标签文档可命中 tag "*"。
 */

/** Without view, strip every other grant — file is fully hidden from the user. */
function enforceViewPrerequisite(
  result: EffectivePermissionsResult,
): EffectivePermissionsResult {
  if (result.isOwnerOrAdmin) return result;
  if (result.actions.includes("view")) return result;

  const details = { ...result.details } as Record<
    DocumentAction,
    ResolvedPermissionDetail
  >;
  for (const act of ALL_ACTIONS) {
    if (act === "view") continue;
    if (!details[act]?.granted) continue;
    details[act] = {
      ...details[act],
      granted: false,
      reason: "denied",
    };
  }
  return {
    ...result,
    actions: [],
    details,
  };
}
/**
 * Probe whether a user may upload/create a document into a category
 * (null categoryId = Unclassified). Uses the same four-dimension resolver.
 */
export async function canUserUploadToCategory(
  db: DatabaseClient,
  user: EnterpriseUser,
  categoryId: string | null,
  fileType: string = "docx",
): Promise<boolean> {
  // Super-admin / admin: no category upload restrictions
  if (user.role === "owner" || user.role === "admin") {
    return true;
  }

  const resolved = await resolveUserEffectivePermissions(db, user, {
    id: "__upload_probe__",
    type: fileType,
    categoryId,
    tags: [],
  });
  return resolved.actions.includes("upload");
}

export async function resolveUserEffectivePermissions(
  db: DatabaseClient,
  user: EnterpriseUser,
  doc: TargetDocInfo
): Promise<EffectivePermissionsResult> {
  const resourceType = getResourceType(doc.type);
  const supportedCaps = new Set<DocumentAction>(RESOURCE_TYPE_CAPABILITIES[resourceType]);

  // 1. Owner & Admin 直接放行所有客观支持的操作
  // upload 是分类容器动作，不受单文件类型能力矩阵约束
  if (user.role === "owner" || user.role === "admin") {
    const actions = ALL_ACTIONS.filter(
      (act) => act === "upload" || supportedCaps.has(act),
    );
    const details = {} as Record<DocumentAction, ResolvedPermissionDetail>;
    for (const act of ALL_ACTIONS) {
      if (act !== "upload" && !supportedCaps.has(act)) {
        details[act] = {
          action: act,
          granted: false,
          sourceScope: "unsupported",
          reason: "unsupported_by_type",
        };
      } else {
        details[act] = {
          action: act,
          granted: true,
          sourceScope: "system_default",
          reason: "allowed",
        };
      }
    }
    return enforceViewPrerequisite({ actions, details, isOwnerOrAdmin: true });
  }

  // 1.5 核心最高优先级：单一用户对单一文档的专属权限覆盖 (User-Specific Document Override)
  // 这是最高层级的子类继承重写，覆盖所有角色组、分类与标签设置
  const directDocPerm = await db.queryOne<{ permission: string }>(
    "SELECT permission FROM document_permissions WHERE document_id = ? AND user_id = ? LIMIT 1",
    doc.id,
    user.id
  );

  if (directDocPerm) {
    const permLevel = directDocPerm.permission;
    let allowedByDirect: DocumentAction[] = [];
    if (permLevel === "owner" || permLevel === "editor") {
      allowedByDirect = ALL_ACTIONS;
    } else if (permLevel === "viewer" || permLevel === "commenter") {
      allowedByDirect = ["view"];
    }

    const actions = allowedByDirect.filter(
      (act) => act === "upload" || supportedCaps.has(act),
    );
    const details = {} as Record<DocumentAction, ResolvedPermissionDetail>;
    for (const act of ALL_ACTIONS) {
      if (act !== "upload" && !supportedCaps.has(act)) {
        details[act] = {
          action: act,
          granted: false,
          sourceScope: "unsupported",
          reason: "unsupported_by_type",
        };
      } else if (allowedByDirect.includes(act)) {
        details[act] = {
          action: act,
          granted: true,
          sourceScope: "document",
          sourceScopeId: doc.id,
          reason: "allowed",
        };
      } else {
        details[act] = {
          action: act,
          granted: false,
          sourceScope: "document",
          sourceScopeId: doc.id,
          reason: "denied",
        };
      }
    }
    return enforceViewPrerequisite({ actions, details, isOwnerOrAdmin: false });
  }

  // 2. 查询该用户所属的所有角色组 ID
  const userGroups = await db.query<{ role_group_id: string }>(
    "SELECT role_group_id FROM user_role_groups WHERE user_id = ?",
    user.id
  );
  const groupIds = userGroups.map((g) => g.role_group_id);

  // 如果没有加入任何自定义角色组，系统角色默认基线：
  // member: view, edit, upload, download, share
  // viewer: view (只读查看)
  if (groupIds.length === 0) {
    const isViewer = user.role === "viewer";
    const baseAllowed: DocumentAction[] = isViewer ? ["view"] : ALL_ACTIONS;
    const actions = baseAllowed.filter(
      (act) => act === "upload" || supportedCaps.has(act),
    );

    const details = {} as Record<DocumentAction, ResolvedPermissionDetail>;
    for (const act of ALL_ACTIONS) {
      if (act !== "upload" && !supportedCaps.has(act)) {
        details[act] = {
          action: act,
          granted: false,
          sourceScope: "unsupported",
          reason: "unsupported_by_type",
        };
      } else if (baseAllowed.includes(act)) {
        details[act] = {
          action: act,
          granted: true,
          sourceScope: "system_default",
          reason: "allowed",
        };
      } else {
        details[act] = {
          action: act,
          granted: false,
          sourceScope: "system_default",
          reason: "default_deny",
        };
      }
    }
    return enforceViewPrerequisite({ actions, details, isOwnerOrAdmin: false });
  }

  // 3. 批量查询用户所有关联角色组的所有权限规则
  const placeholders = groupIds.map(() => "?").join(",");
  const rules = await db.query<RuleRow>(
    `SELECT * FROM permission_rules WHERE role_group_id IN (${placeholders})`,
    ...groupIds
  );

  // 4. 按优先级逐步判定每个 Action
  const details = {} as Record<DocumentAction, ResolvedPermissionDetail>;
  const finalActions: DocumentAction[] = [];

  for (const act of ALL_ACTIONS) {
    // upload 属于分类容器能力，不按单文件类型能力矩阵拦截
    if (act !== "upload" && !supportedCaps.has(act)) {
      details[act] = {
        action: act,
        granted: false,
        sourceScope: "unsupported",
        reason: "unsupported_by_type",
      };
      continue;
    }

    // 按四维优先级逐步寻找匹配规则
    const resolved = resolveActionAcrossScopes(act, rules, doc);
    details[act] = resolved;
    if (resolved.granted) {
      finalActions.push(act);
    }
  }

  return enforceViewPrerequisite({
    actions: finalActions,
    details,
    isOwnerOrAdmin: false,
  });
}

/**
 * Filter documents the user is allowed to know about (requires view).
 * Owner/Admin see all. Used by document list APIs to hide denied files.
 */
export async function filterDocumentsVisibleToUser<
  T extends { id: string; type: string; categoryId: string | null; tags?: string[] },
>(
  db: DatabaseClient,
  user: EnterpriseUser,
  docs: T[],
): Promise<T[]> {
  if (user.role === "owner" || user.role === "admin") {
    return docs;
  }

  const visible: T[] = [];
  // Resolve sequentially but reuse is acceptable for typical page sizes;
  // each call hits DB for groups/rules — cache group+rules once below.
  const userGroups = await db.query<{ role_group_id: string }>(
    "SELECT role_group_id FROM user_role_groups WHERE user_id = ?",
    user.id,
  );
  const groupIds = userGroups.map((g) => g.role_group_id);

  const directPerms = await db.query<{ document_id: string; permission: string }>(
    "SELECT document_id, permission FROM document_permissions WHERE user_id = ?",
    user.id,
  );
  const directMap = new Map(directPerms.map((p) => [p.document_id, p.permission]));

  let rules: RuleRow[] = [];
  if (groupIds.length > 0) {
    const placeholders = groupIds.map(() => "?").join(",");
    rules = await db.query<RuleRow>(
      `SELECT * FROM permission_rules WHERE role_group_id IN (${placeholders})`,
      ...groupIds,
    );
  }

  for (const doc of docs) {
    const target: TargetDocInfo = {
      id: doc.id,
      type: doc.type,
      categoryId: doc.categoryId,
      tags: doc.tags || [],
    };

    const direct = directMap.get(doc.id);
    if (direct) {
      // Any explicit ACL entry implies the user can at least see the doc
      // (viewer/commenter/editor/owner all include view)
      visible.push(doc);
      continue;
    }

    if (groupIds.length === 0) {
      // System baseline always grants view for member/viewer
      visible.push(doc);
      continue;
    }

    const viewResolved = resolveActionAcrossScopes("view", rules, target);
    if (viewResolved.granted) {
      visible.push(doc);
    }
  }

  return visible;
}

/**
 * 按照 4 维优先级解析单个 Action
 */
function resolveActionAcrossScopes(
  act: DocumentAction,
  rules: RuleRow[],
  doc: TargetDocInfo
): ResolvedPermissionDetail {
  // 优先级 1: document
  const docRules = rules.filter((r) => r.scope_type === "document" && r.scope_id === doc.id);
  if (docRules.length > 0) {
    return evaluateGroupRules(act, docRules, "document", doc.id);
  }

  // 优先级 2: category（精确 ID / 未分类 优先，否则回退 "*"）
  {
    const categoryKey = doc.categoryId || UNCLASSIFIED_SCOPE_ID;
    const exactCatRules = rules.filter(
      (r) => r.scope_type === "category" && r.scope_id === categoryKey,
    );
    if (exactCatRules.length > 0) {
      return evaluateGroupRules(act, exactCatRules, "category", categoryKey);
    }
    const wildcardCatRules = rules.filter(
      (r) => r.scope_type === "category" && r.scope_id === SCOPE_WILDCARD,
    );
    if (wildcardCatRules.length > 0) {
      return evaluateGroupRules(act, wildcardCatRules, "category", SCOPE_WILDCARD);
    }
  }

  // 优先级 3: tag（精确标签优先；无标签或未命中时回退 "*"）
  {
    const tags = doc.tags || [];
    if (tags.length > 0) {
      const tagSet = new Set(tags);
      const exactTagRules = rules.filter(
        (r) => r.scope_type === "tag" && tagSet.has(r.scope_id),
      );
      if (exactTagRules.length > 0) {
        return evaluateGroupRules(act, exactTagRules, "tag", exactTagRules[0].scope_id);
      }
    }
    const wildcardTagRules = rules.filter(
      (r) => r.scope_type === "tag" && r.scope_id === SCOPE_WILDCARD,
    );
    if (wildcardTagRules.length > 0) {
      return evaluateGroupRules(act, wildcardTagRules, "tag", SCOPE_WILDCARD);
    }
  }

  // 优先级 4: file_type（精确类型优先，否则回退 "*"）
  {
    const exactTypeRules = rules.filter(
      (r) => r.scope_type === "file_type" && r.scope_id === doc.type,
    );
    if (exactTypeRules.length > 0) {
      return evaluateGroupRules(act, exactTypeRules, "file_type", doc.type);
    }
    const wildcardTypeRules = rules.filter(
      (r) => r.scope_type === "file_type" && r.scope_id === SCOPE_WILDCARD,
    );
    if (wildcardTypeRules.length > 0) {
      return evaluateGroupRules(act, wildcardTypeRules, "file_type", SCOPE_WILDCARD);
    }
  }

  // 无命中规则，默认放行基础只读 (view, comment) 或拒绝
  // 遵循企业最小特权原则：默认未显式配置时允许 view
  const defaultGranted = act === "view";
  return {
    action: act,
    granted: defaultGranted,
    sourceScope: "system_default",
    reason: defaultGranted ? "allowed" : "default_deny",
  };
}

/**
 * 在相同优先级维度下评估多角色组冲突 (Deny 优先原则)
 */
function evaluateGroupRules(
  act: DocumentAction,
  matchingRules: RuleRow[],
  scopeType: PermissionScopeType,
  scopeId: string
): ResolvedPermissionDetail {
  let hasDeny = false;
  let hasAllow = false;
  let denyRuleId: string | undefined;
  let allowRuleId: string | undefined;

  for (const rule of matchingRules) {
    let allows: string[] = [];
    let denies: string[] = [];
    try {
      allows = JSON.parse(rule.allow_actions || "[]");
      denies = JSON.parse(rule.deny_actions || "[]");
    } catch {
      // 容错 JSON 解析
    }

    if (denies.includes(act)) {
      hasDeny = true;
      denyRuleId = rule.id;
      break; // 任意 Deny 优先
    }
    if (allows.includes(act)) {
      hasAllow = true;
      allowRuleId = rule.id;
    }
  }

  if (hasDeny) {
    return {
      action: act,
      granted: false,
      sourceScope: scopeType,
      sourceRuleId: denyRuleId,
      sourceScopeId: scopeId,
      reason: "denied",
    };
  }

  if (hasAllow) {
    return {
      action: act,
      granted: true,
      sourceScope: scopeType,
      sourceRuleId: allowRuleId,
      sourceScopeId: scopeId,
      reason: "allowed",
    };
  }

  // 既无 allow 也无 deny，视为未授权
  return {
    action: act,
    granted: false,
    sourceScope: scopeType,
    sourceScopeId: scopeId,
    reason: "default_deny",
  };
}
