/**
 * No-op stub replacing OnlyOffice's document_editor_service_worker.js.
 *
 * The upstream SW aggressively Cache API-stores web-apps/sdkjs assets and
 * interferes with Cloudflare Pages deploys (stale chunks, broken x2t/wasm).
 * Registration still succeeds so the editor console stays quiet.
 */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("document_editor_") ||
                key.startsWith("cizhenyu-office-"),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
