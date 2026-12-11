// Service worker mínimo: shell offline y cache de assets estáticos.
// No cachea /api/ (Koios) ni requests cross-origin (Supabase).
const CACHE = "caudal-v2";
const PRECACHE = [
  "/",
  "/en",
  "/app",
  "/en/app",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

const isCacheableAsset = (url) =>
  url.pathname.startsWith("/_astro/") ||
  url.pathname.startsWith("/icon-") ||
  url.pathname === "/favicon.svg" ||
  url.pathname === "/favicon.ico" ||
  url.pathname === "/manifest.webmanifest";

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const english = url.pathname === "/en" || url.pathname.startsWith("/en/");
          const root = english ? "/en" : "/";
          const app = english ? "/en/app" : "/app";
          const cached =
            (await caches.match(request)) ||
            (await caches.match(root)) ||
            (await caches.match(app));
          return (
            cached ||
            new Response("Sin conexión", {
              status: 503,
              headers: { "content-type": "text/plain; charset=utf-8" },
            })
          );
        }),
    );
    return;
  }

  if (!isCacheableAsset(url)) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
