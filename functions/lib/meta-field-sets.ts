/** Unified metadata field-set templates + per-document values + apply rules. */

export type MetaFieldType =
  | "text"
  | "textarea"
  | "radio"
  | "checkbox"
  | "select"
  | "multiSelect"
  | "array";

export interface MetaFieldOption {
  label: string;
  value: string;
}

export interface MetaFieldDef {
  key: string;
  name: string;
  type: MetaFieldType;
  options?: MetaFieldOption[];
  itemFields?: MetaFieldDef[];
}

export interface MetaFieldSetDef {
  /** Top-level API key (e.g. seo, geo, productSpecs) */
  key: string;
  name: string;
  fields: MetaFieldDef[];
  /** Apply to these document types (union with categories). */
  applyToTypes?: string[];
  /** Apply to these categories; parent includes all descendants. */
  applyToCategoryIds?: string[];
}

/** Document types that open an editor and can carry API metadata. */
export const META_APPLY_DOCUMENT_TYPES = [
  "docx",
  "doc",
  "xlsx",
  "xls",
  "csv",
  "pptx",
  "ppt",
  "pdf",
  "md",
  "note",
  "table",
  "code",
] as const;

export type MetaApplyDocumentType = (typeof META_APPLY_DOCUMENT_TYPES)[number];

export const RESERVED_META_FIELD_SET_KEYS = new Set([
  "schemaVersion",
  "type",
  "name",
  "size",
  "updatedAt",
  "shareExpiresAt",
  "apiCacheVersion",
  "tags",
  "delivery",
  "payload",
  "downloadUrl",
  "cdn",
  "success",
  "error",
]);

export const META_FIELD_TYPES: MetaFieldType[] = [
  "text",
  "textarea",
  "radio",
  "checkbox",
  "select",
  "multiSelect",
  "array",
];

/** Built-in defaults — no apply scope until the user configures it. */
export const DEFAULT_META_FIELD_SETS: MetaFieldSetDef[] = [
  {
    key: "seo",
    name: "SEO Fields",
    fields: [
      { key: "title", name: "SEO title", type: "text" },
      { key: "description", name: "SEO description", type: "textarea" },
      { key: "ogImage", name: "Open Graph image URL", type: "text" },
      { key: "canonical", name: "Canonical URL", type: "text" },
    ],
    applyToTypes: [],
    applyToCategoryIds: [],
  },
  {
    key: "geo",
    name: "GEO / AEO Fields",
    fields: [
      { key: "summary", name: "Answer-oriented summary", type: "textarea" },
      { key: "entity", name: "Primary entity / topic", type: "text" },
      {
        key: "faq",
        name: "FAQ pairs",
        type: "array",
        itemFields: [
          { key: "question", name: "Question", type: "text" },
          { key: "answer", name: "Answer", type: "textarea" },
        ],
      },
    ],
    applyToTypes: [],
    applyToCategoryIds: [],
  },
];

function trimStr(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeKey(raw: unknown): string {
  return trimStr(raw)
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
}

function sanitizeOptions(raw: unknown): MetaFieldOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const options: MetaFieldOption[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const label = trimStr(item.label);
    const value = trimStr(item.value);
    if (!label || !value) continue;
    options.push({ label, value });
  }
  return options.length > 0 ? options : undefined;
}

function sanitizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const s = trimStr(item);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function sanitizeFieldDef(
  raw: unknown,
  allowArray: boolean
): MetaFieldDef | null {
  if (!isPlainObject(raw)) return null;
  const key = sanitizeKey(raw.key);
  const name = trimStr(raw.name);
  const type = trimStr(raw.type) as MetaFieldType;
  if (!key || !name || !META_FIELD_TYPES.includes(type)) return null;
  if (type === "array" && !allowArray) return null;

  const field: MetaFieldDef = { key, name, type };

  if (
    type === "radio" ||
    type === "checkbox" ||
    type === "select" ||
    type === "multiSelect"
  ) {
    const options = sanitizeOptions(raw.options);
    if (!options || options.length === 0) return null;
    field.options = options;
  }

  if (type === "array") {
    if (!Array.isArray(raw.itemFields)) return null;
    const itemFields = raw.itemFields
      .map((f) => sanitizeFieldDef(f, false))
      .filter(Boolean) as MetaFieldDef[];
    if (itemFields.length === 0) return null;
    field.itemFields = itemFields;
  }

  return field;
}

export interface SanitizeMetaFieldSetsResult {
  sets: MetaFieldSetDef[] | null;
  /** Human-readable reasons when a set/field was dropped. */
  errors: string[];
}

/** Validate field-set list; collect why custom sets were rejected. */
export function sanitizeMetaFieldSetsDetailed(
  raw: unknown
): SanitizeMetaFieldSetsResult {
  const errors: string[] = [];
  if (!Array.isArray(raw)) {
    return { sets: null, errors: ["Field sets must be an array"] };
  }

  const seen = new Set<string>();
  const sets: MetaFieldSetDef[] = [];

  for (const item of raw) {
    if (!isPlainObject(item)) {
      errors.push("Skipped a non-object field set");
      continue;
    }
    const key = sanitizeKey(item.key);
    const name = trimStr(item.name);
    if (!key || !name) {
      errors.push(
        `Skipped field set "${name || trimStr(item.key) || "(unnamed)"}": API key must be letters, numbers, _ or - (no Chinese)`
      );
      continue;
    }
    if (RESERVED_META_FIELD_SET_KEYS.has(key)) {
      errors.push(`Skipped "${name}": key "${key}" is reserved`);
      continue;
    }
    if (seen.has(key)) {
      errors.push(`Skipped duplicate key "${key}"`);
      continue;
    }
    if (!Array.isArray(item.fields) || item.fields.length === 0) {
      errors.push(`Skipped "${name}": at least one field is required`);
      continue;
    }

    const fieldKeys = new Set<string>();
    const fields: MetaFieldDef[] = [];
    for (const f of item.fields) {
      const field = sanitizeFieldDef(f, true);
      if (!field) {
        const rawKey = isPlainObject(f) ? trimStr(f.key) || trimStr(f.name) : "";
        errors.push(
          `Skipped invalid field "${rawKey || "?"}" in "${name}" (need name, english key; choice types need options)`
        );
        continue;
      }
      if (fieldKeys.has(field.key)) continue;
      fieldKeys.add(field.key);
      fields.push(field);
    }
    if (fields.length === 0) {
      errors.push(`Skipped "${name}": no valid fields after validation`);
      continue;
    }

    seen.add(key);
    sets.push({
      key,
      name,
      fields,
      applyToTypes: sanitizeStringList(item.applyToTypes),
      applyToCategoryIds: sanitizeStringList(item.applyToCategoryIds),
    });
  }

  return { sets: sets.length > 0 ? sets : null, errors };
}

export function sanitizeMetaFieldSets(
  raw: unknown
): MetaFieldSetDef[] | null {
  return sanitizeMetaFieldSetsDetailed(raw).sets;
}

/** Ensure default SEO/GEO exist (merge by key; keep user apply rules). */
export function ensureDefaultMetaFieldSets(
  existing: MetaFieldSetDef[] | null | undefined
): MetaFieldSetDef[] {
  const cleaned = sanitizeMetaFieldSets(existing) || [];
  const byKey = new Map(cleaned.map((s) => [s.key, s]));
  for (const def of DEFAULT_META_FIELD_SETS) {
    if (!byKey.has(def.key)) {
      byKey.set(def.key, structuredClone(def));
    }
  }
  const ordered: MetaFieldSetDef[] = [];
  for (const def of DEFAULT_META_FIELD_SETS) {
    const hit = byKey.get(def.key);
    if (hit) {
      ordered.push(hit);
      byKey.delete(def.key);
    }
  }
  for (const rest of byKey.values()) {
    ordered.push(rest);
  }
  return ordered;
}

export interface MetaFieldSetsStore {
  metaFieldSets?: MetaFieldSetDef[] | null;
  /** @deprecated ignored — cleaned on next save */
  metaFieldSetsByType?: Record<string, MetaFieldSetDef[]> | null;
}

/** Load unified catalog; ignore legacy per-type buckets. */
export function loadUnifiedMetaFieldSets(
  store: MetaFieldSetsStore
): MetaFieldSetDef[] {
  return ensureDefaultMetaFieldSets(store.metaFieldSets);
}

export interface CategoryLike {
  id: string;
  parentId?: string | null;
}

/** Expand selected category ids to include all descendants. */
export function expandCategoryIdsWithDescendants(
  selectedIds: string[],
  categories: CategoryLike[]
): Set<string> {
  const selected = new Set(selectedIds.filter(Boolean));
  if (selected.size === 0) return selected;

  const childrenOf = new Map<string | null, string[]>();
  for (const cat of categories) {
    const parent = cat.parentId ?? null;
    const list = childrenOf.get(parent) || [];
    list.push(cat.id);
    childrenOf.set(parent, list);
  }

  const out = new Set<string>();
  const walk = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    for (const child of childrenOf.get(id) || []) {
      walk(child);
    }
  };
  for (const id of selected) {
    walk(id);
  }
  return out;
}

/**
 * Whether a field set applies to a document (union of type + category rules).
 * Empty apply scope → applies nowhere.
 */
export function fieldSetAppliesToDocument(
  set: MetaFieldSetDef,
  doc: { type: string; categoryId?: string | null },
  categories: CategoryLike[]
): boolean {
  const types = set.applyToTypes || [];
  const catIds = set.applyToCategoryIds || [];
  if (types.length === 0 && catIds.length === 0) return false;

  const typeOk = types.length > 0 && types.includes(doc.type);
  const expanded = expandCategoryIdsWithDescendants(catIds, categories);
  const catOk =
    catIds.length > 0 &&
    Boolean(doc.categoryId) &&
    expanded.has(doc.categoryId as string);

  if (types.length > 0 && catIds.length === 0) return typeOk;
  if (catIds.length > 0 && types.length === 0) return catOk;
  return typeOk || catOk;
}

export function filterApplicableFieldSets(
  sets: MetaFieldSetDef[],
  doc: { type: string; categoryId?: string | null },
  categories: CategoryLike[]
): MetaFieldSetDef[] {
  return sets.filter((s) => fieldSetAppliesToDocument(s, doc, categories));
}

/**
 * Per-document enable: missing key → default ON when applied;
 * explicit false → off.
 */
export function isFieldSetEnabledOnDoc(
  enabledMap: Record<string, boolean> | null | undefined,
  setKey: string
): boolean {
  if (enabledMap && Object.prototype.hasOwnProperty.call(enabledMap, setKey)) {
    return Boolean(enabledMap[setKey]);
  }
  return true;
}

function sanitizeScalarByType(
  type: MetaFieldType,
  value: unknown,
  options?: MetaFieldOption[]
): unknown {
  const allowed = new Set((options || []).map((o) => o.value));
  switch (type) {
    case "text":
    case "textarea": {
      const s = trimStr(value);
      return s || undefined;
    }
    case "radio":
    case "select": {
      const s = trimStr(value);
      if (!s || (allowed.size > 0 && !allowed.has(s))) return undefined;
      return s;
    }
    case "checkbox":
    case "multiSelect": {
      if (!Array.isArray(value)) return undefined;
      const next = value
        .map((v) => trimStr(v))
        .filter((v) => v && (allowed.size === 0 || allowed.has(v)));
      return next.length > 0 ? next : undefined;
    }
    default:
      return undefined;
  }
}

function sanitizeFieldValue(field: MetaFieldDef, value: unknown): unknown {
  if (field.type === "array") {
    if (!Array.isArray(value) || !field.itemFields?.length) return undefined;
    const rows: Record<string, unknown>[] = [];
    for (const row of value) {
      if (!isPlainObject(row)) continue;
      const nextRow: Record<string, unknown> = {};
      for (const sub of field.itemFields) {
        const cleaned = sanitizeScalarByType(sub.type, row[sub.key], sub.options);
        if (cleaned !== undefined) nextRow[sub.key] = cleaned;
      }
      if (Object.keys(nextRow).length > 0) rows.push(nextRow);
    }
    return rows.length > 0 ? rows : undefined;
  }
  return sanitizeScalarByType(field.type, value, field.options);
}

export function sanitizeFieldSetValues(
  def: MetaFieldSetDef,
  raw: unknown
): Record<string, unknown> | null {
  if (!isPlainObject(raw)) return null;
  const out: Record<string, unknown> = {};
  for (const field of def.fields) {
    const cleaned = sanitizeFieldValue(field, raw[field.key]);
    if (cleaned !== undefined) out[field.key] = cleaned;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export interface DocFieldSetState {
  fieldSetEnabled?: Record<string, boolean>;
  fieldSetValues?: Record<string, Record<string, unknown>>;
  seoEnabled?: boolean;
  geoEnabled?: boolean;
  seo?: Record<string, unknown> | object;
  geo?: Record<string, unknown> | object;
}

export function resolveDocFieldSetState(doc: DocFieldSetState): {
  enabled: Record<string, boolean>;
  values: Record<string, Record<string, unknown>>;
} {
  const enabled: Record<string, boolean> = {
    ...(doc.fieldSetEnabled || {}),
  };
  const values: Record<string, Record<string, unknown>> = {};

  if (doc.fieldSetValues && typeof doc.fieldSetValues === "object") {
    for (const [k, v] of Object.entries(doc.fieldSetValues)) {
      if (isPlainObject(v)) values[k] = { ...v };
    }
  }

  if (!values.seo && doc.seo && isPlainObject(doc.seo)) {
    values.seo = { ...doc.seo };
  }
  if (!values.geo && doc.geo && isPlainObject(doc.geo)) {
    values.geo = { ...doc.geo };
  }

  if (enabled.seo === undefined && doc.seoEnabled) enabled.seo = true;
  if (enabled.geo === undefined && doc.geoEnabled) enabled.geo = true;
  if (enabled.seo === undefined && doc.seoEnabled === false) enabled.seo = false;
  if (enabled.geo === undefined && doc.geoEnabled === false) enabled.geo = false;

  return { enabled, values };
}

function isNonEmptyOrphanValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number" || typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.length > 0;
  if (isPlainObject(value)) return Object.keys(value).length > 0;
  return false;
}

/**
 * Keep schema-sanitized fields, plus orphan keys still stored on the doc
 * (e.g. after a field key rename — A2 / B).
 */
export function mergeOrphanFieldValues(
  def: MetaFieldSetDef,
  raw: unknown,
  cleaned: Record<string, unknown> | null
): Record<string, unknown> | null {
  const out: Record<string, unknown> = { ...(cleaned || {}) };
  if (isPlainObject(raw)) {
    const schemaKeys = new Set(def.fields.map((f) => f.key));
    for (const [k, v] of Object.entries(raw)) {
      if (schemaKeys.has(k)) continue;
      if (isNonEmptyOrphanValue(v)) out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Build top-level share JSON blocks for applicable + enabled + non-empty sets.
 * A2: if a field-set template was deleted but the doc still has it enabled with
 * values, emit those values under the old key.
 */
export function buildShareFieldSetFields(
  doc: DocFieldSetState & { type: string; categoryId?: string | null },
  allSets: MetaFieldSetDef[],
  categories: CategoryLike[]
): Record<string, Record<string, unknown>> {
  const applicable = filterApplicableFieldSets(allSets, doc, categories);
  const { enabled, values } = resolveDocFieldSetState(doc);
  const out: Record<string, Record<string, unknown>> = {};
  const handled = new Set<string>();

  for (const set of applicable) {
    handled.add(set.key);
    if (!isFieldSetEnabledOnDoc(enabled, set.key)) continue;
    const cleaned = sanitizeFieldSetValues(set, values[set.key]);
    const merged = mergeOrphanFieldValues(set, values[set.key], cleaned);
    if (merged) out[set.key] = merged;
  }

  for (const [key, vals] of Object.entries(values)) {
    if (handled.has(key)) continue;
    if (!isFieldSetEnabledOnDoc(enabled, key)) continue;
    if (!isPlainObject(vals)) continue;
    const orphan: Record<string, unknown> = {};
    for (const [fk, fv] of Object.entries(vals)) {
      if (isNonEmptyOrphanValue(fv)) orphan[fk] = fv;
    }
    if (Object.keys(orphan).length > 0) out[key] = orphan;
  }

  return out;
}

export function emptyValueForField(field: MetaFieldDef): unknown {
  switch (field.type) {
    case "checkbox":
    case "multiSelect":
    case "array":
      return [];
    default:
      return "";
  }
}

export function emptyValuesForSet(
  def: MetaFieldSetDef
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of def.fields) {
    out[field.key] = emptyValueForField(field);
  }
  return out;
}
