import { Env, R2Bucket } from "../types";

const AUTH_CONFIG_KEY = "_app/auth-config.json";
const AUTH_RESET_KEY = "_app/auth-reset.json";

function getBucket(env: Env): R2Bucket | undefined {
  return env.DOCUMENTS_BUCKET || env.DOCUMENTS;
}

export interface AuthConfig {
  password: string;
  updatedAt: number;
  /** SHA-256 of the last env PASSWORD/ACCESS_KEY synced into this config */
  envSyncHash?: string | null;
}

interface AuthResetPayload {
  newPassword?: string;
  clear?: boolean;
}

async function sha256Hex(text: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Plaintext bootstrap password from Cloudflare Pages runtime env */
export function getEnvBootstrapPassword(env: Env): string | null {
  const value = (env.PASSWORD || env.ACCESS_KEY || "").trim();
  return value || null;
}

async function hashEnvPassword(env: Env): Promise<string | null> {
  const envPassword = getEnvBootstrapPassword(env);
  return envPassword ? sha256Hex(envPassword) : null;
}

async function loadAuthConfig(env: Env): Promise<AuthConfig | null> {
  const bucket = getBucket(env);
  if (!bucket) return null;

  try {
    const object = await bucket.get(AUTH_CONFIG_KEY);
    if (!object) return null;
    const data = (await object.json()) as AuthConfig;
    if (!data || typeof data.password !== "string") return null;
    return data;
  } catch (error) {
    console.error("Failed to load auth config from R2:", error);
    return null;
  }
}

export async function saveAccessPassword(
  env: Env,
  password: string
): Promise<void> {
  const bucket = getBucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound; cannot persist access key");
  }

  const config: AuthConfig = {
    password,
    updatedAt: Date.now(),
    envSyncHash: await hashEnvPassword(env),
  };

  await bucket.put(AUTH_CONFIG_KEY, JSON.stringify(config, null, 2), {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
    },
  });
}

export async function clearAccessPassword(env: Env): Promise<void> {
  const bucket = getBucket(env);
  if (!bucket) {
    throw new Error("DOCUMENTS_BUCKET is not bound; cannot clear access key");
  }
  await bucket.delete(AUTH_CONFIG_KEY);
}

/**
 * Consume emergency reset object uploaded via Cloudflare R2 dashboard.
 * Object key: `_app/auth-reset.json`
 * Body: `{ "newPassword": "..." }` or `{ "clear": true }`
 */
async function consumeAuthReset(env: Env): Promise<"cleared" | string | null> {
  const bucket = getBucket(env);
  if (!bucket) return null;

  try {
    const object = await bucket.get(AUTH_RESET_KEY);
    if (!object) return null;

    let payload: AuthResetPayload = {};
    try {
      payload = (await object.json()) as AuthResetPayload;
    } catch {
      payload = {};
    }

    await bucket.delete(AUTH_RESET_KEY);

    if (payload.clear === true) {
      await clearAccessPassword(env);
      return "cleared";
    }

    const next = typeof payload.newPassword === "string" ? payload.newPassword.trim() : "";
    if (!next) {
      return null;
    }

    await saveAccessPassword(env, next);
    return next;
  } catch (error) {
    console.error("Failed to consume auth reset from R2:", error);
    return null;
  }
}

/**
 * Resolve the effective site access password.
 *
 * Priority:
 * 1. One-shot R2 emergency reset (`_app/auth-reset.json`) — no redeploy needed
 * 2. Cloudflare env PASSWORD/ACCESS_KEY when it changed since last sync (after redeploy)
 * 3. Persisted R2 auth config (`_app/auth-config.json`) — in-app / prior resets
 * 4. Env bootstrap when no R2 config exists yet
 */
export async function resolveAccessPassword(env: Env): Promise<string | null> {
  const resetResult = await consumeAuthReset(env);
  if (resetResult === "cleared") {
    return getEnvBootstrapPassword(env);
  }
  if (typeof resetResult === "string") {
    return resetResult;
  }

  const envPassword = getEnvBootstrapPassword(env);
  const envHash = envPassword ? await sha256Hex(envPassword) : null;
  const config = await loadAuthConfig(env);

  // Env value changed vs last sync → adopt new dashboard password after redeploy
  if (envPassword && envHash && config?.envSyncHash !== envHash) {
    try {
      await saveAccessPassword(env, envPassword);
    } catch (error) {
      console.error("Failed to persist env access key to R2:", error);
    }
    return envPassword;
  }

  if (config?.password) {
    return config.password;
  }

  return envPassword;
}
