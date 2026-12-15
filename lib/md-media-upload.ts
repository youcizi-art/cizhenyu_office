import { uploadNoteAsset } from "@/lib/api";

function isVideoFile(file: File | Blob, name: string): boolean {
  if (file.type.startsWith("video/")) return true;
  return /\.(mp4|webm|ogg|mov|m4v)$/i.test(name);
}

function isImageFile(file: File | Blob, name: string): boolean {
  if (file.type.startsWith("image/")) return true;
  return /\.(jpe?g|png|gif|webp|avif|svg|bmp)$/i.test(name);
}

/** Build Markdown/HTML snippet for an uploaded asset URL. */
export function markdownForUploadedAsset(
  url: string,
  name: string,
  kindHint?: "image" | "video" | "file"
): string {
  const safeName = name.replace(/[\[\]]/g, "") || "file";
  if (kindHint === "video" || isVideoFile({ type: "" } as Blob, name)) {
    return `\n<video src="${url}" controls playsinline></video>\n`;
  }
  if (kindHint === "image" || isImageFile({ type: "" } as Blob, name)) {
    return `\n![${safeName}](${url})\n`;
  }
  return `\n[${safeName}](${url})\n`;
}

/**
 * Upload a file/blob via the shared Assets API and return insertable Markdown.
 */
export async function uploadMarkdownMedia(
  file: File | Blob,
  fileName?: string
): Promise<{ url: string; markdown: string; name: string }> {
  const name =
    fileName ||
    (file instanceof File && file.name ? file.name : "upload.bin");
  const result = await uploadNoteAsset(file, name);
  const kind =
    result.kind === "video" || result.kind === "image" || result.kind === "file"
      ? (result.kind as "image" | "video" | "file")
      : isVideoFile(file, name)
        ? "video"
        : isImageFile(file, name)
          ? "image"
          : "file";
  return {
    url: result.url,
    name: result.name || name,
    markdown: markdownForUploadedAsset(result.url, result.name || name, kind),
  };
}

/** Convert a data URL to a File for Assets upload. */
export async function dataUrlToFile(
  dataUrl: string,
  fallbackName = "pasted-image.png"
): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const ext =
    (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").split(";")[0] ||
    "png";
  const name = fallbackName.includes(".")
    ? fallbackName
    : `pasted-image.${ext}`;
  return new File([blob], name, { type: blob.type || `image/${ext}` });
}
