"use client";

import { defaultProps } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react";

const CALLOUT_TYPES = [
  {
    value: "info",
    label: "Info",
    icon: Info,
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-100",
    iconClass: "text-sky-600 dark:text-sky-400",
  },
  {
    value: "warning",
    label: "Warning",
    icon: AlertTriangle,
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-100",
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  {
    value: "success",
    label: "Success",
    icon: CheckCircle2,
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100",
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  {
    value: "error",
    label: "Error",
    icon: XCircle,
    className:
      "border-red-500/30 bg-red-500/10 text-red-950 dark:text-red-100",
    iconClass: "text-red-600 dark:text-red-400",
  },
] as const;

export type CalloutType = (typeof CALLOUT_TYPES)[number]["value"];

/**
 * Notion-like callout / highlight box for Smart Notes.
 */
export const createCallout = createReactBlockSpec(
  {
    type: "callout",
    propSchema: {
      textAlignment: defaultProps.textAlignment,
      textColor: defaultProps.textColor,
      calloutType: {
        default: "info" as CalloutType,
        values: ["info", "warning", "success", "error"],
      },
    },
    content: "inline",
  },
  {
    render: (props) => {
      const type = props.block.props.calloutType as CalloutType;
      const meta =
        CALLOUT_TYPES.find((c) => c.value === type) || CALLOUT_TYPES[0];
      const Icon = meta.icon;

      return (
        <div
          className={`my-2 flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 ${meta.className}`}
          data-callout-type={meta.value}
        >
          <button
            type="button"
            contentEditable={false}
            className={`mt-0.5 shrink-0 rounded-lg p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer ${meta.iconClass}`}
            title="Change callout type"
            onClick={() => {
              const idx = CALLOUT_TYPES.findIndex((c) => c.value === type);
              const next = CALLOUT_TYPES[(idx + 1) % CALLOUT_TYPES.length];
              props.editor.updateBlock(props.block, {
                type: "callout",
                props: { calloutType: next.value },
              });
            }}
          >
            <Icon className="h-5 w-5" />
          </button>
          <div className="inline-content min-w-0 flex-1" ref={props.contentRef} />
        </div>
      );
    },
  }
);
