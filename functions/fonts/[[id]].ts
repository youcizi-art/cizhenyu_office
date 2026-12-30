import { Env } from "../types";
import { OFFICE_KERNEL } from "../lib/office-kernel";
import { serveOfficeFont } from "../lib/office-fonts";

/**
 * OnlyOffice font handler for `/fonts/*`.
 * Prefer the versioned route `/{kernel}/fonts/*` used by the editor assets.
 */
export const onRequestGet = async (context: {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
}) => {
  const url = new URL(context.request.url);
  const fontId = url.pathname.split("/fonts/")[1];
  return serveOfficeFont(context, fontId, OFFICE_KERNEL.dir);
};
