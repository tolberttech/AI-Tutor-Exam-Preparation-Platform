/* Offline support. Pages are cached only when a student taps "Save for offline"; nothing private is cached automatically. */
const STATIC = "static-v1";
const LESSONS = "lessons-v1";

self.addEventListener("install", (e) => e.waitUntil(caches.open(STATIC).then((c) => c.addAll(["/offline", "/icon.svg"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => ![STATIC, LESSONS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  // Build assets have content hashes in their names, so a cached copy is always right.
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(request, copy)); }
      return res;
    })));
    return;
  }
  if (request.mode === "navigate") e.respondWith(fetch(request).catch(async () => (await caches.match(url.pathname, { cacheName: LESSONS })) || (await caches.match("/offline"))));
});
