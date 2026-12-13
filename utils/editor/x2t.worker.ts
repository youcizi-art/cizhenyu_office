/// <reference lib="webworker" />

import { AvsFileType, X2tConvertParams, X2tConvertResult } from "./types";

/**
 * X2T Converter Web Worker
 *
 * This worker handles CPU-intensive document conversion operations
 * off the main thread to prevent UI blocking.
 */

/* eslint-disable no-restricted-globals */

// Base URL for x2t files - hardcoded since blob URL workers can't determine origin
const BASE_URL = self.location.origin + "/x2t-1/";
// const BASE_URL = self.location.origin + "/wasm/x2t/";

let x2t: any = null;
let initPromise: Promise<void> | null = null;

/**
 * Initialize x2t module in Worker context
 */
async function initX2t(): Promise<void> {
  if (x2t) return;
  // self.wasmBinaryFile = BASE_URL + "x2t.wasm";

  const scriptUrl = BASE_URL + "x2t.js";

  // fix .wasm loading
  Object.assign(self, {
    __filename: BASE_URL,
  });

  // Load x2t script in Worker context
  importScripts(scriptUrl);

  x2t = (self as any).Module;

  // Wait for WASM runtime initialization
  await new Promise<void>((resolve) => {
    x2t.onRuntimeInitialized = () => resolve();
  });

  // Create working directories
  try {
    x2t.FS.mkdir("/working");
    x2t.FS.mkdir("/working/media");
    x2t.FS.mkdir("/working/fonts");
    x2t.FS.mkdir("/working/themes");
  } catch (err) {
    // Directories may already exist
    console.error("[x2t.worker] mkdir error:", err);
  }

  console.log("[x2t.worker] Initialized successfully");
}

/**
 * Ensure x2t is initialized before conversion
 */
async function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = initX2t();
  }
  return initPromise;
}

// Auto-initialize on worker creation
ensureInit().catch((err) => {
  console.error("[x2t.worker] Auto-init failed:", err);
});

/**
 * Clean up temporary files after conversion
 */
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

// Message types
interface WorkerMessage {
  id?: number;
  type: "convert";
  payload?: any;
}

/**
 * Handle incoming messages from main thread
 */
self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
  const { id, type, payload } = event.data;

  try {
    switch (type) {
      case "convert": {
        // Ensure x2t is initialized before conversion
        await ensureInit();
        const result = await convert(payload);

        // Use Transferable objects for zero-copy transfer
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
          error: `Unknown message type: ${type}`,
        });
    }
  } catch (error) {
    self.postMessage({
      id,
      type: "error",
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

// Signal that worker is ready
self.postMessage({ type: "ready" });
