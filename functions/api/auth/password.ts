import { PagesContext } from "../../types";
import {
  errorResponse,
  resolveAccessPassword,
  saveAccessPassword,
  createAuthToken,
  verifyAuthToken,
} from "../../utils";

/**
 * Change access key while authenticated (persists to R2 immediately, no redeploy)
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const currentPassword = await resolveAccessPassword(env);
  if (!currentPassword) {
    return errorResponse(
      "Access key is not enabled. Set PASSWORD in Cloudflare first.",
      400
    );
  }

  const isAuth = await verifyAuthToken(request, currentPassword);
  if (!isAuth) {
    return errorResponse("Unauthorized", 401);
  }

  try {
    const body = (await request.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const inputCurrent = body?.currentPassword?.trim() || "";
    const inputNew = body?.newPassword?.trim() || "";

    if (!inputCurrent || !inputNew) {
      return errorResponse("Current and new access keys are required", 400);
    }

    if (inputCurrent !== currentPassword) {
      return errorResponse("Current access key is incorrect", 401);
    }

    if (inputNew.length < 4) {
      return errorResponse("New access key must be at least 4 characters", 400);
    }

    if (inputNew === currentPassword) {
      return errorResponse("New access key must be different", 400);
    }

    await saveAccessPassword(env, inputNew);
    const token = await createAuthToken(inputNew);

    return new Response(
      JSON.stringify({
        success: true,
        message: "Access key updated",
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
    return errorResponse("Failed to update access key: " + String(err), 500);
  }
}
