import { Env } from "../../types";
import { OFFICE_KERNEL, isOfficeKernelDir } from "../../lib/office-kernel";
import { serveOfficeFont } from "../../lib/office-fonts";

/**
 * Versioned OnlyOffice font handler: `/{kernel}/fonts/*`
 * Example: `/v9.3.0.24-1/fonts/<id>`
 */
export const onRequestGet = async (context: {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
  params: { kernel?: string; id?: string };
}) => {
  const kernel = context.params.kernel;
  if (!isOfficeKernelDir(kernel)) {
    return new Response("Not found", { status: 404 });
  }

  const url = new URL(context.request.url);
  const fontId = url.pathname.split("/fonts/")[1];
  return serveOfficeFont(context, fontId, kernel || OFFICE_KERNEL.dir);
};
