// F09 AC-4/AC-5: the page side of the share target. public/sw.js writes the inbox.
const INBOX = "share-inbox";
const INBOX_TTL = 20 * 60 * 1000;
let handedOff = null; // in-memory hand-off when the user moves shared items to a room

/** title/text/url from the share sheet → one note. Apps often repeat the URL inside text. */
export function joinShared({ title = "", text = "", url = "" }) {
  const [t, x, u] = [title, text, url].map((s) => s.trim());
  return [t && !x.includes(t) && t !== u ? t : "", x, u && !x.includes(u) ? u : ""].filter(Boolean).join("\n");
}

export const handOff = (shared) => {
  handedOff = shared;
};

/** Shared files and text, removed from the device as they are read. */
export async function takeShared() {
  if (handedOff) {
    const shared = handedOff;
    handedOff = null;
    return shared;
  }
  if (!("caches" in window)) return { files: [], text: "" };
  const cache = await caches.open(INBOX);
  const files = [];
  const notes = [];
  for (const key of await cache.keys()) {
    const response = await cache.match(key);
    await cache.delete(key);
    if (!response) continue;
    if (key.url.endsWith("-text")) {
      notes.push(joinShared(await response.json()));
    } else {
      const blob = await response.blob();
      files.push(new File([blob], decodeURIComponent(response.headers.get("x-name") || "Shared file"), { type: blob.type }));
    }
  }
  return { files, text: files.length ? "" : notes.filter(Boolean).join("\n") };
}

/** Deletes anything a share left behind more than 20 minutes ago. */
export async function clearStaleShared() {
  if (!("caches" in window)) return;
  const cache = await caches.open(INBOX);
  for (const key of await cache.keys()) {
    const response = await cache.match(key);
    if (!(Date.now() - Number(response?.headers.get("x-saved-at")) < INBOX_TTL)) await cache.delete(key);
  }
}
