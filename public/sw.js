const CACHE = "part107-study-coach-v4";
const scopedUrl = (path) => new URL(path, self.registration.scope).href;
const HOME = scopedUrl("./");
const CORE = [HOME, scopedUrl("manifest.webmanifest"), scopedUrl("icons/icon-192.png"), scopedUrl("icons/icon-512.png")];

async function precacheShell() {
  const cache = await caches.open(CACHE);
  const homeResponse = await fetch(HOME, { cache: "reload" });
  await cache.put(HOME, homeResponse.clone());
  const html = await homeResponse.text();
  const linkedAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => new URL(match[1], HOME).href)
    .filter((url) => url.startsWith(self.registration.scope));
  await cache.addAll([...new Set([...CORE.slice(1), ...linkedAssets])]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.match(event.request).then((cached) => cached || (event.request.mode === "navigate" ? caches.match(HOME) : undefined))));
});
