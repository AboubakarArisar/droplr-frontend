import { config } from "./config";

// Client for droplr-api (Cloudflare Worker).
// `where` is { lat, lng, acc } for nearby drops, or { room: CODE } for a room (F05).
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const query = (where) =>
  new URLSearchParams(
    where.room
      ? { room: where.room }
      : { lat: where.lat, lng: where.lng, ...(where.acc ? { acc: Math.min(5000, Math.round(where.acc)) } : {}) }
  );

const placeBody = (where) => (where.room ? { room: where.room } : { lat: where.lat, lng: where.lng });

// F08 AC-1: the room's host token lives on the device that created the room.
const hostKey = (code) => `droplr:host:${code}`;
// Audit M2: stored with the longest the room can live, so expired tokens can be swept.
const ROOM_MAX_MS = { inbox: 24 * 3_600_000, other: 4 * 3_600_000 };

/** Stored as { t, exp }; older plain-string tokens still work. */
const readHost = (raw) => {
  if (!raw?.startsWith("{")) return raw ? { t: raw, exp: Infinity } : null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const hostTokenFor = (code) => {
  try {
    const entry = code ? readHost(localStorage.getItem(hostKey(code))) : null;
    return entry && entry.exp > Date.now() ? entry.t : null;
  } catch {
    return null;
  }
};

/** Audit M2/L8: forget host and owner tokens whose drops or rooms can no longer exist. */
export const sweepExpiredTokens = (now = Date.now()) => {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("droplr:host:")) continue;
      const raw = localStorage.getItem(key);
      // Pre-audit tokens have no expiry: give them the longest a room can live, from now.
      if (raw && !raw.startsWith("{")) localStorage.setItem(key, JSON.stringify({ t: raw, exp: now + ROOM_MAX_MS.inbox }));
      else if (!(readHost(raw)?.exp > now)) localStorage.removeItem(key);
    }
    const owners = JSON.parse(localStorage.getItem("droplr:owner-tokens") || "{}");
    const live = Object.fromEntries(Object.entries(owners).filter(([, entry]) => entry?.exp > now));
    localStorage.setItem("droplr:owner-tokens", JSON.stringify(live));
  } catch {
    // storage unavailable or damaged: nothing to sweep
  }
};

/**
 * `room`: a room code; its host token (if this device has one) goes along.
 * A dropped connection ("Failed to fetch") is retried once for reads and for `retry` calls
 * (safe to repeat), then reported in plain words.
 */
async function call(path, { method = "GET", body, token, room, retry = method === "GET" } = {}) {
  const hostToken = hostTokenFor(room);
  const send = () =>
    fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { "X-Owner-Token": token } : {}),
        ...(hostToken ? { "X-Host-Token": hostToken } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  let response;
  try {
    response = await send().catch(async (err) => {
      if (!retry) throw err;
      await new Promise((resolve) => setTimeout(resolve, 800));
      return send();
    });
  } catch {
    throw new ApiError("Couldn't reach Droplr. Check your connection, or turn off ad or tracker blocking for this site, then try again.", 0, "NETWORK");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.message || "Something went wrong", response.status, data.code);
  return data;
}

/** F04: WebSocket URL for live events at this place. */
// F12: an inbox socket needs the receiver's token, and sockets can't carry headers.
export const streamUrl = (where) => {
  const host = where.inbox && hostTokenFor(where.room);
  return `${config.apiUrl.replace(/^http/, "ws")}/ws?${query(where)}${host ? `&host=${encodeURIComponent(host)}` : ""}`;
};

/** Returns { drops, room? }; room is the latest room info (its expiry moves with activity). */
export const listDrops = (where) => call(`/drops?${query(where)}`, { room: where.room });

/** text: plaintext, or { ciphertext, e2e? } for Private rooms ("room") and receive links ("inbox"). */
export const createText = (where, text) =>
  call("/drops/text", {
    method: "POST",
    room: where.room,
    body: { ...placeBody(where), ...(typeof text === "string" ? { text } : { e2e: text.e2e ?? "room", ciphertext: text.ciphertext }) },
  });

/** meta: { name, mime, size }, { e2e: "password", salt, size } or { e2e: "room", size } */
/**
 * Audit M4: upload and download links come from the API but are only followed if they point at
 * our R2 bucket over HTTPS, so a tampered response can't send bytes elsewhere or run a javascript: URL.
 */
const STORAGE_HOST = "482ecc90733695a7a5d4f4a604c21361.r2.cloudflarestorage.com"; // our bucket only
export const storageUrl = (url) => {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (parsed?.protocol !== "https:" || parsed.hostname !== STORAGE_HOST) {
    throw new ApiError("The server sent an unexpected link, so nothing was transferred", 0, "BAD_LINK");
  }
  return parsed.href;
};

export const createFile = (where, meta) =>
  call("/drops/file", { method: "POST", room: where.room, body: { ...placeBody(where), ...meta } }).then((d) => ({
    ...d,
    uploadUrl: storageUrl(d.uploadUrl),
  }));

export const confirmFile = (id, where, token) =>
  call(`/drops/${id}/confirm?${query(where)}`, { method: "POST", token });

export const downloadUrl = (id, where) =>
  call(`/drops/${id}/download?${query(where)}`, { method: "POST", room: where.room }).then((d) => storageUrl(d.url));

export const deleteDrop = (id, where, token) =>
  call(`/drops/${id}?${query(where)}`, { method: "DELETE", token, room: where.room });

export const createRoom = async (mode, hostOnly = false) => {
  // Retrying at worst leaves an empty room behind, which expires on its own.
  const { room, hostToken } = await call("/rooms", { method: "POST", body: { mode, hostOnly }, retry: true });
  try {
    const exp = room.createdAt + (mode === "inbox" ? ROOM_MAX_MS.inbox : ROOM_MAX_MS.other);
    localStorage.setItem(hostKey(room.code), JSON.stringify({ t: hostToken, exp }));
  } catch {
    // private mode: the room works, this device just isn't its host after a reload
  }
  return room;
};

/** Room info plus `host`: true when this device holds the room's host token. */
export const getRoom = (code) =>
  call(`/rooms/${encodeURIComponent(code)}`, { room: code }).then((d) => ({ ...d.room, host: d.host }));

/** F08 host controls. patch: { hostOnly?, pinnedDropId? } */
export const updateRoom = (code, patch) =>
  call(`/rooms/${encodeURIComponent(code)}`, { method: "PATCH", body: patch, room: code }).then((d) => d.room);

export const endRoom = async (code) => {
  await call(`/rooms/${encodeURIComponent(code)}`, { method: "DELETE", room: code });
  try {
    localStorage.removeItem(hostKey(code));
  } catch {
    // nothing to clean up
  }
};

/** PUT to a presigned R2 URL with progress. Returns { promise, abort }. */
export function putWithProgress(url, body, contentType, onProgress) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve, reject) => {
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new ApiError("Upload failed", xhr.status)));
    xhr.onerror = () => reject(new ApiError("Upload failed, check your connection", 0));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    xhr.send(body);
  });
  return { promise, abort: () => xhr.abort() };
}
