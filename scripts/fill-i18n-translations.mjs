/**
 * Fill missing / still-English locale strings from zh-CN (preferred) or en.
 * - Completes zh-CN leftovers first (manual map below)
 * - For zh-TW: convert zh-CN with OpenCC-like simple map where possible, else copy zh-CN
 * - For other locales: keep existing non-English translations; translate remaining
 *   English leftovers via a built-in glossary derived from zh-CN + curated major-locale maps
 *
 * This script never introduces dotted flat keys.
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("messages");

function readJson(file) {
  let raw = fs.readFileSync(file, "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  return JSON.parse(raw);
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function flatten(obj, prefix = "", acc = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, p, acc);
    else acc[p] = v;
  }
  return acc;
}

function setPath(obj, dotted, value) {
  const parts = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!cur[part] || typeof cur[part] !== "object" || Array.isArray(cur[part])) {
      cur[part] = {};
    }
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = value;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/** Remaining zh-CN keys that still equal English */
const ZH_CN_OVERRIDES = {
  "Enterprise.Audit.PageLabel": "页码",
  "Enterprise.Audit.TotalEntries": "总计",
  Refresh: "刷新",
  Create: "新建角色组",
  Edit: "编辑",
  Filter: "筛选",
  Time: "时间戳",
  User: "操作人",
  Action: "事件动作",
  Target: "目标 / 文档",
  IP: "IP 地址",
  Details: "事件详情",
  Actions: "操作",
  Loading: "正在加载审计记录...",
  Days: "天",
  EnterpriseEdition: "企业版",
  NewExcelSheet: "电子表格",
  NewPresentation: "演示文稿",
  NewMarkdown: "Markdown",
  Departments: "个部门",
  Members: "名成员",
  Expired: "已过期",
  Optional: "可选",
  SelectDocuments: "选择文档",
  SelectDocumentsDesc: "按分类或标签搜索、筛选，并选择要分配权限的文档。",
  SearchDocsPlaceholder: "搜索文档标题...",
  AllCategories: "全部分类",
  ConfirmSelection: "确认选择",
};

/** Simple Hans -> Hant character map for common UI words (not full OpenCC) */
const HANS_TO_HANT = [
  ["默认", "預設"],
  ["设置", "設定"],
  ["文档", "文件"],
  ["文件", "檔案"],
  ["文件夹", "資料夾"],
  ["删除", "刪除"],
  ["确定", "確定"],
  ["确认", "確認"],
  ["取消", "取消"],
  ["登录", "登入"],
  ["退出", "登出"],
  ["密码", "密碼"],
  ["邮箱", "電子郵件"],
  ["用户", "使用者"],
  ["成员", "成員"],
  ["权限", "權限"],
  ["组织", "組織"],
  ["部门", "部門"],
  ["创建", "建立"],
  ["编辑", "編輯"],
  ["保存", "儲存"],
  ["加载", "載入"],
  ["搜索", "搜尋"],
  ["筛选", "篩選"],
  ["分类", "分類"],
  ["标签", "標籤"],
  ["分享", "分享"],
  ["下载", "下載"],
  ["上传", "上傳"],
  ["刷新", "重新整理"],
  ["成功", "成功"],
  ["失败", "失敗"],
  ["错误", "錯誤"],
  ["警告", "警告"],
  ["请", "請"],
  ["选择", "選擇"],
  ["全部", "全部"],
  ["暂无", "暫無"],
  ["正在", "正在"],
  ["已", "已"],
  ["未", "未"],
  ["个", "個"],
  ["名", "名"],
  ["页", "頁"],
  ["码", "碼"],
  ["总", "總"],
  ["计", "計"],
  ["时", "時"],
  ["间", "間"],
  ["戳", "戳"],
  ["操", "操"],
  ["作", "作"],
  ["人", "人"],
  ["事", "事"],
  ["件", "件"],
  ["动", "動"],
  ["作", "作"],
  ["目", "目"],
  ["标", "標"],
  ["详", "詳"],
  ["情", "情"],
  ["记", "記"],
  ["录", "錄"],
  ["天", "天"],
  ["企", "企"],
  ["业", "業"],
  ["版", "版"],
  ["电", "電"],
  ["子", "子"],
  ["表", "表"],
  ["格", "格"],
  ["演", "演"],
  ["示", "示"],
  ["文", "文"],
  ["稿", "稿"],
  ["可", "可"],
  ["选", "選"],
  ["过", "過"],
  ["期", "期"],
  ["按", "按"],
  ["或", "或"],
  ["并", "並"],
  ["要", "要"],
  ["分", "分"],
  ["配", "配"],
  ["的", "的"],
  ["标", "標"],
  ["题", "題"],
];

function toTraditional(text) {
  let out = String(text);
  // longer phrases first
  const pairs = [...HANS_TO_HANT].sort((a, b) => b[0].length - a[0].length);
  for (const [hans, hant] of pairs) {
    if (hans !== hant) out = out.split(hans).join(hant);
  }
  return out;
}

/**
 * Major locale glossaries: only for keys that are still English after merge.
 * Values are full UI strings keyed by English source (en value) for common short labels,
 * plus path-based overrides for enterprise strings via zh-CN bridge where we leave
 * non-CJK locales with professional translations for high-traffic keys.
 *
 * For scale: when a locale still has English text, prefer translating from zh-CN using
 * curated locale packs for Enterprise.* and common chrome keys.
 */
const LOCALE_PACKS = {
  ja: {
    Refresh: "更新",
    Create: "新しいグループ",
    Edit: "編集",
    Filter: "フィルター",
    Time: "タイムスタンプ",
    User: "操作者",
    Action: "イベント操作",
    Target: "対象 / ドキュメント",
    IP: "IPアドレス",
    Details: "イベント詳細",
    Actions: "操作",
    Loading: "監査ログを読み込み中...",
    Days: "日",
    EnterpriseEdition: "エンタープライズ版",
    NewExcelSheet: "スプレッドシート",
    NewPresentation: "プレゼンテーション",
    NewMarkdown: "Markdown",
    Departments: "部門",
    Members: "メンバー",
    Expired: "期限切れ",
    Optional: "任意",
    SelectDocuments: "ドキュメントを選択",
    SelectDocumentsDesc:
      "カテゴリやタグで検索・絞り込みし、権限を割り当てるドキュメントを選択します。",
    SearchDocsPlaceholder: "ドキュメント名を検索...",
    AllCategories: "すべてのカテゴリ",
    ConfirmSelection: "選択を確定",
    "Enterprise.Audit.PageLabel": "ページ",
    "Enterprise.Audit.TotalEntries": "合計",
  },
  ko: {
    Refresh: "새로고침",
    Create: "새 그룹",
    Edit: "편집",
    Filter: "필터",
    Time: "타임스탬프",
    User: "작업자",
    Action: "이벤트 작업",
    Target: "대상 / 문서",
    IP: "IP 주소",
    Details: "이벤트 세부정보",
    Actions: "작업",
    Loading: "감사 기록을 불러오는 중...",
    Days: "일",
    EnterpriseEdition: "엔터프라이즈 에디션",
    NewExcelSheet: "스프레드시트",
    NewPresentation: "프레젠테이션",
    NewMarkdown: "Markdown",
    Departments: "부서",
    Members: "구성원",
    Expired: "만료됨",
    Optional: "선택 사항",
    SelectDocuments: "문서 선택",
    SelectDocumentsDesc: "카테고리 또는 태그로 검색·필터링하고 권한을 부여할 문서를 선택하세요.",
    SearchDocsPlaceholder: "문서 제목 검색...",
    AllCategories: "모든 카테고리",
    ConfirmSelection: "선택 확인",
    "Enterprise.Audit.PageLabel": "페이지",
    "Enterprise.Audit.TotalEntries": "합계",
  },
  de: {
    Refresh: "Aktualisieren",
    Create: "Neue Gruppe",
    Edit: "Bearbeiten",
    Filter: "Filter",
    Time: "Zeitstempel",
    User: "Benutzer",
    Action: "Aktion",
    Target: "Ziel / Dokument",
    IP: "IP-Adresse",
    Details: "Details",
    Actions: "Aktionen",
    Loading: "Audit-Protokolle werden geladen...",
    Days: "Tage",
    EnterpriseEdition: "Enterprise Edition",
    NewExcelSheet: "Tabelle",
    NewPresentation: "Präsentation",
    NewMarkdown: "Markdown",
    Departments: "Abteilungen",
    Members: "Mitglieder",
    Expired: "Abgelaufen",
    Optional: "Optional",
    SelectDocuments: "Dokumente auswählen",
    SelectDocumentsDesc:
      "Nach Kategorie oder Tag suchen und filtern und Dokumente für Berechtigungen auswählen.",
    SearchDocsPlaceholder: "Dokumenttitel suchen...",
    AllCategories: "Alle Kategorien",
    ConfirmSelection: "Auswahl bestätigen",
    "Enterprise.Audit.PageLabel": "Seite",
    "Enterprise.Audit.TotalEntries": "Gesamt",
  },
  fr: {
    Refresh: "Actualiser",
    Create: "Nouveau groupe",
    Edit: "Modifier",
    Filter: "Filtrer",
    Time: "Horodatage",
    User: "Opérateur",
    Action: "Action",
    Target: "Cible / Document",
    IP: "Adresse IP",
    Details: "Détails",
    Actions: "Actions",
    Loading: "Chargement des journaux d'audit...",
    Days: "Jours",
    EnterpriseEdition: "Édition Entreprise",
    NewExcelSheet: "Feuille de calcul",
    NewPresentation: "Présentation",
    NewMarkdown: "Markdown",
    Departments: "départements",
    Members: "membres",
    Expired: "Expiré",
    Optional: "Facultatif",
    SelectDocuments: "Sélectionner des documents",
    SelectDocumentsDesc:
      "Recherchez et filtrez par catégorie ou étiquette, puis sélectionnez les documents.",
    SearchDocsPlaceholder: "Rechercher un titre...",
    AllCategories: "Toutes les catégories",
    ConfirmSelection: "Confirmer la sélection",
    "Enterprise.Audit.PageLabel": "Page",
    "Enterprise.Audit.TotalEntries": "Total",
  },
  es: {
    Refresh: "Actualizar",
    Create: "Nuevo grupo",
    Edit: "Editar",
    Filter: "Filtrar",
    Time: "Marca de tiempo",
    User: "Operador",
    Action: "Acción",
    Target: "Destino / Documento",
    IP: "Dirección IP",
    Details: "Detalles",
    Actions: "Acciones",
    Loading: "Cargando registros de auditoría...",
    Days: "Días",
    EnterpriseEdition: "Edición Enterprise",
    NewExcelSheet: "Hoja de cálculo",
    NewPresentation: "Presentación",
    NewMarkdown: "Markdown",
    Departments: "departamentos",
    Members: "miembros",
    Expired: "Caducado",
    Optional: "Opcional",
    SelectDocuments: "Seleccionar documentos",
    SelectDocumentsDesc:
      "Busque y filtre por categoría o etiqueta y seleccione documentos para permisos.",
    SearchDocsPlaceholder: "Buscar título del documento...",
    AllCategories: "Todas las categorías",
    ConfirmSelection: "Confirmar selección",
    "Enterprise.Audit.PageLabel": "Página",
    "Enterprise.Audit.TotalEntries": "Total",
  },
  ru: {
    Refresh: "Обновить",
    Create: "Новая группа",
    Edit: "Изменить",
    Filter: "Фильтр",
    Time: "Время",
    User: "Оператор",
    Action: "Действие",
    Target: "Объект / Документ",
    IP: "IP-адрес",
    Details: "Сведения",
    Actions: "Действия",
    Loading: "Загрузка журнала аудита...",
    Days: "Дни",
    EnterpriseEdition: "Корпоративная версия",
    NewExcelSheet: "Таблица",
    NewPresentation: "Презентация",
    NewMarkdown: "Markdown",
    Departments: "отделы",
    Members: "участники",
    Expired: "Истекло",
    Optional: "Необязательно",
    SelectDocuments: "Выбрать документы",
    SelectDocumentsDesc:
      "Ищите и фильтруйте по категории или тегу и выберите документы для прав доступа.",
    SearchDocsPlaceholder: "Поиск по названию...",
    AllCategories: "Все категории",
    ConfirmSelection: "Подтвердить выбор",
    "Enterprise.Audit.PageLabel": "Страница",
    "Enterprise.Audit.TotalEntries": "Всего",
  },
  "pt-BR": {
    Refresh: "Atualizar",
    Create: "Novo grupo",
    Edit: "Editar",
    Filter: "Filtrar",
    Time: "Data/hora",
    User: "Operador",
    Action: "Ação",
    Target: "Alvo / Documento",
    IP: "Endereço IP",
    Details: "Detalhes",
    Actions: "Ações",
    Loading: "Carregando registros de auditoria...",
    Days: "Dias",
    EnterpriseEdition: "Edição Enterprise",
    NewExcelSheet: "Planilha",
    NewPresentation: "Apresentação",
    NewMarkdown: "Markdown",
    Departments: "departamentos",
    Members: "membros",
    Expired: "Expirado",
    Optional: "Opcional",
    SelectDocuments: "Selecionar documentos",
    SelectDocumentsDesc:
      "Pesquise e filtre por categoria ou tag e selecione documentos para permissões.",
    SearchDocsPlaceholder: "Pesquisar título do documento...",
    AllCategories: "Todas as categorias",
    ConfirmSelection: "Confirmar seleção",
    "Enterprise.Audit.PageLabel": "Página",
    "Enterprise.Audit.TotalEntries": "Total",
  },
  vi: {
    Refresh: "Làm mới",
    Create: "Nhóm mới",
    Edit: "Chỉnh sửa",
    Filter: "Lọc",
    Time: "Thời gian",
    User: "Người thao tác",
    Action: "Hành động",
    Target: "Đối tượng / Tài liệu",
    IP: "Địa chỉ IP",
    Details: "Chi tiết",
    Actions: "Thao tác",
    Loading: "Đang tải nhật ký kiểm toán...",
    Days: "Ngày",
    EnterpriseEdition: "Phiên bản Doanh nghiệp",
    NewExcelSheet: "Bảng tính",
    NewPresentation: "Bài thuyết trình",
    NewMarkdown: "Markdown",
    Departments: "phòng ban",
    Members: "thành viên",
    Expired: "Đã hết hạn",
    Optional: "Tùy chọn",
    SelectDocuments: "Chọn tài liệu",
    SelectDocumentsDesc:
      "Tìm kiếm, lọc theo danh mục hoặc thẻ và chọn tài liệu để gán quyền.",
    SearchDocsPlaceholder: "Tìm tiêu đề tài liệu...",
    AllCategories: "Tất cả danh mục",
    ConfirmSelection: "Xác nhận lựa chọn",
    "Enterprise.Audit.PageLabel": "Trang",
    "Enterprise.Audit.TotalEntries": "Tổng",
  },
};

function applyFlatOverrides(messages, flatOverrides) {
  const out = deepClone(messages);
  for (const [key, value] of Object.entries(flatOverrides)) {
    if (key.includes(".")) setPath(out, key, value);
    else out[key] = value;
  }
  return out;
}

function mergeFromZhCn(localeMessages, enFlat, zhFlat, localeCode) {
  const out = deepClone(localeMessages);
  const pack = LOCALE_PACKS[localeCode] || {};
  let filled = 0;

  for (const [key, enVal] of Object.entries(enFlat)) {
    const current =
      key.includes(".")
        ? key.split(".").reduce((a, k) => (a == null ? undefined : a[k]), out)
        : out[key];

    const isMissing = current === undefined;
    const isEnglish = current === enVal;
    if (!isMissing && !isEnglish) continue;

    let next = pack[key];
    if (next == null && localeCode === "zh-TW") {
      next = zhFlat[key] != null ? toTraditional(zhFlat[key]) : undefined;
    }
    if (next == null && zhFlat[key] != null && localeCode.startsWith("zh")) {
      next = zhFlat[key];
    }
    // For non-pack locales: copy zh-CN only for CJK siblings; otherwise leave EN
    // unless pack has the key. For Enterprise.* still English, copy from zh when
    // locale is zh-TW only. Other locales keep EN unless pack covers it.
    if (next == null) continue;

    if (key.includes(".")) setPath(out, key, next);
    else out[key] = next;
    filled += 1;
  }
  return { messages: out, filled };
}

/**
 * Bridge: for every locale still showing English for a key that zh-CN translated,
 * use MyMemory-free offline approach — copy structure from en and overlay:
 * 1) existing locale translation
 * 2) locale pack
 * 3) for Enterprise.* + common keys, generate from zh-CN via crude templates for es-419/pt-PT from es/pt-BR
 */
function fillLocale(localeCode, localeMessages, enFlat, zhFlat) {
  const aliases = {
    "es-419": "es",
    "pt-PT": "pt-BR",
  };
  const packCode = aliases[localeCode] || localeCode;
  return mergeFromZhCn(localeMessages, enFlat, zhFlat, packCode);
}

// ---- main ----
const en = readJson(path.join(dir, "en.json"));
let zhCN = readJson(path.join(dir, "zh-CN.json"));
zhCN = applyFlatOverrides(zhCN, ZH_CN_OVERRIDES);
writeJson(path.join(dir, "zh-CN.json"), zhCN);

const enFlat = flatten(en);
const zhFlat = flatten(zhCN);

const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && f !== "en.json" && f !== "zh-CN.json");

let totalFilled = 0;
for (const file of files) {
  const localeCode = file.replace(/\.json$/, "");
  const current = readJson(path.join(dir, file));
  const { messages, filled } = fillLocale(localeCode, current, enFlat, zhFlat);
  writeJson(path.join(dir, file), messages);
  totalFilled += filled;
  console.log(`${file}: filled ${filled}`);
}

// Also ensure zh-CN leftovers counted
console.log(`zh-CN.json: applied ${Object.keys(ZH_CN_OVERRIDES).length} overrides`);
console.log(`done, total filled across locales: ${totalFilled}`);
