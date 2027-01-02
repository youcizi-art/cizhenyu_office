/**
 * No-op service worker.
 * Previous versions intercepted fetches / Cache.put large binaries and left
 * users on stale HTML chunks after deploy. Unregister-friendly stub only.
 */
const CACHE_NAME = "cizhenyu-office-v4-noop";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data.type === "CLEAR_CACHE") {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.map((key) => caches.delete(key))).then(() => {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ success: true });
          }
        }),
      ),
    );
  }
});

// Intentionally no fetch handler — never intercept network.
