import { Env, MetadataIndex, R2Bucket, DocumentMeta } from "./types";
import { resolveAccessPassword } from "./lib/access-password";

export {
  resolveAccessPassword,
  saveAccessPassword,
  clearAccessPassword,
  getEnvBootstrapPassword,
} from "./lib/access-password";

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
 */
/**
 * Validate office_auth_token (Bearer or Cookie) against a known access key
 */
export async function verifyAuthToken(
  request: Request,
  configuredPassword: string
): Promise<boolean> {
  let token: string | null = null;
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  }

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
    return false;
  }

  const expectedSig = await generateHmac(configuredPassword, timestampStr);
  return expectedSig === providedSig;
}

export async function verifyAuth(request: Request, env: Env): Promise<boolean> {
  const configuredPassword = await resolveAccessPassword(env);
  if (!configuredPassword) {
    return true;
  }
  return verifyAuthToken(request, configuredPassword);
}

/**
 * 获取绑定的 R2 存储桶（兼容 DOCUMENTS_BUCKET 和 DOCUMENTS 命名）
 */
export function getR2Bucket(env: Env): R2Bucket | undefined {
  return env.DOCUMENTS_BUCKET || env.DOCUMENTS;
}

/**
 * 从 R2 读取元数据索引
 */
export async function loadMetadata(env: Env): Promise<MetadataIndex> {
  const bucket = getR2Bucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound in Cloudflare environment");
  }

  try {
    const object = await bucket.get(METADATA_KEY);
    if (!object) {
      return { categories: [], documents: [] };
    }
    const text = await object.text();
    const data = JSON.parse(text) as MetadataIndex;
    return {
      categories: Array.isArray(data.categories) ? data.categories : [],
      documents: Array.isArray(data.documents) ? data.documents : [],
    };
  } catch (error) {
    console.error("Failed to load metadata index:", error);
    return { categories: [], documents: [] };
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
    json: "application/json; charset=utf-8",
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

/** CORS headers for public share JSON API (cross-origin SSG / static sites). */
export const SHARE_API_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Share-Key",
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
