import { PagesContext } from "../../types";
import {
  jsonResponse,
  errorResponse,
  resolveAccessPassword,
  createAuthToken,
} from "../../utils";

/**
 * Login: validate against R2-backed access key (env-synced / emergency-reset capable)
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const configuredPassword = await resolveAccessPassword(env);

  if (!configuredPassword) {
    return jsonResponse({
      success: true,
      message: "No password configured. Logged in directly.",
      token: "open_mode",
    });
  }

  try {
    const body = (await request.json()) as { password?: string };
    const inputPassword = body?.password?.trim() || "";

    if (inputPassword !== configuredPassword) {
      return errorResponse("Invalid access key, please try again", 401);
    }

    const token = await createAuthToken(configuredPassword);

    return new Response(
      JSON.stringify({
        success: true,
        token,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": `office_auth_token=${encodeURIComponent(
            token
          )}; Path=/; Max-Age=2592000; SameSite=Lax; HttpOnly`,
        },
      }
    );
  } catch (err) {
    return errorResponse("Failed to parse request: " + String(err), 400);
  }
}
