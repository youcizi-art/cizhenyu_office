import { PagesContext } from "../../../../types";
import {
  errorResponse,
  loadMetadata,
  getR2Bucket,
  checkAndCleanExpiredShare,
  SHARE_API_CORS_HEADERS,
  jsonResponse,
} from "../../../../utils";

function corsError(message: string, status: number): Response {
  return jsonResponse({ error: message, success: false }, status, SHARE_API_CORS_HEADERS);
}

function extractShareKey(request: Request): string {
  const url = new URL(request.url);
  return (
    url.searchParams.get("key") ||
    url.searchParams.get("pwd") ||
    request.headers.get("X-Share-Key") ||
    ""
  ).trim();
}

function noteReferencesTable(blocks: unknown, tableId: string): boolean {
  if (!Array.isArray(blocks)) return false;
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as {
      type?: string;
      props?: { tableFileId?: string };
      children?: unknown;
      content?: unknown;
    };
    if (
      block.type === "embeddedTable" &&
      block.props &&
      block.props.tableFileId === tableId
    ) {
      return true;
    }
    if (noteReferencesTable(block.children, tableId)) return true;
    // Some BlockNote table cells nest blocks under content
    if (block.content && typeof block.content === "object") {
      const content = block.content as { rows?: unknown };
      if (Array.isArray(content.rows)) {
        for (const row of content.rows) {
          const cells = (row as { cells?: unknown })?.cells;
          if (!Array.isArray(cells)) continue;
          for (const cell of cells) {
            const cellContent = (cell as { content?: unknown })?.content;
            if (noteReferencesTable(cellContent, tableId)) return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * Public read of an embedded .table referenced by a shared .note.
 * Only allowed when the share token's note JSON contains that tableFileId.
 */
export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: SHARE_API_CORS_HEADERS });
}

export async function onRequestGet(
  context: PagesContext<"token" | "docId">
): Promise<Response> {
  const { env, params, request } = context;
  const token = params.token as string;
  const tableId = (params.docId as string || "").trim();

  if (!token || !tableId) {
    return corsError("Missing share token or document id", 400);
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return corsError("Storage service not ready", 500);
  }

  const metadata = await loadMetadata(env);
  const noteDoc = metadata.documents.find((d) => d.shareToken === token);
  if (!noteDoc) {
    return corsError("Share link does not exist or has expired", 404);
  }

  const isExpired = await checkAndCleanExpiredShare(env, noteDoc, metadata);
  if (isExpired) {
    return corsError("Share link has expired", 410);
  }

  if (noteDoc.type !== "note") {
    return corsError("Embedded table access is only available for shared notes", 400);
  }

  if (noteDoc.sharePassword) {
    const key = extractShareKey(request);
    if (!key || key !== noteDoc.sharePassword) {
      return corsError("Access passcode is incorrect or missing", 403);
    }
  }

  const noteObject = await bucket.get(noteDoc.r2Key);
  if (!noteObject) {
    return corsError("Shared note not found in storage", 404);
  }

  let blocks: unknown = [];
  try {
    const parsed = JSON.parse(await noteObject.text()) as {
      blocks?: unknown;
    };
    blocks = Array.isArray(parsed) ? parsed : parsed.blocks || [];
  } catch {
    return corsError("Shared note payload is invalid", 400);
  }

  if (!noteReferencesTable(blocks, tableId)) {
    return corsError("Embedded table is not referenced by this shared note", 403);
  }

  const tableDoc = metadata.documents.find((d) => d.id === tableId);
  if (!tableDoc || tableDoc.type !== "table") {
    return corsError("Embedded table document not found", 404);
  }

  const tableObject = await bucket.get(tableDoc.r2Key);
  if (!tableObject) {
    return corsError("Embedded table entity not found in storage", 404);
  }

  const text = await tableObject.text();
  return new Response(text, {
    status: 200,
    headers: {
      ...SHARE_API_CORS_HEADERS,
      "Content-Type": "application/vnd.cizhenyu.table+json; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    },
  });
}
