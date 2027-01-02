"use client";

import React, { useLayoutEffect, useRef, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAppStore, useResolvedLanguage, useHasHydrated } from "@/store";
import {
  API_JS,
  APP_ROOT,
  getDocumentType,
  PRELOAD_HTML,
} from "@/utils/editor/utils";
import io, { MockSocket } from "@/utils/editor/socket";
import { createFetchProxy } from "@/utils/editor/fetch";
import { createXHRProxy } from "@/utils/editor/xhr";
import { DocEditor } from "@/utils/editor/types";
import {
  fetchDocumentsAndCategories,
  getDocumentContentBlob,
  updateDocumentContent,
  saveNewDocument,
  createCategory,
  Category,
  DocumentType,
} from "@/lib/api";
import { toast } from "sonner";
import { AuthGuard } from "@/components/auth-guard";
import { Toaster } from "@/components/ui/sonner";
import { MarkdownEditor } from "@/components/editor/markdown-editor";
import { CodeEditor } from "@/components/editor/code-editor";
import { CodeCreateExtBar } from "@/components/editor/code-create-ext-bar";
import { defaultCodeContent } from "@/components/editor/code-default-content";
import {
  consumeLocalTextDraft,
  extensionFromFileName,
  getStoredCreateExtension,
  isKnownCodeExtension,
  normalizeCodeExtension,
  setStoredCreateExtension,
} from "@/components/editor/code-file-types";
import { serializeDefaultNoteDocument } from "@/lib/note-document";
import { serializeDefaultTableDocument } from "@/lib/table-document";
import { UnsavedChangesDialog } from "@/components/editor/unsaved-changes-dialog";
import { FirstSaveModal } from "@/components/editor/first-save-modal";
import {
  ArrowLeft,
  Save,
  Download,
  Loader2,
  FileText,
  FileCode2,
  StickyNote,
  Table2,
  Settings2,
} from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { useEnterprise } from "@/components/enterprise/context/enterprise-auth-context";
import { useDocumentLock } from "@/hooks/use-document-lock";
import { DocumentLockBanner } from "@/components/editor/document-lock-banner";
import {
  AdvancedMetaPanel,
  snapshotFromDoc,
  type AdvancedMetaSnapshot,
} from "@/components/editor/advanced-meta-panel";

const NoteEditor = dynamic(
  () => import("@/components/editor/note-editor").then((m) => m.NoteEditor),
  { ssr: false }
);

const TableModule = dynamic(
  () =>
    import("@/components/editor/table/table-module").then((m) => m.TableModule),
  { ssr: false }
);

function isLightweightDocType(type: DocumentType | string | null | undefined): boolean {
  return type === "md" || type === "code" || type === "note" || type === "table";
}

function EditorWorkspace() {
  const t = useExtracted();
  const router = useRouter();
  const server = useAppStore((state) => state.server);
  const language = useResolvedLanguage();
  const theme = useAppStore((state) => state.theme);
  const hasHydrated = useHasHydrated();
  const isDirty = useRef(false);
  const tablePersistApiRef = useRef<{
    flushSave: () => Promise<void>;
    getSerialized: () => string;
  } | null>(null);

  // 企业版用户身份与权限
  const { user: enterpriseUser, isAuthenticated: isEnterpriseAuth } = useEnterprise();
  const canTakeover = Boolean(
    enterpriseUser && (enterpriseUser.role === "owner" || enterpriseUser.role === "admin")
  );

  // 云端文档上下文状态
  const [docId, setDocId] = useState<string | null>(null);
  const activeDocIdRef = useRef<string | null>(null);
  const [docTitle, setDocTitle] = useState<string>("未命名文档");
  const [docType, setDocType] = useState<DocumentType>("docx");
  const [docCategoryId, setDocCategoryId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [advancedMetaOpen, setAdvancedMetaOpen] = useState(false);
  const [advancedMeta, setAdvancedMeta] = useState<AdvancedMetaSnapshot>(() =>
    snapshotFromDoc(null)
  );

  // 独占锁控制 Hook
  const {
    isLockedByMe,
    currentLocker,
    loading: lockLoading,
    takeover: takeoverLock,
    refreshStatus: refreshLockStatus,
  } = useDocumentLock({
    docId,
    docName: docTitle,
    enabled: Boolean(docId && isEnterpriseAuth),
    onLockLost: () => {
      // 锁失效时标记为不可写入
      isDirty.current = false;
    },
  });

  // 如果企业模式下有人持锁且持锁人不是我，则强制处于只读模式
  const isReadOnlyMode = Boolean(
    isEnterpriseAuth && docId && currentLocker && !isLockedByMe
  );

  // Markdown / Code 文本编辑状态
  const [markdownContent, setMarkdownContent] = useState<string>("");
  const [isMdLoading, setIsMdLoading] = useState<boolean>(false);
  const markdownContentRef = useRef<string>("");
  const [createCodeExt, setCreateCodeExt] = useState<string>("txt");
  const [isLocalDraft, setIsLocalDraft] = useState<boolean>(false);

  // 首次保存归类弹窗状态
  const [saveModalOpen, setSaveModalOpen] = useState<boolean>(false);
  const [inputName, setInputName] = useState<string>("");
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const pendingBufferRef = useRef<Uint8Array | null>(null);

  // 未保存退出确认弹窗状态与退出标记
  const [unsavedDialogOpen, setUnsavedDialogOpen] = useState<boolean>(false);
  const pendingExitAfterSaveRef = useRef<boolean>(false);

  // 全局拦截 window.alert 为统一 UI 弹窗 (Sonner Toast)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const originalAlert = window.alert;
    window.alert = (message?: any) => {
      const msg = typeof message === "string" ? message : JSON.stringify(message);
      toast.error(msg, { duration: 4000 });
    };
    return () => {
      window.alert = originalAlert;
    };
  }, []);

  // 触发保存 (支持 OnlyOffice 与 Markdown 统一体验)
  const handleTriggerSave = async () => {
    if (isReadOnlyMode) {
      toast.warning(
        t({
          id: "Enterprise.Lock.SaveBlockedReadOnly",
          message: "Saving is disabled because this document is currently locked by another user.",
        })
      );
      return;
    }

    if (isLightweightDocType(docType)) {
      setIsSaving(true);
      try {
        if (docType === "table" && tablePersistApiRef.current) {
          markdownContentRef.current = tablePersistApiRef.current.getSerialized();
        }

        const text = markdownContentRef.current;
        const encoder = new TextEncoder();
        const buffer = encoder.encode(text);
        const currentDocId = activeDocIdRef.current || docId;

        if (currentDocId) {
          if (docType === "table" && tablePersistApiRef.current) {
            await tablePersistApiRef.current.flushSave();
          } else {
            await updateDocumentContent(currentDocId, buffer.buffer as ArrayBuffer);
          }
          isDirty.current = false;
          toast.success(t({ id: "SavedToR2Success", message: "Successfully saved to Cloudflare R2" }));
          if (pendingExitAfterSaveRef.current) {
            pendingExitAfterSaveRef.current = false;
            router.push("/documents");
          }
        } else {
          // 新建文档首次保存：弹出归档对话框
          pendingBufferRef.current = buffer;
          if (docType === "code") {
            setInputName(
              docTitle ||
                `${t({ id: "UntitledDocument", message: "Untitled Document" })}.${createCodeExt || "txt"}`
            );
          } else {
            setInputName(
              docTitle.replace(/\.[^.]+$/i, "") ||
                t({ id: "UntitledDocument", message: "Untitled Document" })
            );
          }
          try {
            const meta = await fetchDocumentsAndCategories();
            setCategories(meta.categories || []);
          } catch {}
          setSaveModalOpen(true);
        }
      } catch (err) {
        pendingExitAfterSaveRef.current = false;
        toast.error(t({ id: "FirstSaveFailed", message: "Save failed: " }) + String(err));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (window.editor?.downloadAs) {
      setIsSaving(true);
      // Safety net: downloadAs → x2t must finish; never leave the button spinning forever.
      window.setTimeout(() => {
        setIsSaving((saving) => {
          if (!saving) return saving;
          pendingExitAfterSaveRef.current = false;
          toast.error(
            t({
              id: "OfficeSaveTimeout",
              message: "Save timed out. Please try again.",
            }),
          );
          return false;
        });
      }, 130_000);
      window.editor.downloadAs();
    } else {
      pendingExitAfterSaveRef.current = false;
      toast.info(t({ id: "EditorStillLoading", message: "Editor is still loading, please wait..." }));
    }
  };

  // 快捷键拦截 (Ctrl+S / Cmd+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleTriggerSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [docType, docId, docTitle]);

  // 页面关闭前检查未保存修改
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  // 触发本地文件导出
  const handleTriggerDownload = () => {
    if (isLightweightDocType(docType)) {
      if (docType === "table" && tablePersistApiRef.current) {
        markdownContentRef.current = tablePersistApiRef.current.getSerialized();
      }
      const text = markdownContentRef.current;
      const blob = new Blob([text], {
        type:
          docType === "md"
            ? "text/markdown;charset=utf-8"
            : docType === "note"
              ? "application/vnd.cizhenyu.note+json;charset=utf-8"
              : docType === "table"
                ? "application/vnd.cizhenyu.table+json;charset=utf-8"
                : "text/plain;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const fallbackExt =
        docType === "md"
          ? "md"
          : docType === "note"
            ? "note"
            : docType === "table"
              ? "table"
              : "txt";
      a.download = /\.[a-z0-9]+$/i.test(docTitle) ? docTitle : `${docTitle}.${fallbackExt}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(
        docType === "md"
          ? t({ id: "MarkdownDownloaded", message: "Markdown document downloaded to local" })
          : docType === "note"
            ? t({ id: "NoteDownloaded", message: "Smart Note downloaded to local" })
            : docType === "table"
              ? t({ id: "TableDownloaded", message: "Data Table downloaded to local" })
              : t({ id: "CodeDownloaded", message: "Code file downloaded to local" })
      );
      return;
    }

    server.setForceDownloadNext(true);
    if (window.editor?.downloadAs) {
      window.editor.downloadAs();
    }
  };

  // 点击左上角“返回文档库”处理未保存拦截
  const handleBackToDocuments = () => {
    if (isDirty.current) {
      setUnsavedDialogOpen(true);
    } else {
      router.push("/documents");
    }
  };

  // 用户确认“放弃修改并离开”
  const handleDiscardAndExit = () => {
    isDirty.current = false;
    pendingExitAfterSaveRef.current = false;
    setUnsavedDialogOpen(false);
    router.push("/documents");
  };

  // 用户确认“保存并离开”
  const handleSaveAndExit = async () => {
    pendingExitAfterSaveRef.current = true;
    setUnsavedDialogOpen(false);
    await handleTriggerSave();
  };

  // 取消退出继续编辑
  const handleCancelExit = () => {
    pendingExitAfterSaveRef.current = false;
    setUnsavedDialogOpen(false);
  };

  useLayoutEffect(() => {
    if (!hasHydrated) return;

    const apiUrl = APP_ROOT + API_JS;
    const searchParams = new URLSearchParams(window.location.search);
    const paramDocId = searchParams.get("docId");
    if (paramDocId) {
      activeDocIdRef.current = paramDocId;
      setDocId(paramDocId);
    }
    const newDoc = searchParams.get("new");
    const isLocal = searchParams.get("local") === "1";
    const paramExt = searchParams.get("ext");
    const paramLang = searchParams.get("lang");
    const paramTheme = searchParams.get("theme");

    const lang = paramLang || language;
    const uiTheme = paramTheme || theme;

    let editor: DocEditor | null = null;

    MockSocket.on("connect", server.handleConnect);
    MockSocket.on("disconnect", server.handleDisconnect);

    // 绑定服务端的保存拦截处理器
    server.setSaveFailureHandler((err) => {
      pendingExitAfterSaveRef.current = false;
      setIsSaving(false);
      const detail =
        err instanceof Error
          ? err.message || err.name
          : typeof err === "string"
            ? err
            : (() => {
                try {
                  return JSON.stringify(err);
                } catch {
                  return "Unknown conversion error";
                }
              })();
      toast.error(
        t({ id: "OfficeSaveConvertFailed", message: "Failed to convert document for save: " }) +
          detail,
      );
    });
    server.setSaveHandler(async ({ buffer, title, fileType }) => {
      setIsSaving(true);
      try {
        const activeDocId =
          activeDocIdRef.current ||
          new URLSearchParams(window.location.search).get("docId");
        if (activeDocId) {
          // 如果当前是旧版 .doc 格式，保存时升级转换为现代 .docx
          const isLegacyDoc =
            fileType === "doc" ||
            docTitle.toLowerCase().endsWith(".doc") ||
            docType === "doc";

          let newName: string | undefined = undefined;
          if (isLegacyDoc) {
            newName = docTitle.replace(/\.doc$/i, ".docx");
            if (!newName.endsWith(".docx")) {
              newName = `${newName}.docx`;
            }
          }

          // 已存在云端文档：静默保存覆盖 R2
          await updateDocumentContent(activeDocId, buffer.buffer as ArrayBuffer, newName);
          isDirty.current = false;

          if (isLegacyDoc && newName) {
            setDocTitle(newName);
            setDocType("docx");
            toast.success(
              t({
                id: "DocSavedAsDocxSuccess",
                message: "Document upgraded and saved as .docx to Cloudflare R2",
              })
            );
          } else {
            toast.success(
              t({
                id: "SavedToR2Success",
                message: "Successfully saved to Cloudflare R2",
              })
            );
          }

          if (pendingExitAfterSaveRef.current) {
            pendingExitAfterSaveRef.current = false;
            router.push("/documents");
          }
          return true;
        } else {
          // 新建文档首次保存：弹出归档对话框
          pendingBufferRef.current = buffer;
          setInputName(title.replace(/\.[^/.]+$/, "") || t({ id: "UntitledDocument", message: "Untitled Document" }));
          try {
            const meta = await fetchDocumentsAndCategories();
            setCategories(meta.categories || []);
          } catch {}
          setSaveModalOpen(true);
          return true;
        }
      } catch (err) {
        pendingExitAfterSaveRef.current = false;
        toast.error(t({ id: "FirstSaveFailed", message: "Save failed: " }) + String(err));
        return false;
      } finally {
        setIsSaving(false);
      }
    });

    const onAppReady = () => {
      const iframe = document.querySelector<HTMLIFrameElement>(
        'iframe[name="frameEditor"]'
      );
      const win = iframe?.contentWindow as typeof window;
      const iframeDoc = iframe?.contentDocument;
      if (!iframeDoc || !win) {
        throw new Error("Iframe not loaded");
      }

      const xhr = createXHRProxy(win.XMLHttpRequest);
      const fetchProxy = createFetchProxy(win);
      const _Worker = win.Worker;

      xhr.use((request: Request) => server.handleRequest(request));
      fetchProxy.use((request: Request) => server.handleRequest(request));
      Object.assign(win, {
        io: io,
        XMLHttpRequest: xhr,
        fetch: fetchProxy,
        Worker: function (url: string, options?: WorkerOptions) {
          const u = new URL(url, location.origin);
          return new _Worker(
            u.href.replace(u.origin, location.origin),
            options
          );
        },
      });
    };

    const createEditor = () => {
      const doc = server.getDocument();
      const user = server.getUser();
      const documentType = getDocumentType(doc.fileType);

      server.setClient({
        buildVersion: window.DocsAPI!.DocEditor.version(),
      });

      editor = new window.DocsAPI!.DocEditor("placeholder", {
        document: {
          fileType: doc.fileType,
          key: doc.key,
          title: doc.title,
          url: doc.url,
          // OnlyOffice DocsAPI: when fileType is pdf and isForm is omitted, it
          // routes to apps/common (PDF forms shell) which we do not ship — 404.
          // Explicit false forces pdfeditor for regular PDFs.
          ...(documentType === "pdf" ? { isForm: false as const } : {}),
          permissions: {
            edit: doc.fileType !== "pdf",
            chat: false,
            rename: true,
            protect: true,
            review: false,
            print: true,
          },
        },
        documentType: documentType,
        editorConfig: {
          lang: lang,
          coEditing: {
            mode: "fast",
            change: false,
          },
          user: {
            ...user,
          },
          customization: {
            uiTheme: uiTheme,
            features: {
              spellcheck: {
                change: false,
              },
            },
            logo: {
              image: location.origin + "/logo-name_black.svg",
              imageDark: location.origin + "/logo-name_white.svg",
              url: location.origin,
            },
          },
        },
        events: {
          onAppReady: async () => {
            onAppReady();
          },
          onDocumentStateChange: (e: { data: boolean }) => {
            if (e.data) {
              isDirty.current = true;
            }
          },
          onSaveDocument: () => {
            isDirty.current = false;
          },
          onSave: () => {
            isDirty.current = false;
          },
        },
        type: "desktop",
        width: "100%",
        height: "100%",
      });
      Object.assign(window, { editor });
      return editor;
    };

    const loadEditor = () => {
      if (window.DocsAPI && window.DocsAPI.DocEditor) {
        createEditor();
        return;
      }
      let script = document.querySelector<HTMLScriptElement>(
        `script[src="${apiUrl}"]`
      );
      if (!script) {
        script = document.createElement("script");
        script.src = apiUrl;
        document.head.appendChild(script);
      }
      script.onload = () => {
        createEditor();
      };
      script.onerror = (e) => {
        console.error("Failed to load DocsAPI script", e);
        toast.error(t({ id: "LoadDocFailed", message: "Failed to load document: " }) + "DocsAPI");
      };
    };

    const init = async () => {
      // 0. 本地文本/源码草稿（绕过 OnlyOffice）
      if (isLocal && !paramDocId) {
        const draft = consumeLocalTextDraft();
        if (draft) {
          setIsLocalDraft(true);
          setDocType(draft.type);
          setDocTitle(draft.name);
          setMarkdownContent(draft.content);
          markdownContentRef.current = draft.content;
          if (draft.type === "code") {
            setCreateCodeExt(extensionFromFileName(draft.name));
          }
          return;
        }
      }

      // 1. 从云端 R2 打开已有在线文档
      if (paramDocId) {
        try {
          setDocId(paramDocId);
          const metaRes = await fetchDocumentsAndCategories();
          setCategories(metaRes.categories || []);
          const currentMeta = metaRes.documents.find((d) => d.id === paramDocId);
          const name = currentMeta ? currentMeta.name : "在线文档";
          const type = (currentMeta ? currentMeta.type : "docx") as DocumentType;
          setDocTitle(name);
          setDocType(type);
          setDocCategoryId(currentMeta?.categoryId ?? null);
          setAdvancedMeta(snapshotFromDoc(currentMeta || null));

          // 如果是旧版 .doc 文档，提醒用户将自动升级为现代 .docx 格式
          if (type === "doc" || name.toLowerCase().endsWith(".doc")) {
            toast.info(
              t({
                id: "DocConvertedToDocxNotice",
                message:
                  "Legacy .doc format is automatically upgraded to modern .docx for editing and saving.",
              }),
              { duration: 5000 }
            );
          }

          // Markdown / code / note：UTF-8 文本载入轻量编辑器
          if (isLightweightDocType(type)) {
            setIsMdLoading(true);
            const blob = await getDocumentContentBlob(paramDocId);
            const text = await blob.text();
            setMarkdownContent(text);
            markdownContentRef.current = text;
            setIsMdLoading(false);
            return;
          }

          // 其他 Office 格式：通过 OnlyOffice 内存引擎打开
          const blob = await getDocumentContentBlob(paramDocId);
          const arrayBuffer = await blob.arrayBuffer();
          await server.openBuffer(arrayBuffer, name, type);
        } catch (err) {
          toast.error(t({ id: "LoadDocFailed", message: "Failed to load document: " }) + String(err));
        }
      } else if (newDoc) {
        // 2. 新建文档
        const ft = newDoc as DocumentType;
        setDocType(ft);

        const untitledPrefix = t({ id: "UntitledDocument", message: "Untitled Document" });
        if (ft === "md") {
          const defaultMd = "# Markdown\n\nStart writing your document here...\n\n- Supports GFM syntax\n- Press **Ctrl+S** to save to R2 cloud\n- Supports tables, task lists, and code highlighting\n";
          setDocTitle(`${untitledPrefix}.md`);
          setMarkdownContent(defaultMd);
          markdownContentRef.current = defaultMd;
          return;
        }

        if (ft === "note") {
          const defaultNote = serializeDefaultNoteDocument();
          setDocTitle(`${untitledPrefix}.note`);
          setMarkdownContent(defaultNote);
          markdownContentRef.current = defaultNote;
          return;
        }

        if (ft === "table") {
          const defaultTable = serializeDefaultTableDocument();
          setDocTitle(`${untitledPrefix}.table`);
          setMarkdownContent(defaultTable);
          markdownContentRef.current = defaultTable;
          return;
        }

        if (ft === "code") {
          const ext = normalizeCodeExtension(paramExt || getStoredCreateExtension());
          setStoredCreateExtension(ext);
          setCreateCodeExt(ext);
          const defaultCode = defaultCodeContent(ext);
          setDocTitle(`${untitledPrefix}.${ext}`);
          setMarkdownContent(defaultCode);
          markdownContentRef.current = defaultCode;
          return;
        }

        setDocTitle(`${untitledPrefix}.${ft}`);
        server.openNew(ft);
      }

      loadEditor();
    };

    init();

    return () => {
      MockSocket.off("connect", server.handleConnect);
      MockSocket.off("disconnect", server.handleDisconnect);
      server.setSaveHandler(null);
      server.setSaveFailureHandler(null);
      editor?.destroyEditor?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated]);

  // 确认首次保存新建文档
  const handleConfirmFirstSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBufferRef.current) return;
    const cleanName = inputName.trim();
    if (!cleanName) return;

    const finalDocType = docType;
    let fullFileName: string;
    if (finalDocType === "code") {
      if (/\.[a-z0-9]+$/i.test(cleanName)) {
        const ext = extensionFromFileName(cleanName);
        fullFileName = isKnownCodeExtension(ext)
          ? cleanName
          : `${cleanName.replace(/\.[^/.]+$/, "")}.txt`;
        if (!isKnownCodeExtension(ext)) {
          toast.message(
            t({
              id: "CodeEditor.UnknownExtFallback",
              message: "Unknown extension; saved as .txt",
            })
          );
        }
      } else {
        const ext = normalizeCodeExtension(createCodeExt);
        fullFileName = `${cleanName}.${ext}`;
      }
    } else {
      fullFileName = cleanName.endsWith("." + finalDocType)
        ? cleanName
        : `${cleanName}.${finalDocType}`;
    }

    try {
      setIsSaving(true);
      const saveBuffer = pendingBufferRef.current;
      const blob = new Blob([saveBuffer as Uint8Array<ArrayBuffer>]);
      const newDoc = await saveNewDocument({
        file: blob,
        name: fullFileName,
        type: finalDocType,
        categoryId: selectedCatId,
      });

      activeDocIdRef.current = newDoc.id;
      setDocId(newDoc.id);
      setDocTitle(newDoc.name);
      setDocType(finalDocType);
      setDocCategoryId(newDoc.categoryId ?? selectedCatId);
      setSaveModalOpen(false);
      isDirty.current = false;

      // 静默修改当前浏览器 URL 为正式云端文档地址，不触发重刷
      window.history.replaceState(null, "", `/edit?docId=${newDoc.id}`);
      toast.success(t({ id: "SavedToR2Success", message: "Successfully saved to Cloudflare R2" }));

      if (pendingExitAfterSaveRef.current) {
        pendingExitAfterSaveRef.current = false;
        router.push("/documents");
      }
    } catch (err) {
      pendingExitAfterSaveRef.current = false;
      toast.error(t({ id: "FirstSaveFailed", message: "First save failed: " }) + String(err));
    } finally {
      setIsSaving(false);
    }
  };

  // 弹窗中即时新建子分类
  const handleCreateNewCategoryInModal = async (name: string) => {
    try {
      const cat = await createCategory(name, selectedCatId);
      setCategories((prev) => [...prev, cat]);
      setSelectedCatId(cat.id);
      toast.success(t({ id: "CategoryCreated", message: "Category created" }));
    } catch (err) {
      toast.error(t({ id: "CreateCategoryFailed", message: "Failed to create category: " }) + String(err));
      throw err;
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-background text-foreground font-sans">
      {/* 顶部极简状态控制栏 */}
      <header className="h-12 border-b border-border bg-card/80 backdrop-blur-md px-4 flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBackToDocuments}
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-lg hover:bg-muted cursor-pointer"
            title={t({ id: "BackToDocuments", message: "Back to Documents" })}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t({ id: "Documents", message: "Documents" })}</span>
          </button>

          <div className="h-4 w-px bg-border" />

          <div className="flex items-center gap-2">
            {docType === "note" ? (
              <StickyNote className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            ) : docType === "table" ? (
              <Table2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            ) : docType === "md" || docType === "code" ? (
              <FileCode2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            ) : (
              <FileText className="w-4 h-4 text-primary" />
            )}
            <span className="text-xs font-semibold text-foreground truncate max-w-[200px] md:max-w-md">
              {docTitle}
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {t({ id: "R2Sync", message: "R2 Sync" })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* 文档锁状态指示 */}
          {isEnterpriseAuth && docId && (
            <DocumentLockBanner
              isLockedByMe={isLockedByMe}
              currentLocker={currentLocker}
              canTakeover={canTakeover}
              onTakeover={takeoverLock}
              onRefresh={refreshLockStatus}
              loading={lockLoading}
            />
          )}

          {docId && (
            <button
              type="button"
              onClick={() => setAdvancedMetaOpen(true)}
              disabled={isReadOnlyMode}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-1.5 text-[10px] font-medium leading-none text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
              style={{ fontSize: "10px" }}
              title={t({
                id: "AdvancedMetaTitle",
                message: "Advanced metadata",
              })}
            >
              <Settings2 className="h-3 w-3 shrink-0" />
              <span className="hidden lg:inline">
                {t({ id: "AdvancedMetaShort", message: "Meta" })}
              </span>
            </button>
          )}

          <button
            onClick={handleTriggerSave}
            disabled={isSaving || isReadOnlyMode}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] font-medium leading-none shadow-xs transition-all cursor-pointer disabled:opacity-50 ${
              isReadOnlyMode
                ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
            style={{ fontSize: "10px" }}
            title={
              isReadOnlyMode
                ? t({ id: "Enterprise.Lock.ReadOnlyTooltip", message: "Locked by another editor (Read-Only)" })
                : t({ id: "SaveToCloud", message: "Save to Cloud (Ctrl+S)" })
            }
          >
            {isSaving ? (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
            ) : (
              <Save className="h-3 w-3 shrink-0" />
            )}
            <span>
              {isReadOnlyMode
                ? t({ id: "Enterprise.Lock.ReadOnlyBtn", message: "Read Only" })
                : isSaving
                ? t({ id: "Saving", message: "Saving..." })
                : t({ id: "SaveToCloud", message: "Save to Cloud (Ctrl+S)" })}
            </span>
          </button>

          <button
            onClick={handleTriggerDownload}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-1.5 text-[10px] font-medium leading-none text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            style={{ fontSize: "10px" }}
            title={t({ id: "DownloadToLocal", message: "Download to Local" })}
          >
            <Download className="h-3 w-3 shrink-0" />
            <span className="hidden md:inline">{t({ id: "DownloadToLocal", message: "Download to Local" })}</span>
          </button>
        </div>
      </header>

      {/* 当处于他人持锁只读状态时的顶部提示条 */}
      {isReadOnlyMode && currentLocker && (
        <DocumentLockBanner
          isLockedByMe={false}
          currentLocker={currentLocker}
          canTakeover={canTakeover}
          onTakeover={takeoverLock}
          onRefresh={refreshLockStatus}
          loading={lockLoading}
        />
      )}

      {/* 轻量编辑器：md / code / note；其余走 OnlyOffice */}
      {isLightweightDocType(docType) ? (
        <div className="w-full h-[calc(100vh-48px)] relative overflow-hidden bg-background">
          {isMdLoading ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-xs">{t({ id: "LoadingCloudDoc", message: "Loading document from R2..." })}</span>
            </div>
          ) : docType === "code" ? (
            <div className="w-full h-full flex flex-col">
              {!docId && !isLocalDraft && (
                <CodeCreateExtBar
                  currentExt={createCodeExt}
                  onChangeExt={(ext) => {
                    const next = normalizeCodeExtension(ext);
                    setCreateCodeExt(next);
                    const untitledPrefix = t({
                      id: "UntitledDocument",
                      message: "Untitled Document",
                    });
                    const base =
                      docTitle.replace(/\.[^/.]+$/, "") || untitledPrefix;
                    setDocTitle(`${base}.${next}`);
                    const starter = defaultCodeContent(next);
                    setMarkdownContent(starter);
                    markdownContentRef.current = starter;
                    isDirty.current = true;
                    window.history.replaceState(
                      null,
                      "",
                      `/edit?new=code&ext=${encodeURIComponent(next)}`
                    );
                  }}
                />
              )}
              <div className="flex-1 min-h-0">
                <CodeEditor
                  fileName={docTitle || `untitled.${createCodeExt || "txt"}`}
                  initialContent={markdownContent}
                  readOnly={isReadOnlyMode}
                  onChange={(val) => {
                    if (isReadOnlyMode) return;
                    markdownContentRef.current = val;
                    isDirty.current = true;
                  }}
                  onSave={handleTriggerSave}
                />
              </div>
            </div>
          ) : docType === "note" ? (
            <NoteEditor
              key={docId || "new-note"}
              initialContent={markdownContent}
              fileName={docTitle}
              defaultCategoryId={docCategoryId}
              readOnly={isReadOnlyMode}
              onChange={(val) => {
                if (isReadOnlyMode) return;
                markdownContentRef.current = val;
                isDirty.current = true;
              }}
              onSave={handleTriggerSave}
            />
          ) : docType === "table" ? (
            <TableModule
              key={docId || "new-table"}
              initialContent={markdownContent}
              readOnly={isReadOnlyMode}
              persistApiRef={tablePersistApiRef}
              onDirtyChange={(dirty) => {
                isDirty.current = dirty;
              }}
              onPersist={async (serialized) => {
                markdownContentRef.current = serialized;
                const cloudId = activeDocIdRef.current || docId;
                if (!cloudId) {
                  const err = new Error("Pending first save");
                  (err as { code?: string }).code = "PENDING_FIRST_SAVE";
                  throw err;
                }
                const encoder = new TextEncoder();
                const buffer = encoder.encode(serialized);
                await updateDocumentContent(cloudId, buffer.buffer as ArrayBuffer);
              }}
            />
          ) : (
            <MarkdownEditor
              initialContent={markdownContent}
              readOnly={isReadOnlyMode}
              onChange={(val) => {
                if (isReadOnlyMode) return;
                markdownContentRef.current = val;
                isDirty.current = true;
              }}
              onSave={handleTriggerSave}
            />
          )}
        </div>
      ) : (
        <div className="w-full h-[calc(100vh-48px)] relative overflow-hidden">
          <div id="placeholder" className="w-full h-full">
            <iframe
              className="w-0 h-0 hidden"
              src={APP_ROOT + PRELOAD_HTML}
            />
          </div>
        </div>
      )}

      {/* 首次保存归档选择弹窗 (已抽取为独立子组件) */}
      <AdvancedMetaPanel
        open={advancedMetaOpen}
        onOpenChange={setAdvancedMetaOpen}
        docId={docId}
        docType={docType}
        categoryId={docCategoryId}
        disabled={isReadOnlyMode}
        initial={advancedMeta}
        onSaved={(doc) => setAdvancedMeta(snapshotFromDoc(doc))}
      />

      <FirstSaveModal
        open={saveModalOpen}
        isSaving={isSaving}
        inputName={inputName}
        setInputName={setInputName}
        selectedCatId={selectedCatId}
        setSelectedCatId={setSelectedCatId}
        categories={categories}
        onConfirmSave={handleConfirmFirstSave}
        onCreateCategory={handleCreateNewCategoryInModal}
        isCodeFile={docType === "code"}
        onClose={() => {
          setSaveModalOpen(false);
          pendingBufferRef.current = null;
          pendingExitAfterSaveRef.current = false;
        }}
      />

      {/* 未保存修改退出拦截弹窗 (覆盖 Word/Excel/PPT/Markdown) */}
      <UnsavedChangesDialog
        open={unsavedDialogOpen}
        isSaving={isSaving}
        onSaveAndExit={handleSaveAndExit}
        onDiscardAndExit={handleDiscardAndExit}
        onCancel={handleCancelExit}
      />

      <Toaster position="top-center" richColors />
    </div>
  );
}

export default function EditorPage() {
  return (
    <AuthGuard>
      <EditorWorkspace />
    </AuthGuard>
  );
}
