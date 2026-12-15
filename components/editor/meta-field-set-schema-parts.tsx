"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import type {
  MetaFieldDef,
  MetaFieldOption,
  MetaFieldType,
} from "@/lib/meta-field-sets";

export const META_TYPE_LABELS: Record<MetaFieldType, string> = {
  text: "Single-line text",
  textarea: "Multi-line text",
  radio: "Single choice",
  checkbox: "Multi choice",
  select: "Dropdown (single)",
  multiSelect: "Dropdown (multi)",
  array: "Repeatable group",
};

export function blankField(): MetaFieldDef {
  return { key: "", name: "", type: "text" };
}

export function blankOption(): MetaFieldOption {
  return { label: "", value: "" };
}

export function OptionsEditor({
  options,
  disabled,
  onChange,
}: {
  options: MetaFieldOption[];
  disabled: boolean;
  onChange: (next: MetaFieldOption[]) => void;
}) {
  const t = useExtracted();
  return (
    <div className="space-y-1 rounded-md bg-muted/30 p-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">
          {t({ id: "MetaOptionsLabel", message: "Options (label + value)" })}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...options, blankOption()])}
          className="text-[10px] text-primary hover:underline cursor-pointer"
        >
          + {t({ id: "MetaAddOption", message: "Option" })}
        </button>
      </div>
      {options.map((opt, i) => (
        <div key={i} className="flex gap-1">
          <input
            value={opt.label}
            disabled={disabled}
            placeholder="Label"
            onChange={(e) => {
              const next = options.map((o, idx) =>
                idx === i ? { ...o, label: e.target.value } : o
              );
              onChange(next);
            }}
            className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px]"
          />
          <input
            value={opt.value}
            disabled={disabled}
            placeholder="value"
            onChange={(e) => {
              const next = options.map((o, idx) =>
                idx === i ? { ...o, value: e.target.value } : o
              );
              onChange(next);
            }}
            className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]"
          />
          <button
            type="button"
            disabled={disabled || options.length <= 1}
            onClick={() => onChange(options.filter((_, idx) => idx !== i))}
            className="text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-30"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ItemFieldsEditor({
  itemFields,
  disabled,
  onChange,
}: {
  itemFields: MetaFieldDef[];
  disabled: boolean;
  onChange: (next: MetaFieldDef[]) => void;
}) {
  const t = useExtracted();
  const scalarTypes: MetaFieldType[] = [
    "text",
    "textarea",
    "radio",
    "checkbox",
    "select",
    "multiSelect",
  ];

  return (
    <div className="space-y-1 rounded-md bg-muted/30 p-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">
          {t({ id: "MetaItemFieldsLabel", message: "Sub-fields in each row" })}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...itemFields, blankField()])}
          className="text-[10px] text-primary hover:underline cursor-pointer"
        >
          + {t({ id: "MetaAddFieldRow", message: "Add field" })}
        </button>
      </div>
      {itemFields.map((sub, i) => (
        <div key={i} className="flex gap-1">
          <input
            value={sub.name}
            disabled={disabled}
            placeholder="Name"
            onChange={(e) => {
              const next = itemFields.map((f, idx) =>
                idx === i ? { ...f, name: e.target.value } : f
              );
              onChange(next);
            }}
            className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px]"
          />
          <input
            value={sub.key}
            disabled={disabled}
            placeholder="key"
            onChange={(e) => {
              const next = itemFields.map((f, idx) =>
                idx === i
                  ? {
                      ...f,
                      key: e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""),
                    }
                  : f
              );
              onChange(next);
            }}
            className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]"
          />
          <select
            value={sub.type === "array" ? "text" : sub.type}
            disabled={disabled}
            onChange={(e) => {
              const type = e.target.value as MetaFieldType;
              const next = itemFields.map((f, idx) =>
                idx === i ? { ...f, type } : f
              );
              onChange(next);
            }}
            className="w-24 rounded border border-border bg-background px-1 py-0.5 text-[10px]"
          >
            {scalarTypes.map((type) => (
              <option key={type} value={type}>
                {META_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={disabled || itemFields.length <= 1}
            onClick={() => onChange(itemFields.filter((_, idx) => idx !== i))}
            className="text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-30"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
