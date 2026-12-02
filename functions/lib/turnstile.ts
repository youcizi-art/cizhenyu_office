/**
 * Cloudflare Turnstile server-side verification.
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */

export interface TurnstileVerifyResult {
  success: boolean;
  errorCodes?: string[];
}

/** Cloudflare always-pass test secret (for local / unset env). */
const TEST_SECRET = "1x0000000000000000000000000000000AA";

export function getTurnstileSecret(env: { TURNSTILE_SECRET_KEY?: string }): string {
  return (env.TURNSTILE_SECRET_KEY || "").trim() || TEST_SECRET;
}

export async function verifyTurnstileToken(options: {
  token: string;
  secret: string;
  ip?: string;
}): Promise<TurnstileVerifyResult> {
  const token = (options.token || "").trim();
  if (!token) {
    return { success: false, errorCodes: ["missing-input-response"] };
  }

  const body = new URLSearchParams();
  body.set("secret", options.secret);
  body.set("response", token);
  if (options.ip) body.set("remoteip", options.ip);

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const data = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };
    return {
      success: Boolean(data.success),
      errorCodes: data["error-codes"],
    };
  } catch {
    return { success: false, errorCodes: ["internal-error"] };
  }
}
