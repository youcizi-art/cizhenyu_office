/**
 * 客户端 API 交互封装库
 */

import type {
  DocumentGeoMeta,
  DocumentSeoMeta,
} from "@/lib/document-seo-geo";
import type { MetaFieldSetDef } from "@/lib/meta-field-sets";

export type { MetaFieldSetDef };

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  order?: number;
}

export type DocumentType =
  | "docx"
  | "doc"
  | "xlsx"
  | "xls"
  | "csv"
  | "pptx"
  | "ppt"
  | "pdf"
  | "md"
  | "note"
  | "table"
  | "code"
  | "image"
  | "video"
  | "audio"
  | "other";

export interface DocumentMeta {
  id: string;
  name: string;
  type: DocumentType;
  categoryId: string | null;
  r2Key: string;
  size: number;
  createdAt: number;
  updatedAt: number;
  shareToken?: string;
  sharePassword?: string;
  shareMode?: "download" | "preview";
  shareExpiresAt?: number;
  shareCreatedAt?: number;
  apiShareEnabled?: boolean;
  apiCacheMaxAge?: number;
  apiCacheVersion?: number;
  pinned?: boolean;
  pinnedAt?: number;
  tags?: string[];
  order?: number;
  fieldSetEnabled?: Record<string, boolean>;
  fieldSetValues?: Record<string, Record<string, unknown>>;
  /** @deprecated Prefer fieldSetEnabled */
  seoEnabled?: boolean;
  /** @deprecated Prefer fieldSetEnabled */
  geoEnabled?: boolean;
  /** @deprecated Prefer fieldSetValues */
  seo?: DocumentSeoMeta;
  /** @deprecated Prefer fieldSetValues */
  geo?: DocumentGeoMeta;
}

export interface DocumentQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  type?: string;
  categoryId?: string | null;
  tag?: string | null;
}

export interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface MetadataResponse {
  categories: Category[];
  documents: DocumentMeta[];
  allTags?: string[];
  totalCount?: number;
  unclassifiedCount?: number;
  pagination?: PaginationInfo;
}

/**
 * 处理未授权响应 (401)，触发全局重新登录弹窗
 */
function handleUnauthorized(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  }
}

/**
 * 校验登录状态
 */
export async function checkAuth(): Promise<{
  authenticated: boolean;
  requiresPassword: boolean;
}> {
  try {
    const res = await fetch("/api/auth/check", { cache: "no-store" });
    if (!res.ok) {
      if (res.status === 401) {
        handleUnauthorized();
      }
      return { authenticated: false, requiresPassword: true };
    }
    const data = await res.json();
    return data;
  } catch {
    return { authenticated: false, requiresPassword: true };
  }
}

/**
 * 密钥登录
 */
export async function login(password: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: data.error || "Login failed" };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: "Network request error: " + String(err) };
  }
}

/**
 * 退出登录
 */
export async function logout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (e) {
    console.error("Logout error", e);
  }
}

/**
 * 内部 API 请求辅助函数，自动拦截 401 触发未登录弹窗
 */
async function fetchWithAuth(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: init?.headers,
  });
  if (res.status === 401) {
    handleUnauthorized();
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Unauthorized access or session expired. Please log in again.");
  }
  return res;
}

/**
 * 获取所有文档与分类 (支持服务端分页与多维筛选)
 */
export async function fetchDocumentsAndCategories(
  params?: DocumentQueryParams
): Promise<MetadataResponse> {
  const query = new URLSearchParams();
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.pageSize !== undefined) query.set("pageSize", String(params.pageSize));
  if (params?.search) query.set("search", params.search);
  if (params?.type && params.type !== "All") query.set("type", params.type);
  if (params?.categoryId) query.set("categoryId", params.categoryId);
  if (params?.tag) query.set("tag", params.tag);

  const qs = query.toString();
  const url = qs ? `/api/documents?${qs}` : "/api/documents";
  const res = await fetchWithAuth(url, { cache: "no-store" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch documents");
  }
  return res.json();
}

/** Fetch Open Graph metadata for a public URL (authenticated). */
export async function unfurlLink(url: string): Promise<{
  url: string;
  title: string;
  description: string;
  image: string;
  favicon: string;
  siteName: string;
}> {
  const res = await fetchWithAuth("/api/unfurl", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to unfurl URL");
  }
  const data = await res.json();
  return {
    url: data.url || url,
    title: data.title || "",
    description: data.description || "",
    image: data.image || "",
    favicon: data.favicon || "",
    siteName: data.siteName || "",
  };
}

/**
 * Upload an image/video/file asset for Smart Notes (BlockNote).
 * Returns an absolute /api/assets/:id URL suitable for share / CDN consumers.
 */
export async function uploadNoteAsset(file: File | Blob, fileName?: string): Promise<{
  id: string;
  url: string;
  name: string;
  size: number;
  contentType: string;
  kind?: string;
}> {
  const formData = new FormData();
  const name =
    fileName ||
    (file instanceof File && file.name ? file.name : "upload.bin");
  formData.append("file", file, name);
  formData.append("name", name);

  const res = await fetchWithAuth("/api/assets", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to upload media");
  }

  const data = await res.json();
  return {
    id: data.id,
    url: data.url,
    name: data.name,
    size: data.size,
    contentType: data.contentType,
    kind: data.kind,
  };
}

/** Public fetch of a .table embedded inside a shared .note. */
export async function getShareEmbeddedTableContent(
  shareToken: string,
  tableFileId: string,
  passcode?: string
): Promise<string> {
  const base = `/api/share/${encodeURIComponent(shareToken)}/embed/${encodeURIComponent(tableFileId)}`;
  const url = passcode ? `${base}?key=${encodeURIComponent(passcode)}` : base;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load embedded table from share");
  }
  return res.text();
}

/**
 * 首次保存新建文档
 */
export async function saveNewDocument(params: {
  file: Blob;
  name: string;
  type: DocumentType;
  categoryId: string | null;
}): Promise<DocumentMeta> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("name", params.name);
  formData.append("type", params.type);
  if (params.categoryId) {
    formData.append("categoryId", params.categoryId);
  }

  const res = await fetchWithAuth("/api/documents", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to save document");
  }

  const data = await res.json();
  return data.document;
}

/**
 * 更新已有在线文档内容
 */
export async function updateDocumentContent(
  docId: string,
  buffer: ArrayBuffer,
  newName?: string
): Promise<DocumentMeta> {
  const query = newName ? `?name=${encodeURIComponent(newName)}` : "";
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}${query}`, {
    method: "PUT",
    body: buffer,
    headers: {
      "Content-Type": "application/octet-stream",
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update document");
  }

  const data = await res.json();
  return data.document;
}

/**
 * 获取在线文档二进制内容 (用于编辑器加载)
 */
export async function getDocumentContentBlob(docId: string): Promise<Blob> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}/content`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load document content");
  }
  return res.blob();
}

/**
 * 删除文档
 */
export async function deleteDocument(docId: string): Promise<void> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to delete document");
  }
}

/**
 * 修改文档元数据 (重命名 / 移动分类 / 标签 / 置顶 / 排序权重)
 */
export async function updateDocumentMeta(
  docId: string,
  updates: {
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
    seo?: DocumentSeoMeta | null;
    geo?: DocumentGeoMeta | null;
  }
): Promise<DocumentMeta> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}/meta`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update document metadata");
  }

  const data = await res.json();
  return data.document;
}

export interface MetaFieldSetsResponse {
  metaFieldSets: MetaFieldSetDef[];
  categories: Category[];
  warnings?: string[];
}

/** Load unified metadata field-set catalog (+ categories for apply UI). */
export async function fetchMetaFieldSets(): Promise<MetaFieldSetsResponse> {
  const res = await fetchWithAuth("/api/meta-field-sets", {
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to load field sets");
  }
  const data = await res.json();
  return {
    metaFieldSets: (data.metaFieldSets || []) as MetaFieldSetDef[],
    categories: (data.categories || []) as Category[],
    warnings: data.warnings,
  };
}

/** Replace unified metadata field-set catalog. */
export async function saveMetaFieldSets(
  metaFieldSets: MetaFieldSetDef[]
): Promise<MetaFieldSetsResponse> {
  const res = await fetchWithAuth("/api/meta-field-sets", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ metaFieldSets }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to save field sets");
  }
  const data = await res.json();
  return {
    metaFieldSets: (data.metaFieldSets || []) as MetaFieldSetDef[],
    categories: [],
    warnings: data.warnings,
  };
}

/**
 * 批量保存文档排序
 */
export async function reorderDocuments(orderedDocIds: string[]): Promise<void> {
  const res = await fetchWithAuth("/api/documents/reorder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderedDocIds }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to save document order");
  }
}

/**
 * 创建新分类
 */
export async function createCategory(
  name: string,
  parentId?: string | null
): Promise<Category> {
  const res = await fetchWithAuth("/api/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, parentId: parentId || null }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create category");
  }

  const data = await res.json();
  return data.category;
}

/**
 * 重命名分类
 */
export async function updateCategory(id: string, name: string): Promise<Category> {
  const res = await fetchWithAuth(`/api/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update category");
  }

  const data = await res.json();
  return data.category;
}

/**
 * 删除分类
 */
export async function deleteCategory(id: string): Promise<string[]> {
  const res = await fetchWithAuth(`/api/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to delete category");
  }

  const data = await res.json();
  return data.deletedCategoryIds;
}

/**
 * 批量更新分类排序 (同层级拖动排序)
 */
export async function reorderCategories(orderedCategoryIds: string[]): Promise<void> {
  const res = await fetchWithAuth("/api/categories/reorder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderedCategoryIds }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to reorder categories");
  }
}

/**
 * 开启或刷新分享链接 (支持设置可选提取密钥、展示/下载模式与有效期小时数)
 */
export async function enableShare(
  docId: string,
  sharePassword?: string,
  shareMode?: "download" | "preview",
  expiresInHours?: number,
  apiShare?: { enabled?: boolean; cacheMaxAge?: number }
): Promise<{
  shareToken: string;
  document: DocumentMeta;
}> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}/share`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sharePassword,
      shareMode,
      expiresInHours,
      apiShareEnabled: Boolean(apiShare?.enabled),
      ...(apiShare?.enabled && apiShare.cacheMaxAge != null
        ? { apiCacheMaxAge: apiShare.cacheMaxAge }
        : {}),
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to enable sharing");
  }

  const data = await res.json();
  return {
    shareToken: data.shareToken as string,
    document: data.document as DocumentMeta,
  };
}

/**
 * 关闭分享
 */
export async function disableShare(docId: string): Promise<void> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}/share`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to disable sharing");
  }
}

export interface UpdateApiShareParams {
  apiShareEnabled?: boolean;
  apiCacheMaxAge?: number;
  bumpCacheVersion?: boolean;
}

/**
 * Configure API share on an existing share link (PATCH).
 */
export async function updateApiShare(
  docId: string,
  params: UpdateApiShareParams
): Promise<DocumentMeta> {
  const res = await fetchWithAuth(`/api/documents/${encodeURIComponent(docId)}/share`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to update API share");
  }

  const data = await res.json();
  return data.document as DocumentMeta;
}

/** Official share-render kit declared on GET /api/share/:token/json */
export interface ShareCdn {
  version: string;
  renderer: "md" | "note" | "table";
  css: string[];
  scripts: string[];
  entry: "CizhenyuShareRender.mount";
}

/** Machine-readable share API response (schemaVersion 1). */
export interface ShareJsonResponse {
  schemaVersion: 1;
  type: DocumentType;
  name: string;
  size: number;
  updatedAt: number;
  shareExpiresAt: number | null;
  apiCacheVersion: number;
  tags: string[];
  delivery: "inline" | "download";
  payload: unknown;
  downloadUrl: string | null;
  /** Official preview assets; null when no kit is published for this type. */
  cdn: ShareCdn | null;
  /** Present when enabled + filled (plus any custom field-set keys). */
  seo?: DocumentSeoMeta;
  geo?: DocumentGeoMeta;
}

/** Absolute or path URL for the public share JSON API. */
export function getShareApiJsonUrl(
  token: string,
  options?: { passcode?: string; cacheVersion?: number; origin?: string }
): string {
  const origin =
    options?.origin ??
    (typeof window !== "undefined" ? window.location.origin : "");
  const base = `${origin}/api/share/${encodeURIComponent(token)}/json`;
  const params = new URLSearchParams();
  if (options?.passcode) params.set("key", options.passcode);
  if (options?.cacheVersion != null) params.set("v", String(options.cacheVersion));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * 公开获取分享文档信息 (无需登录，受保护时返回 requiresPassword: true)
 */
export async function getShareInfo(token: string): Promise<{
  name: string;
  type: DocumentType;
  size: number;
  updatedAt: number;
  requiresPassword?: boolean;
  shareMode?: "download" | "preview";
  shareExpiresAt?: number;
  serverTime?: number;
}> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}/info`, {
    cache: "no-store",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch share info");
  }

  return res.json();
}

/**
 * 获取公开分享下载或内联预览地址 (支持提取密钥与内联模式)
 */
export function getShareDownloadUrl(token: string, passcode?: string, inline?: boolean): string {
  const base = `/api/share/${encodeURIComponent(token)}/download`;
  const params = new URLSearchParams();
  if (passcode) params.set("key", passcode);
  if (inline) params.set("inline", "true");
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * 获取 Markdown 纯文本公开分享内容 (支持提取密钥)
 */
export async function getShareContent(token: string, passcode?: string): Promise<string> {
  const base = `/api/share/${encodeURIComponent(token)}/content`;
  const url = passcode ? `${base}?key=${encodeURIComponent(passcode)}` : base;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch share content");
  }
  return res.text();
}

