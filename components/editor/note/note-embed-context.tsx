"use client";

import React, { createContext, useContext } from "react";

export interface NoteEmbedContextValue {
  readOnly: boolean;
  /** Category used when creating a new .table from an embed picker. */
  defaultCategoryId: string | null;
}

const NoteEmbedContext = createContext<NoteEmbedContextValue>({
  readOnly: false,
  defaultCategoryId: null,
});

export function NoteEmbedProvider({
  value,
  children,
}: {
  value: NoteEmbedContextValue;
  children: React.ReactNode;
}) {
  return (
    <NoteEmbedContext.Provider value={value}>{children}</NoteEmbedContext.Provider>
  );
}

export function useNoteEmbedContext(): NoteEmbedContextValue {
  return useContext(NoteEmbedContext);
}
