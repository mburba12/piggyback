// Minimal service worker: makes Piggyback installable and shows an offline notice.
// App data is always fetched live (money and order state must never be stale).
const OFFLINE = "<!doctype html><meta name=viewport content='width=device-width'><body style='font:16px system-ui;padding:40px;text-align:center'><h2>You're offline</h2><p>Piggyback needs a connection to show live trips and orders.</p>";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html" } })));
});
