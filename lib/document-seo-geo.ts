/** Optional SEO block for API share (only when enabled + filled). */
export interface DocumentSeoMeta {
  title?: string;
  description?: string;
  ogImage?: string;
  canonical?: string;
}

/** Optional GEO / AEO block for answer-engine oriented metadata. */
export interface DocumentGeoMeta {
  summary?: string;
  entity?: string;
  faq?: Array<{ question: string; answer: string }>;
}

function trimStr(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Keep only non-empty SEO keys; return null if nothing usable. */
export function sanitizeSeoMeta(
  raw: DocumentSeoMeta | null | undefined
): DocumentSeoMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const next: DocumentSeoMeta = {};
  const title = trimStr(raw.title);
  const description = trimStr(raw.description);
  const ogImage = trimStr(raw.ogImage);
  const canonical = trimStr(raw.canonical);
  if (title) next.title = title;
  if (description) next.description = description;
  if (ogImage) next.ogImage = ogImage;
  if (canonical) next.canonical = canonical;
  return Object.keys(next).length > 0 ? next : null;
}

/** Keep only non-empty GEO keys; return null if nothing usable. */
export function sanitizeGeoMeta(
  raw: DocumentGeoMeta | null | undefined
): DocumentGeoMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const next: DocumentGeoMeta = {};
  const summary = trimStr(raw.summary);
  const entity = trimStr(raw.entity);
  if (summary) next.summary = summary;
  if (entity) next.entity = entity;

  if (Array.isArray(raw.faq)) {
    const faq = raw.faq
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const question = trimStr(item.question);
        const answer = trimStr(item.answer);
        if (!question && !answer) return null;
        return { question, answer };
      })
      .filter(Boolean) as Array<{ question: string; answer: string }>;
    if (faq.length > 0) next.faq = faq;
  }

  return Object.keys(next).length > 0 ? next : null;
}

/**
 * Build optional seo/geo fields for public share JSON.
 * Disabled or empty → omitted (caller spreads result).
 */
export function buildShareSeoGeoFields(doc: {
  seoEnabled?: boolean;
  geoEnabled?: boolean;
  seo?: DocumentSeoMeta;
  geo?: DocumentGeoMeta;
}): { seo?: DocumentSeoMeta; geo?: DocumentGeoMeta } {
  const out: { seo?: DocumentSeoMeta; geo?: DocumentGeoMeta } = {};
  if (doc.seoEnabled) {
    const seo = sanitizeSeoMeta(doc.seo);
    if (seo) out.seo = seo;
  }
  if (doc.geoEnabled) {
    const geo = sanitizeGeoMeta(doc.geo);
    if (geo) out.geo = geo;
  }
  return out;
}
