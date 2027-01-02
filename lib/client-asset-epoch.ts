/**
 * Bump when a deploy must force clients off stale hashed chunks
 * (x2t worker / wasm path, editor shell). Used both for localStorage
 * reload gating and as `/edit?_e=` cache-bust against CF edge HTML HITs.
 *
 * Editor path is `/edit` (not `/editor`) because Cloudflare has been
 * HIT-caching `/editor` HTML for hours despite Cache-Control: no-store.
 */
export const CLIENT_ASSET_EPOCH = "x2t5-only-20270102a";

export const CLIENT_ASSET_EPOCH_STORAGE_KEY = "office-client-asset-epoch";

/** Build an /edit URL that bypasses stale CDN HTML for this epoch. */
export function editorUrl(query?: string): string {
  const params = new URLSearchParams(
    query ? query.replace(/^\?/, "") : undefined,
  );
  params.set("_e", CLIENT_ASSET_EPOCH);
  return `/edit?${params.toString()}`;
}

export function openEditor(query?: string): void {
  window.location.assign(editorUrl(query));
}
