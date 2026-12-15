/**
 * Cloudflare Pages Functions 类型定义
 */

export interface R2ObjectMetadata {
  size: number;
  etag: string;
  uploaded: Date;
  httpMetadata?: Record<string, string>;
  customMetadata?: Record<string, string>;
}

export interface R2Object {
  key: string;
  version: string;
  size: number;
  etag: string;
  httpEtag: string;
  uploaded: Date;
  httpMetadata?: Record<string, string>;
  customMetadata?: Record<string, string>;
  writeHttpMetadata: (headers: Headers) => void;
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream;
  bodyUsed: boolean;
  arrayBuffer: () => Promise<ArrayBuffer>;
  text: () => Promise<string>;
  json: <T>() => Promise<T>;
  blob: () => Promise<Blob>;
}

export interface R2Bucket {
  get: (key: string) => Promise<R2ObjectBody | null>;
  put: (
    key: string,
    value: ReadableStream | ArrayBuffer | string | Blob,
    options?: {
      httpMetadata?: Record<string, string>;
      customMetadata?: Record<string, string>;
      onlyIf?: {
        etagMatches?: string;
        etagDoesNotMatch?: string;
        uploadedBefore?: Date;
        uploadedAfter?: Date;
      } | Headers;
    }
  ) => Promise<R2Object | null>;
  delete: (key: string | string[]) => Promise<void>;
  list: (options?: {
    prefix?: string;
    limit?: number;
    cursor?: string;
  }) => Promise<{ objects: R2Object[]; truncated: boolean; cursor?: string }>;
}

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
  /** Machine-readable share API (requires shareToken). */
  apiShareEnabled?: boolean;
  /** CDN cache TTL in seconds for public (no-password) API responses. */
  apiCacheMaxAge?: number;
  /** Bumped to invalidate CDN cache without Purge API. */
  apiCacheVersion?: number;
  pinned?: boolean;
  pinnedAt?: number;
  tags?: string[];
  order?: number;
  /** Per field-set key: include in API share when true. */
  fieldSetEnabled?: Record<string, boolean>;
  /** Per field-set key: filled values (schema from that document type's templates). */
  fieldSetValues?: Record<string, Record<string, unknown>>;
  /** @deprecated Prefer fieldSetEnabled.seo — kept for migration. */
  seoEnabled?: boolean;
  /** @deprecated Prefer fieldSetEnabled.geo — kept for migration. */
  geoEnabled?: boolean;
  /** @deprecated Prefer fieldSetValues.seo — kept for migration. */
  seo?: {
    title?: string;
    description?: string;
    ogImage?: string;
    canonical?: string;
  };
  /** @deprecated Prefer fieldSetValues.geo — kept for migration. */
  geo?: {
    summary?: string;
    entity?: string;
    faq?: Array<{ question: string; answer: string }>;
  };
}

export interface MetaFieldOption {
  label: string;
  value: string;
}

export type MetaFieldType =
  | "text"
  | "textarea"
  | "radio"
  | "checkbox"
  | "select"
  | "multiSelect"
  | "array";

export interface MetaFieldDef {
  key: string;
  name: string;
  type: MetaFieldType;
  options?: MetaFieldOption[];
  itemFields?: MetaFieldDef[];
}

export interface MetaFieldSetDef {
  key: string;
  name: string;
  fields: MetaFieldDef[];
  applyToTypes?: string[];
  applyToCategoryIds?: string[];
}

export interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface MetadataIndex {
  categories: Category[];
  documents: DocumentMeta[];
  /** Unified field-set catalog (definition + apply rules). */
  metaFieldSets?: MetaFieldSetDef[];
  /** @deprecated Cleared on next template save. */
  metaFieldSetsByType?: Record<string, MetaFieldSetDef[]>;
}

export interface Env {
  DOCUMENTS_BUCKET?: R2Bucket;
  DOCUMENTS?: R2Bucket;
  PASSWORD?: string;
  ACCESS_KEY?: string;
  DB?: any; // Cloudflare D1 数据库绑定支持
  /** Cloudflare Turnstile secret key (Pages env / wrangler secret) */
  TURNSTILE_SECRET_KEY?: string;
}

export interface PagesContext<P extends string = string> {
  request: Request;
  functionPath: string;
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: Env;
  params: Record<P, string | string[]>;
  data: Record<string, unknown>;
}

export type OrgRole = "owner" | "admin" | "member" | "viewer";
export type DocPermission = "owner" | "editor" | "commenter" | "viewer";

export interface EnterpriseUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  avatar: string | null;
  role: OrgRole;
  status: "active" | "disabled" | "invited";
  createdAt: number;
  updatedAt: number;
}

export interface EnterpriseOrg {
  id: string;
  name: string;
  logoUrl: string | null;
  maxSeats: number;
  createdAt: number;
  updatedAt: number;
}

