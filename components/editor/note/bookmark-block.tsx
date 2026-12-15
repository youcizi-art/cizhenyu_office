"use client";

import React, { useState } from "react";
import { createReactBlockSpec } from "@blocknote/react";
import { ExternalLink, Link2, Loader2, RefreshCw } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { unfurlLink } from "@/lib/api";
import { toast } from "sonner";

export interface BookmarkProps {
  url: string;
  title: string;
  description: string;
  image: string;
  favicon: string;
  siteName: string;
}

function BookmarkCard({
  block,
  editor,
}: {
  block: { id: string; props: BookmarkProps };
  // BlockNote editor instance; keep loose to match createReactBlockSpec generics.
  editor: any;
}) {
  const t = useExtracted();
  const readOnly = !editor.isEditable;
  const [draftUrl, setDraftUrl] = useState(block.props.url || "");
  const [loading, setLoading] = useState(false);

  const hasPreview = Boolean(block.props.url && block.props.title);

  const applyUnfurl = async (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const data = await unfurlLink(trimmed);
      editor.updateBlock(block, {
        type: "bookmark",
        props: {
          url: data.url || trimmed,
          title: data.title || trimmed,
          description: data.description || "",
          image: data.image || "",
          favicon: data.favicon || "",
          siteName: data.siteName || "",
        },
      });
      setDraftUrl(data.url || trimmed);
    } catch (err) {
      toast.error(
        String(err).replace(/^Error:\s*/, "") ||
          t({ id: "BookmarkUnfurlFailed", message: "Failed to fetch link preview" })
      );
    } finally {
      setLoading(false);
    }
  };

  if (!hasPreview) {
    return (
      <div
        className="my-2 w-full rounded-xl border border-dashed border-border bg-card/80 p-3"
        contentEditable={false}
      >
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-foreground">
          <Link2 className="h-3.5 w-3.5 text-primary" />
          {t({ id: "BookmarkBlockTitle", message: "Bookmark" })}
        </div>
        {readOnly ? (
          <p className="text-xs text-muted-foreground">
            {t({ id: "BookmarkEmpty", message: "No link configured" })}
          </p>
        ) : (
          <div className="flex gap-2">
            <input
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void applyUnfurl(draftUrl);
                }
              }}
              placeholder={t({
                id: "BookmarkUrlPlaceholder",
                message: "Paste a URL and press Enter",
              })}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
            />
            <button
              type="button"
              disabled={loading || !draftUrl.trim()}
              onClick={() => void applyUnfurl(draftUrl)}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {t({ id: "BookmarkFetch", message: "Fetch" })}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="my-2 w-full overflow-hidden rounded-xl border border-border bg-card"
      contentEditable={false}
    >
      <a
        href={block.props.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-col gap-0 sm:flex-row hover:bg-muted/40 transition-colors"
      >
        {block.props.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={block.props.image}
            alt=""
            className="h-36 w-full object-cover sm:h-auto sm:w-44 shrink-0 bg-muted"
          />
        ) : null}
        <div className="min-w-0 flex-1 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                {block.props.title}
              </div>
              {block.props.description ? (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {block.props.description}
                </p>
              ) : null}
            </div>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {block.props.favicon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={block.props.favicon}
                alt=""
                className="h-3.5 w-3.5 rounded-sm"
              />
            ) : null}
            <span className="truncate">
              {block.props.siteName || block.props.url}
            </span>
          </div>
        </div>
      </a>
      {!readOnly && (
        <div className="flex items-center justify-end gap-2 border-t border-border/70 px-3 py-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void applyUnfurl(block.props.url)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            {t({ id: "BookmarkRefresh", message: "Refresh" })}
          </button>
          <button
            type="button"
            onClick={() =>
              editor.updateBlock(block, {
                type: "bookmark",
                props: {
                  url: "",
                  title: "",
                  description: "",
                  image: "",
                  favicon: "",
                  siteName: "",
                },
              })
            }
            className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            {t({ id: "BookmarkChangeUrl", message: "Change URL" })}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Notion-like bookmark / link preview card.
 */
export const createBookmark = createReactBlockSpec(
  {
    type: "bookmark",
    propSchema: {
      url: { default: "" },
      title: { default: "" },
      description: { default: "" },
      image: { default: "" },
      favicon: { default: "" },
      siteName: { default: "" },
    },
    content: "none",
  },
  {
    render: (props) => (
      <BookmarkCard block={props.block} editor={props.editor} />
    ),
  }
);
