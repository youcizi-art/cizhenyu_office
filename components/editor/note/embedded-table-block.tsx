"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { EmbeddedTableHost } from "./embedded-table-host";

/**
 * Custom BlockNote block that embeds a system .table document by id.
 * Payload on disk is only { tableFileId, tableName } — table JSON stays in the .table file.
 */
export const createEmbeddedTable = createReactBlockSpec(
  {
    type: "embeddedTable",
    propSchema: {
      tableFileId: {
        default: "",
      },
      tableName: {
        default: "",
      },
    },
    content: "none",
  },
  {
    render: (props) => (
      <EmbeddedTableHost block={props.block} editor={props.editor} />
    ),
    toExternalHTML: () => (
      <p>
        [Embedded data table]
      </p>
    ),
  }
);
