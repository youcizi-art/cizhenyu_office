import { Env, MetadataIndex, R2Bucket, DocumentMeta } from "./types";

const METADATA_KEY = "_app/metadata.json";
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 天有效期

/**
 * 创建统一 JSON 响应
 */
export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

/**
 * 创建错误响应
 */
export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message, success: false }, status);
}

/** CORS headers for public share JSON API (cross-origin SSG / static sites). */
export const SHARE_API_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Share-Key",
  "Access-Control-Expose-Headers": "ETag, Cache-Control",
  "Access-Control-Max-Age": "86400",
};

export function clearDocumentShareFields(doc: DocumentMeta): void {
  delete doc.shareToken;
  delete doc.sharePassword;
  delete doc.shareMode;
  delete doc.shareExpiresAt;
  delete doc.shareCreatedAt;
  delete doc.apiShareEnabled;
  delete doc.apiCacheMaxAge;
  delete doc.apiCacheVersion;
}

/**
 * 获取系统配置的访问密码
 */
export function getConfiguredPassword(env: Env): string | null {
  return env.PASSWORD || env.ACCESS_KEY || null;
}

/**
 * 生成 HMAC 签名
 */
async function generateHmac(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * 为已验证的客户端生成 Token
 */
export async function createAuthToken(secret: string): Promise<string> {
  const timestamp = Date.now().toString();
  const signature = await generateHmac(secret, timestamp);
  return `${timestamp}.${signature}`;
}

/**
 * 校验请求的身份认证
 *
 * Enterprise (D1 bound): a valid `office_enterprise_session` is enough.
 * Personal access-key gate: `office_auth_token` / Bearer HMAC against PASSWORD|ACCESS_KEY.
 * If neither password nor enterprise DB is configured, allow (local/preview convenience).
 */
export async function verifyAuth(request: Request, env: Env): Promise<boolean> {
  // Enterprise edition: session cookie from employee login.
  if (env.DB) {
    try {
      const { getEnterpriseSession } = await import("./lib/rbac");
      const session = await getEnterpriseSession(request, env);
      if (session) {
        return true;
      }
    } catch (err) {
      console.error("verifyAuth enterprise session check failed:", err);
    }
  }

  const configuredPassword = getConfiguredPassword(env);
  // 如果环境变量未配置密码，则默认无需认证（方便快速预览或本地免密测试）
  // Enterprise with DB but no valid session still falls through here — if a
  // password was mistakenly set on ltd, require access-key OR fail closed below.
  if (!configuredPassword) {
    // Enterprise project without access-key: require enterprise session only.
    if (env.DB) {
      return false;
    }
    return true;
  }

  // 1. 从 Authorization 请求头获取
  let token: string | null = null;
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  }

  // 2. 从 Cookie 获取
  if (!token) {
    const cookieHeader = request.headers.get("Cookie");
    if (cookieHeader) {
      const match = cookieHeader.match(/office_auth_token=([^;]+)/);
      if (match) {
        token = decodeURIComponent(match[1]);
      }
    }
  }

  if (!token) {
    return false;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [timestampStr, providedSig] = parts;
  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp) || Date.now() - timestamp > TOKEN_TTL_MS) {
    return false; // Token 过期或格式异常
  }

  const expectedSig = await generateHmac(configuredPassword, timestampStr);
  return expectedSig === providedSig;
}

/**
 * 获取绑定的 R2 存储桶（兼容 DOCUMENTS_BUCKET 和 DOCUMENTS 命名）
 */
export function getR2Bucket(env: Env): R2Bucket | undefined {
  return env.DOCUMENTS_BUCKET || env.DOCUMENTS;
}

function emptyMetadata(): MetadataIndex {
  return { categories: [], documents: [] };
}

/**
 * 从 R2 读取元数据索引
 */
export async function loadMetadata(env: Env): Promise<MetadataIndex> {
  const loaded = await loadMetadataWithEtag(env);
  return loaded.metadata;
}

/**
 * Load metadata together with R2 etag for conditional writes.
 */
export async function loadMetadataWithEtag(
  env: Env
): Promise<{ metadata: MetadataIndex; etag: string | null }> {
  const bucket = getR2Bucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound in Cloudflare environment");
  }

  try {
    const object = await bucket.get(METADATA_KEY);
    if (!object) {
      return { metadata: emptyMetadata(), etag: null };
    }
    const text = await object.text();
    const data = JSON.parse(text) as MetadataIndex;
    return {
      metadata: {
        categories: Array.isArray(data.categories) ? data.categories : [],
        documents: Array.isArray(data.documents) ? data.documents : [],
        // Must preserve field-set catalog — previously stripped on every load,
        // so PUT appeared to succeed while GET always returned defaults only.
        metaFieldSets: Array.isArray(data.metaFieldSets)
          ? data.metaFieldSets
          : undefined,
        metaFieldSetsByType:
          data.metaFieldSetsByType &&
          typeof data.metaFieldSetsByType === "object"
            ? data.metaFieldSetsByType
            : undefined,
      },
      etag: object.httpEtag || object.etag || null,
    };
  } catch (error) {
    console.error("Failed to load metadata index:", error);
    return { metadata: emptyMetadata(), etag: null };
  }
}

/**
 * 保存元数据索引到 R2
 */
export async function saveMetadata(env: Env, metadata: MetadataIndex): Promise<void> {
  const bucket = getR2Bucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound in Cloudflare environment");
  }

  const content = JSON.stringify(metadata, null, 2);
  await bucket.put(METADATA_KEY, content, {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
    },
  });
}

/**
 * Conditionally save metadata. Returns false when etag precondition fails.
 * Falls back to false (never throws) so callers can retry or use unconditional save.
 */
export async function saveMetadataIfMatch(
  env: Env,
  metadata: MetadataIndex,
  etag: string | null
): Promise<boolean> {
  // No reliable etag → skip conditional write (caller should use saveMetadata)
  if (!etag) {
    return false;
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound in Cloudflare environment");
  }

  const content = JSON.stringify(metadata, null, 2);
  // R2 httpEtag is usually quoted; accept either form
  const normalized = etag.startsWith('"') ? etag : `"${etag}"`;

  try {
    const result = await bucket.put(METADATA_KEY, content, {
      httpMetadata: {
        contentType: "application/json; charset=utf-8",
      },
      onlyIf: { etagMatches: normalized },
    });
    return result != null;
  } catch {
    return false;
  }
}

/**
 * Apply a metadata mutation with a single load → mutate → put.
 * Unconditional put: R2 onlyIf/etag proved unreliable in Pages Functions and
 * caused share enable to 500 with "concurrent writes".
 */
export async function mutateMetadata(
  env: Env,
  mutator: (metadata: MetadataIndex) => void
): Promise<MetadataIndex> {
  const metadata = await loadMetadata(env);
  mutator(metadata);
  await saveMetadata(env, metadata);
  return metadata;
}

/**
 * 随机生成 ID
 */
export function generateId(): string {
  return crypto.randomUUID();
}

/**
 * 根据文件名或扩展名推断 Content-Type MIME
 */
export function getMimeType(fileName: string, defaultType: string = "application/octet-stream"): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const mimeMap: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    svg: "image/svg+xml",
    apng: "image/apng",
    bmp: "image/bmp",
    ico: "image/x-icon",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    aac: "audio/aac",
    m4a: "audio/mp4",
    flac: "audio/flac",
    pdf: "application/pdf",
    md: "text/markdown; charset=utf-8",
    note: "application/vnd.cizhenyu.note+json; charset=utf-8",
    table: "application/vnd.cizhenyu.table+json; charset=utf-8",
    txt: "text/plain; charset=utf-8",
    log: "text/plain; charset=utf-8",
    json: "application/json; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    mjs: "text/javascript; charset=utf-8",
    cjs: "text/javascript; charset=utf-8",
    jsx: "text/javascript; charset=utf-8",
    ts: "text/typescript; charset=utf-8",
    tsx: "text/typescript; charset=utf-8",
    css: "text/css; charset=utf-8",
    scss: "text/x-scss; charset=utf-8",
    less: "text/x-less; charset=utf-8",
    html: "text/html; charset=utf-8",
    htm: "text/html; charset=utf-8",
    xml: "application/xml; charset=utf-8",
    yml: "text/yaml; charset=utf-8",
    yaml: "text/yaml; charset=utf-8",
    toml: "text/plain; charset=utf-8",
    py: "text/x-python; charset=utf-8",
    sql: "application/sql; charset=utf-8",
    sh: "text/x-shellscript; charset=utf-8",
    bash: "text/x-shellscript; charset=utf-8",
    zsh: "text/x-shellscript; charset=utf-8",
    ps1: "text/plain; charset=utf-8",
    bat: "text/plain; charset=utf-8",
    cmd: "text/plain; charset=utf-8",
    go: "text/x-go; charset=utf-8",
    rs: "text/x-rust; charset=utf-8",
    java: "text/x-java-source; charset=utf-8",
    kt: "text/x-kotlin; charset=utf-8",
    c: "text/x-c; charset=utf-8",
    h: "text/x-c; charset=utf-8",
    cpp: "text/x-c++src; charset=utf-8",
    hpp: "text/x-c++hdr; charset=utf-8",
    cs: "text/x-csharp; charset=utf-8",
    php: "application/x-httpd-php; charset=utf-8",
    rb: "text/x-ruby; charset=utf-8",
    swift: "text/x-swift; charset=utf-8",
    env: "text/plain; charset=utf-8",
    ini: "text/plain; charset=utf-8",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    doc: "application/msword",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    csv: "text/csv; charset=utf-8",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ppt: "application/vnd.ms-powerpoint",
  };
  return mimeMap[ext] || defaultType;
}

/**
 * 校验分享是否已到期。如果已过期，自动清除该文档的分享信息并持久化回写 R2，返回 true (已过期)
 */
export async function checkAndCleanExpiredShare(
  env: Env,
  doc: DocumentMeta,
  metadata: MetadataIndex
): Promise<boolean> {
  if (doc.shareExpiresAt && Date.now() > doc.shareExpiresAt) {
    clearDocumentShareFields(doc);
    doc.updatedAt = Date.now();
    try {
      await saveMetadata(env, metadata);
    } catch (e) {
      console.error("Failed to persist expired share cleanup:", e);
    }
    return true;
  }
  return false;
}
