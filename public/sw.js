// F09: app shell offline + share target. Only same-origin requests are handled; the API,
// WebSockets and R2 are other origins and pass straight through, never cached (AC-3).
// Room keys sit in #k=, which is never part of a request URL, so no cache can hold one.
const SHELL = "shell-v2";
const ASSETS = "assets-v2";
const INBOX = "share-inbox";
const INBOX_TTL = 20 * 60 * 1000; // AC-5, same life as a drop
const MAX_ASSETS = 60; // ponytail: count trim; read the asset list from index.html if stale chunks matter

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(Promise.all([self.clients.claim(), clearStaleInbox(), dropOldCaches()])),
);

// v1 caches may hold an HTML page saved under a script's name (see asset()); throw them away.
async function dropOldCaches() {
  const keep = new Set([SHELL, ASSETS, INBOX]);
  for (const name of await caches.keys()) if (!keep.has(name)) await caches.delete(name);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === "POST" && url.pathname === "/share-target") return event.respondWith(receiveShare(request));
  if (request.method !== "GET") return;
  if (request.mode === "navigate") return event.respondWith(page(request));
  if (url.pathname.startsWith("/assets/")) return event.respondWith(asset(request));
});

// Network first, so a new deploy is used on the next visit (AC-7); the last good shell when offline.
async function page(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
      await cache.put("/index.html", response.clone());
    }
    return response;
  } catch {
    return (await cache.match("/index.html")) || new Response("You're offline.", { status: 503, headers: { "content-type": "text/plain" } });
  }
}

// Hashed file names never change content, so cache first.
async function asset(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  // A file from an older deploy is gone, and the host answers with the app's HTML page (200).
  // Never keep that under a script's name: it would break the app until the cache is cleared.
  if (response.ok && !response.headers.get("content-type")?.includes("text/html")) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)));
  }
  return response;
}

// AC-4: keep what another app shared on this device until /zone picks it up. Nothing is uploaded here.
async function receiveShare(request) {
  const form = await request.formData();
  const cache = await caches.open(INBOX);
  const savedAt = String(Date.now());
  let n = 0;
  for (const file of form.getAll("files")) {
    if (typeof file === "string" || !file.size) continue;
    const headers = { "content-type": file.type || "application/octet-stream", "x-name": encodeURIComponent(file.name), "x-saved-at": savedAt };
    await cache.put(`/share-inbox/${savedAt}-${n++}`, new Response(file, { headers }));
  }
  const fields = Object.fromEntries(["title", "text", "url"].map((key) => [key, String(form.get(key) || "")]));
  await cache.put(`/share-inbox/${savedAt}-text`, new Response(JSON.stringify(fields), { headers: { "x-saved-at": savedAt } }));
  return Response.redirect(new URL("/zone?shared=1", self.location.origin).href, 303);
}

async function clearStaleInbox() {
  const cache = await caches.open(INBOX);
  for (const key of await cache.keys()) {
    const response = await cache.match(key);
    if (!(Date.now() - Number(response?.headers.get("x-saved-at")) < INBOX_TTL)) await cache.delete(key);
  }
}
