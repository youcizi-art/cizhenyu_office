import { OFFICE_KERNEL } from "@/functions/lib/office-kernel";
import { converter } from "./x2t";
import { MockSocket } from "./socket";
import {
  AvsFileType,
  User,
  Participant,
  AscSaveTypes,
  ServerOptions,
} from "./types";
import { emptyDocx, emptyPdf, emptyPptx, emptyXlsx } from "./empty";
import { getDocumentType, getFileExt, resolveOpenFileType } from "./utils";
import { allPlugins, featuredPlugins, getPluginsData } from "./plugins";

function resolveCanvasFormatFrom(fileType: string): number {
  const documentType = getDocumentType(fileType);
  if (documentType === "cell") return AvsFileType.AVS_FILE_CANVAS_SPREADSHEET;
  if (documentType === "slide") return AvsFileType.AVS_FILE_CANVAS_PRESENTATION;
  if (documentType === "pdf") return AvsFileType.AVS_FILE_CANVAS_PDF;
  return AvsFileType.AVS_FILE_CANVAS_WORD;
}

function resolveFormatToFromExt(ext: string): number | undefined {
  switch (ext.toLowerCase()) {
    case "docx":
      return AvsFileType.AVS_FILE_DOCUMENT_DOCX;
    case "doc":
      return AvsFileType.AVS_FILE_DOCUMENT_DOC;
    case "odt":
      return AvsFileType.AVS_FILE_DOCUMENT_ODT;
    case "rtf":
      return AvsFileType.AVS_FILE_DOCUMENT_RTF;
    case "txt":
      return AvsFileType.AVS_FILE_DOCUMENT_TXT;
    case "xlsx":
      return AvsFileType.AVS_FILE_SPREADSHEET_XLSX;
    case "xls":
      return AvsFileType.AVS_FILE_SPREADSHEET_XLS;
    case "csv":
      return AvsFileType.AVS_FILE_SPREADSHEET_CSV;
    case "ods":
      return AvsFileType.AVS_FILE_SPREADSHEET_ODS;
    case "pptx":
      return AvsFileType.AVS_FILE_PRESENTATION_PPTX;
    case "ppt":
      return AvsFileType.AVS_FILE_PRESENTATION_PPT;
    case "odp":
      return AvsFileType.AVS_FILE_PRESENTATION_ODP;
    case "pdf":
      return AvsFileType.AVS_FILE_CROSSPLATFORM_PDF;
    default:
      return undefined;
  }
}

function mergeBuffers(buffers: Uint8Array[]) {
  const totalLength = buffers.reduce((acc, buffer) => acc + buffer.length, 0);
  const mergedBuffer = new Uint8Array(totalLength);
  let offset = 0;
  for (const buffer of buffers) {
    mergedBuffer.set(buffer, offset);
    offset += buffer.length;
  }
  return mergedBuffer;
}

function randomId() {
  return Math.random().toString(36).substring(2, 9);
}

function getUrl(data: Uint8Array, type?: string) {
  const blob = new Blob([data as Uint8Array<ArrayBuffer>], {
    type: type || "application/octet-stream",
  });
  return URL.createObjectURL(blob);
}

export class EditorServer {
  private id = "";
  private socket: MockSocket | null = null;
  private sessionId: string = "session-id";
  private user: User = {
    id: "uid",
    name: "Me",
  };
  private client = {
    buildVersion: OFFICE_KERNEL.buildVersion,
    buildNumber: OFFICE_KERNEL.buildNumber,
  };
  private participants: Participant[] = [];
  private syncChangesIndex = 0;
  private loadPromise: Promise<void> | null = null;

  private file: File | null = null;
  private fileType: string = "docx";
  private title: string = "";
  private fsMap: Map<string, Uint8Array> = new Map();
  private urlsMap: Map<string, string> = new Map();

  private downloadId: string = "";
  private downloadParts: Uint8Array[] = [];

  private options: ServerOptions = {};
  private saveHandler:
    | ((data: { buffer: Uint8Array; title: string; fileType: string }) => Promise<boolean | void>)
    | null = null;
  private saveFailureHandler: ((error: Error) => void) | null = null;
  private forceDownloadNext: boolean = false;

  constructor(options: ServerOptions = {}) {
    this.options = options;
    this.send = this.send.bind(this);
    this.handleConnect = this.handleConnect.bind(this);
    this.handleMessage = this.handleMessage.bind(this);
  }

  setSaveHandler(
    handler:
      | ((data: { buffer: Uint8Array; title: string; fileType: string }) => Promise<boolean | void>)
      | null
  ) {
    this.saveHandler = handler;
  }

  setSaveFailureHandler(handler: ((error: Error) => void) | null) {
    this.saveFailureHandler = handler;
  }

  setForceDownloadNext(force: boolean) {
    this.forceDownloadNext = force;
  }

  getBuffer(): Uint8Array | null {
    return this.fsMap.get("Editor.bin") || null;
  }

  async openBuffer(
    buffer: ArrayBuffer,
    fileName: string,
    fileType?: string
  ) {
    this.title = fileName;
    this.fileType = resolveOpenFileType(fileName, fileType);
    const documentType = getDocumentType(this.fileType);
    this.id = randomId();
    this.loadPromise = this.loadDocument(buffer, this.fileType);

    return {
      id: this.id,
      documentType,
    };
  }

  async open(
    file: File,
    { fileType, fileName }: { fileType?: string; fileName?: string } = {},
  ) {
    const title = fileName || file.name;
    this.fileType = resolveOpenFileType(title, fileType || getFileExt(file.name));
    const documentType = getDocumentType(this.fileType);
    this.id = randomId();
    this.file = file;
    this.title = title;
    const buffer = await file.arrayBuffer();
    this.loadPromise = this.loadDocument(buffer, this.fileType);

    return {
      id: this.id,
      documentType,
    };
  }

  openNew(fileType?: string) {
    this.fileType = fileType || "docx";
    // TODO: should generate new id?
    this.id = this.id || randomId();
    this.title = "New Document";
    const documentType = getDocumentType(this.fileType);

    let binData: Uint8Array | null = null;

    switch (documentType) {
      case "word":
        binData = Uint8Array.from(emptyDocx, (v) => v.charCodeAt(0));
        break;
      case "cell":
        binData = Uint8Array.from(emptyXlsx, (v) => v.charCodeAt(0));
        break;
      case "slide":
        binData = Uint8Array.from(emptyPptx, (v) => v.charCodeAt(0));
        break;
      case "pdf":
        binData = Uint8Array.from(emptyPdf, (v) => v.charCodeAt(0));
        break;
    }

    if (!binData) {
      throw new Error("Failed to create new document");
    }

    this.fsMap.set("Editor.bin", binData);
    this.urlsMap.set("Editor.bin", getUrl(binData));

    return {
      id: this.id,
      documentType: documentType,
    };
  }

  async openUrl(
    url: string,
    {
      fileType,
      fileName,
      loader = (url: string) => fetch(url).then((res) => res.arrayBuffer()),
    }: {
      fileType?: string;
      fileName?: string;
      loader?: (url: string) => Promise<ArrayBuffer>;
    } = {},
  ) {
    const title = fileName || decodeURIComponent(url.split("/").pop() || "Document")
    this.fileType = resolveOpenFileType(title, fileType);
    const documentType = getDocumentType(this.fileType);
    this.id = randomId();
    this.title = title;
    this.loadPromise = this.loadDocument(() => loader(url), this.fileType);

    return {
      id: this.id,
      documentType,
    };
  }

  getDocument() {
    if (!this.id) {
      this.openNew();
    }

    return {
      fileType: this.fileType,
      key: this.id,
      title: this.title,
      url: "/" + this.id,
    };
  }

  getUser() {
    return this.user;
  }

  private async loadDocument(
    buffer: ArrayBuffer | (() => Promise<ArrayBuffer>),
    fileType: string,
  ) {
    if (typeof buffer == "function") {
      buffer = await buffer();
    }

    let output: Uint8Array | null = null;
    let media: { [key: string]: Uint8Array } = {};

    if (fileType == "pdf") {
      output = new Uint8Array(buffer);
    } else {
      const result = await converter.convert({
        data: buffer,
        fileFrom: "doc." + fileType,
        fileTo: "Editor.bin",
      });
      output = result.output;
      media = result.media;
    }

    if (!output) {
      throw new Error("Failed to convert file");
    }

    if (this.urlsMap.size > 0) {
      this.urlsMap.forEach((url) => URL.revokeObjectURL(url));
    }
    this.fsMap.set("Editor.bin", output);
    this.urlsMap.set("Editor.bin", getUrl(output));
    for (const name in media) {
      this.addMedia(name, media[name]);
    }
  }

  private addMedia(name: string, data: Uint8Array) {
    const pathname = "media/" + name;
    const url = getUrl(data);
    this.fsMap.set(pathname, data);
    this.urlsMap.set(pathname, url);
    return url;
  }

  setClient(info: Partial<typeof this.client>) {
    this.client = {
      ...this.client,
      ...info,
    };
  }

  handleConnect({ socket }: { socket: MockSocket }) {
    console.log("connect: ", socket);

    this.socket = socket;
    const { send, sessionId, client } = this;

    this.participants = [
      {
        connectionId: this.sessionId,
        encrypted: false,
        id: this.user.id,
        idOriginal: this.user.id,
        indexUser: 1,
        isCloseCoAuthoring: false,
        isLiveViewer: false,
        username: this.user.name,
        view: false,
      },
    ];

    socket.server.on("message", this.handleMessage);

    send({
      maxPayload: 100000000,
      pingInterval: 25000,
      pingTimeout: 20000,
      sid: sessionId,
      upgrades: [],
    });

    send({
      type: "license",
      license: {
        type: 3,
        buildNumber: client.buildNumber,
        buildVersion: client.buildVersion,
        light: false,
        mode: 0,
        rights: 1,
        protectionSupport: true,
        isAnonymousSupport: true,
        liveViewerSupport: true,
        branding: false,
        customization: true,
        advancedApi: false,
      },
    });
  }

  handleDisconnect({ socket }: { socket: MockSocket }) {
    console.log("disconnect: ", socket);
    this.socket = null;
  }

  send(...msg: unknown[]) {
    if (!this.socket) {
      console.error("Socket is not connected");
      return;
    }
    console.log("[ws] >> ", ...msg);
    this.socket.server.emit("message", ...msg);
  }

  async handleMessage(msg: Record<string, string>, ...args: unknown[]) {
    console.log("[ws] << ", msg, args);

    const { send, sessionId, participants, user, client } = this;
    const type =
      typeof msg === "object" && msg && "type" in msg ? msg.type : null;
    switch (type) {
      case "auth":
        const changes: unknown[] = [];
        send({
          type: "authChanges",
          changes: changes,
        });
        send({
          type: "auth",
          result: 1,
          sessionId: sessionId,
          participants: participants,
          locks: [],
          //   changes: changes,
          //   changesIndex: 0,
          indexUser: 1,
          buildVersion: client.buildVersion || OFFICE_KERNEL.buildVersion,
          buildNumber: client.buildNumber || OFFICE_KERNEL.buildNumber,
          licenseType: 3,
          editorType: 2,
          mode: "edit",
          permissions: {
            comment: true,
            chat: true,
            download: true,
            edit: true,
            fillForms: false,
            modifyFilter: true,
            protect: true,
            print: true,
            review: false,
            copy: true,
          },
        });

        try {
          if (this.loadPromise) {
            await this.loadPromise;
          }
          send({
            type: "documentOpen",
            data: {
              type: "open",
              status: "ok",
              data: {
                ...Object.fromEntries(this.urlsMap),
              },
            },
          });
        } catch (err) {
          console.error(err);
          // TODO: send error message
          send({
            type: "documentOpen",
            data: {
              type: "open",
              status: "ok",
              data: {
                "Editor.bin": "",
              },
            },
          });
        }
        break;
      case "isSaveLock":
        send({
          type: "saveLock",
          saveLock: false,
        });
        break;
      case "saveChanges":
        send({
          type: "unSaveLock",
          index: -1,
          syncChangesIndex: ++this.syncChangesIndex,
          time: +new Date(),
        });
        break;
      case "getLock":
        send({
          type: "getLock",
          locks: {
            [msg.block]: {
              time: +new Date(),
              user: user?.id,
              block: msg.block,
            },
          },
        });
        send({
          type: "releaseLock",
          locks: {
            [msg.block]: {
              time: +new Date(),
              user: user?.id,
              block: msg.block,
            },
          },
        });
        break;
    }
  }

  async handleRequest(req: Request) {
    const u = new URL(req.url);

    const { id: key, send } = this;
    // console.log("[msg] server: ", u, key);

    // Match /downloadas/{key} even if OnlyOffice key drifts slightly; prefer exact key.
    if (u.pathname.includes("/downloadas/")) {
      const pathKey = u.pathname.split("/downloadas/").pop()?.split("/")[0] || "";
      if (pathKey && key && pathKey !== key) {
        console.warn("downloadas key mismatch:", { pathKey, serverKey: key });
      }

      const cmd = JSON.parse(u.searchParams.get("cmd") || "{}");
      const buffer = await req.arrayBuffer();

      console.log("downloadAs -> ", cmd, buffer);

      const titleExt = getFileExt(String(cmd.title || this.title || ""));
      const outExt = (titleExt || this.fileType || "docx").toLowerCase();
      const fileTo = `doc.${outExt}`;
      let formatTo = cmd.outputformat;
      if (!formatTo && outExt === "pdf") {
        formatTo = AvsFileType.AVS_FILE_CROSSPLATFORM_PDF;
      }

      const download = async () => {
        const input = mergeBuffers(this.downloadParts);
        let fileFrom = "from.bin";
        if (cmd.format == "pdf") {
          fileFrom = "from.pdf";
        }

        // Editor.bin → OOXML requires an explicit canvas formatFrom.
        // Without it, x2t v10 often returns empty output or hangs.
        let resolvedFormatTo =
          typeof formatTo === "number" ? formatTo : resolveFormatToFromExt(outExt);
        if (!resolvedFormatTo && outExt === "pdf") {
          resolvedFormatTo = AvsFileType.AVS_FILE_CROSSPLATFORM_PDF;
        }
        const formatFrom =
          fileFrom === "from.bin"
            ? resolveCanvasFormatFrom(this.fileType || outExt)
            : undefined;

        // Only pass embedded media; Editor.bin itself is the convert input body.
        const media = Object.fromEntries(
          [...this.fsMap.entries()].filter(([mediaKey]) =>
            mediaKey.startsWith("media/"),
          ),
        );

        try {
          // Copy into a tight ArrayBuffer — transferring input.buffer can include
          // unrelated bytes when Uint8Array is a view into a larger buffer.
          const data = input.slice().buffer as ArrayBuffer;
          let { output } = await converter.convert({
            data,
            fileFrom,
            fileTo,
            formatFrom,
            formatTo: resolvedFormatTo,
            media,
          });
          if (!output && cmd.format == "pdf") {
            output = input;
          }
          if (!output) {
            const err = new Error("Conversion failed");
            console.error(err);
            this.forceDownloadNext = false;
            this.saveFailureHandler?.(
              err instanceof Error ? err : new Error(String(err)),
            );
            return { status: "error" };
          }
          const outputBuffer = new Uint8Array(output);

          // Prefer cloud save unless the user explicitly requested local download.
          if (!this.forceDownloadNext && this.saveHandler) {
            const handled = await this.saveHandler({
              buffer: outputBuffer,
              title: cmd.title || this.title || "document." + this.fileType,
              fileType: this.fileType,
            });
            if (handled !== false) {
              return { status: "ok" };
            }
          }

          this.forceDownloadNext = false;

          const blob = new Blob([outputBuffer]);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = cmd.title || "document." + this.fileType;
          a.click();
          URL.revokeObjectURL(url);

          return { status: "ok" };
        } catch (e) {
          const err = e instanceof Error ? e : new Error(String(e));
          console.error("downloadAs convert error:", err);
          this.forceDownloadNext = false;
          this.saveFailureHandler?.(
            err instanceof Error ? err : new Error(String(err)),
          );
          return { status: "error" };
        }
      };

      let result = {
        status: "ok",
      };

      switch (cmd.savetype) {
        case AscSaveTypes.PartStart:
          this.downloadId = "_" + Math.round(Math.random() * 1000);
          this.downloadParts = [new Uint8Array(buffer)];
          break;
        case AscSaveTypes.Part:
          this.downloadParts.push(new Uint8Array(buffer));
          break;
        case AscSaveTypes.Complete:
          this.downloadParts.push(new Uint8Array(buffer));
          result = await download();
          this.downloadParts = [];
          break;
        case AscSaveTypes.CompleteAll:
          this.downloadId = "_" + Math.round(Math.random() * 1000);
          this.downloadParts = [new Uint8Array(buffer)];
          result = await download();
          this.downloadParts = [];
          break;
      }

      setTimeout(() => {
        send({
          type: "documentOpen",
          data: {
            type: "save",
            // status: "ok",
            status: result.status,
            data: "data:,",
            filetype: "pptx",
          },
        });
      }, 100);

      return Response.json({
        status: result.status,
        type: "save",
        data: this.downloadId,
      });
    }

    if (u.pathname.endsWith("/upload/" + key)) {
      const buffer = await req.arrayBuffer();
      const data = new Uint8Array(buffer);
      const filename = Date.now() + ".png";
      const pathname = "media/" + filename;
      const url = this.addMedia(filename, data);
      return Response.json({ [pathname]: url });
    }

    if (u.pathname.includes("/downloadfile/")) {
      const data = this.fsMap.get("Editor.bin") || new Uint8Array();
      return new Response(data.buffer as ArrayBuffer, {
        headers: {
          "Content-Type": "application/octet-stream",
        },
      });
    }

    if (u.pathname == "/plugins.json" || u.pathname.endsWith("/plugins.json")) {
      const state = this.options.getState?.();
      if (state?.plugins == "none") {
        return Response.json({ url: "", pluginsData: [], autostart: [] });
      }
      if (state?.plugins == "all") {
        return Response.json(getPluginsData(allPlugins));
      }
      // featured/all both depend on pluginsBase; empty base → no external CDN plugins
      return Response.json(getPluginsData(featuredPlugins));
    }

    return null;
  }
}
