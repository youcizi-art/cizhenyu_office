import type { ReactNode } from "react";

/** Minimal layout so /editor redirect is not wrapped in the heavy office shell. */
export default function EditorLegacyLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
