import { BlockNoteSchema } from "@blocknote/core";
import { createBookmark } from "./bookmark-block";
import { createCallout } from "./callout-block";
import { createColumns } from "./columns-block";
import { createEmbeddedTable } from "./embedded-table-block";

/** BlockNote schema for Smart Notes — defaults + product-detail blocks. */
export const noteEditorSchema = BlockNoteSchema.create().extend({
  blockSpecs: {
    callout: createCallout(),
    bookmark: createBookmark(),
    columns: createColumns(),
    embeddedTable: createEmbeddedTable(),
  },
});

export type NoteEditorSchema = typeof noteEditorSchema;
