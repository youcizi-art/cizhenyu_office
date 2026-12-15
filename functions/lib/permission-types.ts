/**
 * 企业级四维权限模型与能力定义
 * 遵守 AGENTS.md 规范：严格类型化、KISS、职责单一
 */

export type DocumentAction = "view" | "edit" | "upload" | "download" | "share";

export type PermissionScopeType = "document" | "category" | "tag" | "file_type";

export type SystemResourceType = "office" | "media" | "generic";

/**
 * Wildcard scope_id for category / tag / file_type rules.
 * Exact scope_id at the same dimension always wins over this baseline.
 */
export const SCOPE_WILDCARD = "*";

/** Synthetic category id for docs with categoryId=null (Unclassified). */
export const UNCLASSIFIED_SCOPE_ID = "__unclassified__";

/**
 * 各种资源类型的天然能力矩阵约束
 * Office 文档 (docx, xlsx, pptx, pdf, md): view, edit, download, share (单文档无 upload)
 * 媒体资源 (image, video, audio): view, download, share (不支持在线 edit)
 * 通用/其他文件 (zip, exe 等): view(=列表可见/元数据/分享门禁), download, share
 * （不可在线编辑；无预览页，但不因此剥夺 view 能力，否则 share 会被 view 前置校验清空）
 */
export const RESOURCE_TYPE_CAPABILITIES: Record<SystemResourceType, DocumentAction[]> = {
  office: ["view", "edit", "download", "share"],
  media: ["view", "download", "share"],
  generic: ["view", "download", "share"],
};

export function getResourceType(fileType: string): SystemResourceType {
  const ext = (fileType || "").toLowerCase().replace(/^\./, "");
  if (["docx", "doc", "xlsx", "xls", "csv", "pptx", "ppt", "pdf", "md", "note", "table", "code"].includes(ext)) {
    return "office";
  }
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "mp4", "webm", "mp3", "wav", "image", "video", "audio"].includes(ext)) {
    return "media";
  }
  return "generic";
}

/**
 * 判断指定作用域与文件类型对特定权限动作是否客观适用 (若不适用则在 UI 中置灰)
 */
export function isActionApplicableToScope(
  action: DocumentAction,
  scopeType: PermissionScopeType,
  fileTypeOrScopeId?: string
): { applicable: boolean; reason?: string } {
  // 1. upload 仅分类 (category) 具备上传容器意义；单文档、标签、文件类型均无上传概念
  if (action === "upload") {
    if (scopeType !== "category") {
      return { applicable: false, reason: "Upload action only applies to category containers" };
    }
    return { applicable: true };
  }

  // 2. 单文档或文件类型根据其客观资源能力决定 edit / view 是否支持
  if (scopeType === "document" || scopeType === "file_type") {
    const resType = getResourceType(fileTypeOrScopeId || "");
    const supported = RESOURCE_TYPE_CAPABILITIES[resType];
    if (!supported.includes(action)) {
      if (action === "edit") {
        return { applicable: false, reason: "Online editing is not supported for media or generic files" };
      }
      if (action === "view") {
        return { applicable: false, reason: "Online preview is not supported for this file type" };
      }
      return { applicable: false, reason: "Action not supported for this file type" };
    }
  }

  return { applicable: true };
}

/**
 * 过滤出该文件类型客观支持的合法操作集合
 */
export function sanitizeSupportedActions(fileType: string, actions: DocumentAction[]): DocumentAction[] {
  const resourceType = getResourceType(fileType);
  const allowedCaps = new Set(RESOURCE_TYPE_CAPABILITIES[resourceType]);
  return actions.filter((act) => allowedCaps.has(act));
}

export interface RoleGroupItem {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PermissionRuleItem {
  id: string;
  orgId: string;
  roleGroupId: string;
  scopeType: PermissionScopeType;
  scopeId: string;
  allowActions: DocumentAction[];
  denyActions: DocumentAction[];
  createdAt: number;
  updatedAt: number;
}

export interface ResolvedPermissionDetail {
  action: DocumentAction;
  granted: boolean;
  sourceScope: PermissionScopeType | "system_default" | "unsupported";
  sourceRuleId?: string;
  sourceScopeId?: string;
  reason: "allowed" | "denied" | "unsupported_by_type" | "default_deny";
}

export interface EffectivePermissionsResult {
  actions: DocumentAction[];
  details: Record<DocumentAction, ResolvedPermissionDetail>;
  isOwnerOrAdmin: boolean;
}
