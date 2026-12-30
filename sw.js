/* Runup Auto-Updating PWA Service Worker — v2026.1231.0239 */
const BUILD_VERSION = "2026.1231.0239";
const CACHE_NAME = "runup-pwa-" + BUILD_VERSION;
const CORE_PRECACHE = [
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_PRECACHE)).catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("runup-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache version check or APK binary in Service Worker
  if (
    url.pathname.endsWith("/version.json") ||
    url.pathname.endsWith("/Runup.apk") ||
    url.pathname.includes("/.well-known/")
  ) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }

  // Network-First for HTML navigation so new deploys & seals arrive immediately
  if (
    req.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname.endsWith("/index.html")
  ) {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req, { cache: "no-cache" });
          const cache = await caches.open(CACHE_NAME);
          cache.put("/index.html", fresh.clone()).catch(() => undefined);
          return fresh;
        } catch (err) {
          const cached = await caches.match("/index.html");
          if (cached) return cached;
          throw err;
        }
      })()
    );
    return;
  }

  // Cache-First for version-stamped encrypted bundles (app.enc?v=..., 3d.enc?v=...) and icons
  if (
    ((url.pathname.endsWith("/app.enc") || url.pathname.endsWith("/3d.enc")) &&
      url.searchParams.get("v") === BUILD_VERSION) ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/thumbs/") ||
    url.pathname.endsWith("/favicon.svg") ||
    url.pathname.endsWith("/manifest.webmanifest")
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const hit = await cache.match(req);
        if (hit) return hit;
        const fresh = await fetch(req);
        if (fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => undefined);
        }
        return fresh;
      })()
    );
  }
});
