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
/** F12 AC-1: a receive link's private key stays in this browser, next to its host token. */
export const inboxKeysKey = (code) => `droplr:inbox:${code}`;

export const hostTokenFor = (code) => {
  try {
    return code ? localStorage.getItem(hostKey(code)) : null;
  } catch {
    return null;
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
export const createFile = (where, meta) =>
  call("/drops/file", { method: "POST", room: where.room, body: { ...placeBody(where), ...meta } });

export const confirmFile = (id, where, token) =>
  call(`/drops/${id}/confirm?${query(where)}`, { method: "POST", token });

export const downloadUrl = (id, where) =>
  call(`/drops/${id}/download?${query(where)}`, { method: "POST", room: where.room }).then((d) => d.url);

export const deleteDrop = (id, where, token) =>
  call(`/drops/${id}?${query(where)}`, { method: "DELETE", token, room: where.room });

export const createRoom = async (mode, hostOnly = false) => {
  // Retrying at worst leaves an empty room behind, which expires on its own.
  const { room, hostToken } = await call("/rooms", { method: "POST", body: { mode, hostOnly }, retry: true });
  try {
    localStorage.setItem(hostKey(room.code), hostToken);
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
