"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import type { MetaFieldDef } from "@/lib/meta-field-sets";
import { emptyValueForField } from "@/lib/meta-field-sets";

interface MetaFieldValueInputsProps {
  fields: MetaFieldDef[];
  values: Record<string, unknown>;
  disabled?: boolean;
  onChange: (next: Record<string, unknown>) => void;
}

const inputClass =
  "w-full rounded-md border border-border bg-background px-2 py-1 text-[11px] focus:outline-hidden focus:ring-1 focus:ring-primary disabled:opacity-40";

/**
 * Renders editable values for one field-set schema.
 */
export function MetaFieldValueInputs({
  fields,
  values,
  disabled = false,
  onChange,
}: MetaFieldValueInputsProps) {
  const t = useExtracted();

  const setField = (key: string, value: unknown) => {
    onChange({ ...values, [key]: value });
  };

  return (
    <div className="space-y-2.5">
      {fields.map((field) => (
        <div key={field.key} className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground">
            {field.name}
            <span className="ml-1 font-normal opacity-60">({field.key})</span>
          </label>
          <FieldControl
            field={field}
            value={values[field.key]}
            disabled={disabled}
            onChange={(v) => setField(field.key, v)}
            addRowLabel={t({ id: "MetaAddArrayRow", message: "Add item" })}
            questionPh={t({ id: "FaqQuestionPlaceholder", message: "Question" })}
            answerPh={t({ id: "FaqAnswerPlaceholder", message: "Answer" })}
          />
        </div>
      ))}
    </div>
  );
}

function FieldControl({
  field,
  value,
  disabled,
  onChange,
  addRowLabel,
}: {
  field: MetaFieldDef;
  value: unknown;
  disabled: boolean;
  onChange: (v: unknown) => void;
  addRowLabel: string;
  questionPh: string;
  answerPh: string;
}) {
  if (field.type === "textarea") {
    return (
      <textarea
        rows={3}
        disabled={disabled}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    );
  }

  if (field.type === "text") {
    return (
      <input
        disabled={disabled}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    );
  }

  if (field.type === "radio" || field.type === "select") {
    const current = typeof value === "string" ? value : "";
    if (field.type === "select") {
      return (
        <select
          disabled={disabled}
          value={current}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        >
          <option value="">—</option>
          {(field.options || []).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }
    return (
      <div className="flex flex-col gap-1">
        {(field.options || []).map((opt) => (
          <label
            key={opt.value}
            className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
          >
            <input
              type="radio"
              disabled={disabled}
              name={`meta-radio-${field.key}`}
              checked={current === opt.value}
              onChange={() => onChange(opt.value)}
              className="h-3 w-3"
            />
            {opt.label}
          </label>
        ))}
      </div>
    );
  }

  if (field.type === "checkbox" || field.type === "multiSelect") {
    const selected = Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [];
    const toggle = (optValue: string) => {
      if (selected.includes(optValue)) {
        onChange(selected.filter((v) => v !== optValue));
      } else {
        onChange([...selected, optValue]);
      }
    };

    if (field.type === "multiSelect") {
      return (
        <select
          multiple
          disabled={disabled}
          value={selected}
          onChange={(e) => {
            const opts = Array.from(e.target.selectedOptions).map((o) => o.value);
            onChange(opts);
          }}
          className={`${inputClass} min-h-[4.5rem]`}
        >
          {(field.options || []).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    return (
      <div className="flex flex-col gap-1">
        {(field.options || []).map((opt) => (
          <label
            key={opt.value}
            className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={selected.includes(opt.value)}
              onChange={() => toggle(opt.value)}
              className="h-3 w-3 rounded border-border"
            />
            {opt.label}
          </label>
        ))}
      </div>
    );
  }

  if (field.type === "array" && field.itemFields?.length) {
    const rows = Array.isArray(value)
      ? (value as Record<string, unknown>[])
      : [];

    const updateRow = (index: number, key: string, cell: unknown) => {
      const next = rows.map((row, i) =>
        i === index ? { ...row, [key]: cell } : row
      );
      onChange(next);
    };

    const addRow = () => {
      const blank: Record<string, unknown> = {};
      for (const sub of field.itemFields!) {
        blank[sub.key] = emptyValueForField(sub);
      }
      onChange([...rows, blank]);
    };

    const removeRow = (index: number) => {
      onChange(rows.filter((_, i) => i !== index));
    };

    return (
      <div className="space-y-2">
        <div className="flex justify-end">
          <button
            type="button"
            disabled={disabled}
            onClick={addRow}
            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
            {addRowLabel}
          </button>
        </div>
        {rows.map((row, index) => (
          <div
            key={index}
            className="space-y-1.5 rounded-md border border-border/80 bg-muted/20 p-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">#{index + 1}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeRow(index)}
                className="text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            {field.itemFields!.map((sub) => (
              <div key={sub.key} className="space-y-0.5">
                <label className="text-[10px] text-muted-foreground">
                  {sub.name}
                </label>
                <FieldControl
                  field={sub.type === "array" ? { ...sub, type: "text" } : sub}
                  value={row[sub.key]}
                  disabled={disabled}
                  onChange={(v) => updateRow(index, sub.key, v)}
                  addRowLabel={addRowLabel}
                  questionPh=""
                  answerPh=""
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  return null;
}
