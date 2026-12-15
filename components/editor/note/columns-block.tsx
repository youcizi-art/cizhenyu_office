"use client";

import React from "react";
import { createReactBlockSpec } from "@blocknote/react";
import { Columns2, Columns3 } from "lucide-react";

/**
 * Lightweight multi-column layout (plain text per column).
 * Avoids GPL @blocknote/xl-multi-column while covering product-detail layouts.
 */
export const createColumns = createReactBlockSpec(
  {
    type: "columns",
    propSchema: {
      count: {
        default: "2",
        values: ["2", "3"],
      },
      col0: { default: "" },
      col1: { default: "" },
      col2: { default: "" },
    },
    content: "none",
  },
  {
    render: (props) => {
      const count = props.block.props.count === "3" ? 3 : 2;
      const readOnly = !props.editor.isEditable;
      const values = [
        props.block.props.col0 || "",
        props.block.props.col1 || "",
        props.block.props.col2 || "",
      ];

      return (
        <div
          className="my-3 w-full rounded-xl border border-border bg-card/40 p-2"
          contentEditable={false}
          data-columns={count}
        >
          {!readOnly && (
            <div className="mb-2 flex items-center justify-end gap-1">
              <button
                type="button"
                title="2 columns"
                onClick={() =>
                  props.editor.updateBlock(props.block, {
                    type: "columns",
                    props: { count: "2" },
                  })
                }
                className={`rounded-md p-1 cursor-pointer ${
                  count === 2
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="3 columns"
                onClick={() =>
                  props.editor.updateBlock(props.block, {
                    type: "columns",
                    props: { count: "3" },
                  })
                }
                className={`rounded-md p-1 cursor-pointer ${
                  count === 3
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div
            className={`grid gap-2 ${
              count === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
            } grid-cols-1`}
          >
            {Array.from({ length: count }).map((_, index) => {
              const key = `col${index}` as "col0" | "col1" | "col2";
              return (
                <textarea
                  key={key}
                  readOnly={readOnly}
                  value={values[index]}
                  rows={5}
                  placeholder={`Column ${index + 1}`}
                  onChange={(e) => {
                    if (readOnly) return;
                    props.editor.updateBlock(props.block, {
                      type: "columns",
                      props: { [key]: e.target.value },
                    });
                  }}
                  className="min-h-[7rem] w-full resize-y rounded-lg border border-border bg-background px-2.5 py-2 text-sm leading-relaxed focus:outline-hidden focus:ring-1 focus:ring-primary read-only:bg-muted/30"
                />
              );
            })}
          </div>
        </div>
      );
    },
  }
);
