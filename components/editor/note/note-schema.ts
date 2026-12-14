import { BlockNoteSchema } from "@blocknote/core";
import { createEmbeddedTable } from "./embedded-table-block";

/** BlockNote schema for Smart Notes — defaults + embedded system table block. */
export const noteEditorSchema = BlockNoteSchema.create().extend({
  blockSpecs: {
    embeddedTable: createEmbeddedTable(),
  },
});

export type NoteEditorSchema = typeof noteEditorSchema;
