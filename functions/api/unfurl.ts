import { PagesContext } from "../types";
import {
  errorResponse,
  jsonResponse,
  verifyAuth,
} from "../utils";
import { unfurlUrl } from "../lib/unfurl";

/**
 * Authenticated link unfurl for Bookmark blocks (and similar previews).
 * Body: { url: string }
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const isAuth = await verifyAuth(request, env);
  if (!isAuth) {
    return errorResponse("Unauthorized, please log in first", 401);
  }

  if (env.DB) {
    const { getEnterpriseSession } = await import("../lib/rbac");
    const session = await getEnterpriseSession(request, env);
    if (!session) {
      return errorResponse(
        "Unauthorized, please sign in to your enterprise account",
        401
      );
    }
  }

  try {
    const body = (await request.json()) as { url?: string };
    const url = typeof body.url === "string" ? body.url.trim() : "";
    if (!url) {
      return errorResponse("Missing url", 400);
    }

    const result = await unfurlUrl(url);
    return jsonResponse({ success: true, ...result });
  } catch (err) {
    const message = String(err).replace(/^Error:\s*/, "");
    const status =
      /not allowed|Invalid URL|Only http/i.test(message) ? 400 : 502;
    return errorResponse(message || "Failed to unfurl URL", status);
  }
}
