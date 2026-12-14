import type { PartialBlock } from "@blocknote/core";

/** Canonical on-disk / R2 payload for `.note` smart documents. */
export interface NoteDocumentPayload {
  version: 1;
  blocks: PartialBlock[];
}

export const NOTE_MIME = "application/vnd.cizhenyu.note+json; charset=utf-8";

export const DEFAULT_NOTE_BLOCKS: PartialBlock[] = [
  {
    type: "heading",
    props: { level: 1 },
    content: "Smart Note",
  },
  {
    type: "paragraph",
    content:
      "Start writing your note here. Type / for commands. Press Ctrl+S to save to the cloud.",
  },
  {
    type: "bulletListItem",
    content: "Blocks, headings, lists, and images",
  },
  {
    type: "bulletListItem",
    content: "Type / and choose Embed Data Table to link a system .table file",
  },
  {
    type: "bulletListItem",
    content: "Share as a readable web page",
  },
];

export function createDefaultNotePayload(): NoteDocumentPayload {
  return { version: 1, blocks: DEFAULT_NOTE_BLOCKS };
}

export function serializeNoteDocument(blocks: PartialBlock[]): string {
  const payload: NoteDocumentPayload = { version: 1, blocks };
  return JSON.stringify(payload, null, 2);
}

export function serializeDefaultNoteDocument(): string {
  return serializeNoteDocument(DEFAULT_NOTE_BLOCKS);
}

/**
 * Parse R2 / download text into BlockNote blocks.
 * Accepts wrapped `{ version, blocks }` or a raw blocks array for resilience.
 */
export function parseNoteDocument(raw: string): PartialBlock[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return DEFAULT_NOTE_BLOCKS;
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.length > 0 ? (parsed as PartialBlock[]) : DEFAULT_NOTE_BLOCKS;
    }
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as NoteDocumentPayload).blocks)) {
      const blocks = (parsed as NoteDocumentPayload).blocks;
      return blocks.length > 0 ? blocks : DEFAULT_NOTE_BLOCKS;
    }
  } catch {
    // Fall through to a recoverable single paragraph
  }

  return [
    {
      type: "paragraph",
      content: trimmed.slice(0, 8000),
    },
  ];
}
