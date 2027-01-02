/// <reference lib="webworker" />

import { decompress as brotliDecompress } from "brotli/decompress";
import { AvsFileType, X2tConvertParams, X2tConvertResult } from "./types";

/**
 * X2T Converter Web Worker
 *
 * Cloudflare Pages + Content-Encoding: br is unsafe here: when the browser
 * sends Accept-Encoding: gzip/br, CF may re-wrap the already-brotli on-disk
 * file (or emit Content-Encoding: "br, br"). The bytes reaching the worker
 * then start with cf ff ff 7f and WebAssembly.instantiate fails.
 *
 * Portable approach (all browsers):
 * - Keep brotli on disk (<25 MiB CF limit)
 * - Do NOT set Content-Encoding in _headers
 * - Fetch bytes, brotli-decompress in-worker with brotli/decompress,
 *   then instantiateWasm / importScripts via blob URL
 */

/* eslint-disable no-restricted-globals */

let BASE_URL = `${self.location.origin}/x2t-5/`;

let x2t: any = null;
let initPromise: Promise<void> | null = null;

function isWasmMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x73 &&
    bytes[3] === 0x6d
  );
}

function looksLikeJavaScript(bytes: Uint8Array): boolean {
  if (bytes.length < 2) return false;
  const head = String.fromCharCode(bytes[0], bytes[1], bytes[2] || 32);
  return (
    head.startsWith("//") ||
    head.startsWith("va") ||
    head.startsWith("(f") ||
    head.startsWith('"u') ||
    head.startsWith("'u")
  );
}

/** Strip one layer of gzip if CF auto-compressed the on-disk brotli blob. */
async function gunzipIfNeeded(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer);
  // gzip magic 1f 8b
  if (bytes.length < 3 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return buffer;
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("gzip-wrapped x2t asset but DecompressionStream missing");
  }
  const stream = new Blob([buffer])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

function ensureBrotliDecoded(
  buffer: ArrayBuffer,
  kind: "wasm" | "js",
): ArrayBuffer {
  const bytes = new Uint8Array(buffer);
  if (kind === "wasm" && isWasmMagic(bytes)) return buffer;
  if (kind === "js" && looksLikeJavaScript(bytes)) return buffer;

  let decoded: Uint8Array;
  try {
    decoded = brotliDecompress(bytes);
  } catch (err) {
    throw new Error(
      `brotli decompress failed for x2t ${kind} (${buffer.byteLength} B, magic ${bytes[0]?.toString(16)} ${bytes[1]?.toString(16)} ${bytes[2]?.toString(16)} ${bytes[3]?.toString(16)}): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
  if (!decoded?.byteLength) {
    throw new Error(`brotli decompress empty for x2t ${kind}`);
  }
  if (kind === "wasm" && !isWasmMagic(decoded)) {
    throw new Error(
      `decoded x2t wasm lacks \\0asm (got ${decoded[0]?.toString(16)} ${decoded[1]?.toString(16)} ${decoded[2]?.toString(16)} ${decoded[3]?.toString(16)})`,
    );
  }
  return decoded.slice().buffer;
}

async function fetchDecoded(
  url: string,
  kind: "wasm" | "js",
): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "omit", cache: "force-cache" });
  } catch (err) {
    try {
      res = await fetch(url, { credentials: "same-origin", cache: "no-cache" });
    } catch (err2) {
      throw new Error(
        `Failed to fetch ${url}: ${
          err2 instanceof Error ? err2.message : String(err2)
        }`,
      );
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  const raw = await res.arrayBuffer();
  const ungzipped = await gunzipIfNeeded(raw);
  return ensureBrotliDecoded(ungzipped, kind);
}

async function initX2t(): Promise<void> {
  if (x2t) return;

  const scriptUrl = `${BASE_URL}x2t.js`;
  const wasmUrl = `${BASE_URL}x2t.wasm`;

  const wasmBinary = await fetchDecoded(wasmUrl, "wasm");
  const jsBinary = await fetchDecoded(scriptUrl, "js");
  const jsBlobUrl = URL.createObjectURL(
    new Blob([jsBinary], { type: "application/javascript" }),
  );

  let markReady = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`x2t wasm init timed out (${wasmUrl})`));
    }, 120_000);
    let settled = false;
    markReady = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve();
    };

    (self as any).Module = {
      wasmBinary,
      locateFile: (path: string) =>
        new URL(String(path).split("/").pop() || path, BASE_URL).href,
      instantiateWasm(
        imports: WebAssembly.Imports,
        successCallback: (
          instance: WebAssembly.Instance,
          module: WebAssembly.Module,
        ) => void,
      ) {
        WebAssembly.instantiate(wasmBinary, imports)
          .then((result) => {
            successCallback(result.instance, result.module);
          })
          .catch((err) => {
            reject(
              err instanceof Error
                ? err
                : new Error(`WebAssembly.instantiate failed: ${String(err)}`),
            );
          });
        return {};
      },
      onRuntimeInitialized: () => markReady(),
    };
  });

  try {
    importScripts(jsBlobUrl);
  } catch (err) {
    throw new Error(
      `Failed to importScripts(${scriptUrl}): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  } finally {
    URL.revokeObjectURL(jsBlobUrl);
  }

  x2t = (self as any).Module;
  if (!x2t) {
    throw new Error("x2t Module missing after importScripts");
  }

  x2t.wasmBinary = wasmBinary;
  x2t.locateFile = (path: string) =>
    new URL(String(path).split("/").pop() || path, BASE_URL).href;
  x2t.instantiateWasm = (
    imports: WebAssembly.Imports,
    successCallback: (
      instance: WebAssembly.Instance,
      module: WebAssembly.Module,
    ) => void,
  ) => {
    WebAssembly.instantiate(wasmBinary, imports).then((result) => {
      successCallback(result.instance, result.module);
    });
    return {};
  };

  if ((x2t as { calledRun?: boolean }).calledRun) {
    markReady();
  }
  await ready;

  try {
    x2t.FS.mkdir("/working");
    x2t.FS.mkdir("/working/media");
    x2t.FS.mkdir("/working/fonts");
    x2t.FS.mkdir("/working/themes");
  } catch (err) {
    console.error("[x2t.worker] mkdir error:", err);
  }

  console.log("[x2t.worker] Initialized successfully", BASE_URL);
}

async function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = initX2t().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

function cleanupFiles(files: string[]): void {
  for (const file of files) {
    try {
      x2t.FS.unlink(file);
    } catch (err) {
      console.error(err);
    }
  }
  cleanMedia();
}

function cleanMedia() {
  try {
    const mediaFiles = x2t.FS.readdir("/working/media/");
    for (const file of mediaFiles) {
      if (file !== "." && file !== "..") {
        x2t.FS.unlink("/working/media/" + file);
      }
    }
  } catch (err) {
    console.error(err);
  }
}

/**
 * Read media files from the working directory
 */
function readMedia(): { [key: string]: Uint8Array<ArrayBuffer> } {
  const media: { [key: string]: Uint8Array<ArrayBuffer> } = {};
  try {
    const files = x2t.FS.readdir("/working/media/");
    for (const file of files) {
      if (file !== "." && file !== "..") {
        const fileData = x2t.FS.readFile("/working/media/" + file, {
          encoding: "binary",
        });
        media[file] = fileData;
      }
    }
  } catch (e) {
    console.error(e);
  }
  return media;
}

const xmlPath = "/working/params.xml";

/** OnlyOffice code page 46 = UTF-8; delimiter 4 = comma */
const CSV_TXT_ENCODING_UTF8 = 46;
const CSV_DELIMITER_COMMA = 4;

function pathExt(path: string): string {
  const base = path.split("/").pop() || path;
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1).toLowerCase() : "";
}

function isCsvSource(path: string, formatFrom?: number): boolean {
  return (
    pathExt(path) === "csv" || formatFrom === AvsFileType.AVS_FILE_SPREADSHEET_CSV
  );
}

function isTxtSource(path: string, formatFrom?: number): boolean {
  return (
    pathExt(path) === "txt" || formatFrom === AvsFileType.AVS_FILE_DOCUMENT_TXT
  );
}

/** Map source extension → Editor.bin canvas format (required by fromSpreadsheet). */
function resolveEditorBinFormatTo(fromExt: string): number | undefined {
  if (
    ["xlsx", "xls", "csv", "ods", "xlsm", "xltx", "xltm", "xlsb", "ots"].includes(
      fromExt,
    )
  ) {
    return AvsFileType.AVS_FILE_CANVAS_SPREADSHEET;
  }
  if (
    [
      "docx",
      "doc",
      "odt",
      "rtf",
      "txt",
      "html",
      "mht",
      "epub",
      "docm",
      "dotx",
      "dotm",
      "oform",
      "docxf",
    ].includes(fromExt)
  ) {
    return AvsFileType.AVS_FILE_CANVAS_WORD;
  }
  if (
    ["pptx", "ppt", "odp", "ppsx", "pptm", "ppsm", "potx", "potm", "otp"].includes(
      fromExt,
    )
  ) {
    return AvsFileType.AVS_FILE_CANVAS_PRESENTATION;
  }
  return undefined;
}

function resolveFormatFrom(fromExt: string, explicit?: number): number | undefined {
  if (explicit != null) return explicit;
  switch (fromExt) {
    case "csv":
      return AvsFileType.AVS_FILE_SPREADSHEET_CSV;
    case "xlsx":
      return AvsFileType.AVS_FILE_SPREADSHEET_XLSX;
    case "xls":
      return AvsFileType.AVS_FILE_SPREADSHEET_XLS;
    case "docx":
      return AvsFileType.AVS_FILE_DOCUMENT_DOCX;
    case "doc":
      return AvsFileType.AVS_FILE_DOCUMENT_DOC;
    case "pptx":
      return AvsFileType.AVS_FILE_PRESENTATION_PPTX;
    case "ppt":
      return AvsFileType.AVS_FILE_PRESENTATION_PPT;
    case "pdf":
      return AvsFileType.AVS_FILE_CROSSPLATFORM_PDF;
    default:
      return undefined;
  }
}

function runX2t(label: string): number {
  let code = -1;
  try {
    code = x2t.ccall("main1", "number", ["string"], [xmlPath]);
  } catch (e) {
    console.error(`[x2t.worker] ccall failed (${label}):`, e);
  }
  if (code !== 0) {
    console.error(`[x2t.worker] main1 exit code (${label}):`, code);
  }
  return code;
}

function writeInputs({
  fileFrom,
  fileTo,
  formatFrom,
  formatTo,
  data,
  media,
}: X2tConvertParams) {
  const params: Record<string, string | number | boolean | undefined> = {
    m_sFileFrom: fileFrom,
    m_sThemeDir: "/working/themes",
    m_sFileTo: fileTo,
    m_nFormatFrom: formatFrom,
    m_nFormatTo: formatTo,
    m_bIsPDFA: formatTo === AvsFileType.AVS_FILE_CROSSPLATFORM_PDFA ? true : undefined,
    // Editor.bin must be raw binary; Document Server always sets this true
    m_bIsNoBase64: true,
    m_sFontDir: "/working/fonts/",
  };

  // CSV/TXT require encoding + delimiter or x2t returns empty / unreadable output
  if (isCsvSource(fileFrom, formatFrom) || isTxtSource(fileFrom, formatFrom)) {
    params.m_nCsvTxtEncoding = CSV_TXT_ENCODING_UTF8;
    params.m_nCsvDelimiter = CSV_DELIMITER_COMMA;
  }

  const content = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .reduce((a, [k, v]) => a + `<${k}>${v}</${k}>\n`, "");

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<TaskQueueDataConvert
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:xsd="http://www.w3.org/2001/XMLSchema"
>
${content}
</TaskQueueDataConvert>`;

  x2t.FS.writeFile(xmlPath, xml);
  if (data) {
    x2t.FS.writeFile(fileFrom, new Uint8Array(data));
  }

  if (media) {
    cleanMedia();
    for (const [key, value] of Object.entries(media)) {
      try {
        x2t.FS.writeFile("/working/" + key, value);
      } catch (err) {
        console.error(key, err);
      }
    }
  }
}

/**
 * Convert document from one format to another
 */
async function convert({
  data,
  fileFrom,
  fileTo,
  formatFrom,
  formatTo,
  media,
  fonts,
  themes,
}: X2tConvertParams): Promise<X2tConvertResult> {
  const fromPath = "/working/" + fileFrom;
  const toPath = "/working/" + fileTo;
  const files = [fromPath, toPath, xmlPath];
  const fromExt = pathExt(fileFrom);
  const toExt = pathExt(fileTo);
  const toIsEditorBin =
    toExt === "bin" || fileTo.replace(/\\/g, "/").endsWith("Editor.bin");

  const resolvedFrom = resolveFormatFrom(fromExt, formatFrom);
  let resolvedTo = formatTo;
  if (resolvedTo == null && toIsEditorBin) {
    // fromSpreadsheet refuses UNKNOWN formatTo — must set canvas bin type
    resolvedTo = resolveEditorBinFormatTo(fromExt);
  }

  // Legacy binary Office / CSV: convert via modern OOXML first when needed.
  // CSV can go direct to canvas bin, but via-xlsx is a safer fallback path.
  const needsDocVia =
    fromExt === "doc" || resolvedFrom === AvsFileType.AVS_FILE_DOCUMENT_DOC;
  const needsXlsVia =
    fromExt === "xls" || resolvedFrom === AvsFileType.AVS_FILE_SPREADSHEET_XLS;
  const needsCsvVia =
    fromExt === "csv" || resolvedFrom === AvsFileType.AVS_FILE_SPREADSHEET_CSV;

  // Always stage the source bytes first
  writeInputs({
    fileFrom: fromPath,
    fileTo: toPath,
    formatFrom: resolvedFrom,
    formatTo: resolvedTo,
    data,
    media,
  });

  let convertFromPath = fromPath;
  let convertFromFormat = resolvedFrom;

  if (needsDocVia || needsXlsVia || needsCsvVia) {
    const viaPath = needsDocVia ? "/working/via.docx" : "/working/via.xlsx";
    const viaFormatTo = needsDocVia
      ? AvsFileType.AVS_FILE_DOCUMENT_DOCX
      : AvsFileType.AVS_FILE_SPREADSHEET_XLSX;

    writeInputs({
      fileFrom: fromPath,
      fileTo: viaPath,
      formatFrom: resolvedFrom,
      formatTo: viaFormatTo,
      data: null as never,
    });
    runX2t(`${fromExt}->${pathExt(viaPath)}`);

    if (x2t.FS.analyzePath(viaPath).exists) {
      convertFromPath = viaPath;
      convertFromFormat = viaFormatTo;
      files.push(viaPath);
    } else {
      console.error(
        "[x2t.worker] Intermediate path missing, falling back to direct convert:",
        viaPath,
      );
    }
  }

  const finalFormatTo =
    toIsEditorBin
      ? resolveEditorBinFormatTo(
          convertFromPath === fromPath
            ? fromExt
            : pathExt(convertFromPath),
        ) ?? resolvedTo
      : resolvedTo;

  writeInputs({
    fileFrom: convertFromPath,
    fileTo: toPath,
    formatFrom: convertFromFormat,
    formatTo: finalFormatTo,
    data: null as never,
  });

  try {
    const pathInfo = x2t.FS.analyzePath(toPath);
    if (pathInfo.exists) {
      x2t.FS.unlink(toPath);
    }
  } catch (err) {}

  runX2t(`${pathExt(convertFromPath)}->${toExt || fileTo}`);

  // Read output file
  let output: Uint8Array<ArrayBuffer> | null = null;
  try {
    const checkPath = x2t.FS.analyzePath(toPath);
    if (checkPath.exists) {
      output = x2t.FS.readFile(toPath);
    } else {
      console.error("[x2t.worker] Output path does not exist:", toPath);
    }
  } catch (e) {
    console.error("[x2t.worker] readFile error:", e);
  }

  // Read media files
  const outputMedia = readMedia();

  // Cleanup temporary files
  setTimeout(() => {
    cleanupFiles(files);
  });

  return { output, media: outputMedia };
}


function serializeWorkerError(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown worker error";
  }
}

type WorkerMessage =
  | { id?: number; type: "convert"; payload: X2tConvertParams }
  | { id?: undefined; type: "init"; payload: { base: string } };

self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
  const { id, type } = event.data;

  if (type === "init") {
    const { base } = event.data.payload;
    if (!initPromise && base) {
      BASE_URL = new URL(base, self.location.origin).href;
      if (!BASE_URL.endsWith("/")) BASE_URL += "/";
    }
    ensureInit().catch((err) => {
      console.error("[x2t.worker] Init failed:", serializeWorkerError(err));
    });
    return;
  }

  try {
    switch (type) {
      case "convert": {
        await ensureInit();
        const result = await convert(event.data.payload);
        const transferables: Transferable[] = [];
        if (result.output) {
          transferables.push(result.output.buffer);
        }
        Object.values(result.media).forEach((m) =>
          transferables.push(m.buffer),
        );
        self.postMessage(
          { id, type: "convert:done", payload: result },
          { transfer: transferables },
        );
        break;
      }
      default:
        self.postMessage({
          id,
          type: "error",
          error: `Unknown message type: ${String(
            (event.data as { type?: string }).type,
          )}`,
        });
    }
  } catch (error) {
    self.postMessage({
      id,
      type: "error",
      error: serializeWorkerError(error),
    });
  }
};

self.postMessage({ type: "ready" });
