import { PagesContext } from "../../types";
import {
  jsonResponse,
  resolveAccessPassword,
  verifyAuthToken,
} from "../../utils";

/**
 * Check current session against the latest resolved access key
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const configuredPassword = await resolveAccessPassword(env);

  if (!configuredPassword) {
    return jsonResponse({
      authenticated: true,
      requiresPassword: false,
    });
  }

  const isValid = await verifyAuthToken(request, configuredPassword);
  return jsonResponse({
    authenticated: isValid,
    requiresPassword: true,
  });
}
