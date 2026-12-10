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

async function call(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${config.apiUrl}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { "X-Owner-Token": token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.message || "Something went wrong", response.status, data.code);
  return data;
}

/** F04: WebSocket URL for live events at this place. */
export const streamUrl = (where) => `${config.apiUrl.replace(/^http/, "ws")}/ws?${query(where)}`;

/** Returns { drops, room? }; room is the latest room info (its expiry moves with activity). */
export const listDrops = (where) => call(`/drops?${query(where)}`);

/** text: plaintext, or { ciphertext } for Private rooms. */
export const createText = (where, text) =>
  call("/drops/text", {
    method: "POST",
    body: { ...placeBody(where), ...(typeof text === "string" ? { text } : { e2e: "room", ciphertext: text.ciphertext }) },
  });

/** meta: { name, mime, size }, { e2e: "password", salt, size } or { e2e: "room", size } */
export const createFile = (where, meta) =>
  call("/drops/file", { method: "POST", body: { ...placeBody(where), ...meta } });

export const confirmFile = (id, where, token) =>
  call(`/drops/${id}/confirm?${query(where)}`, { method: "POST", token });

export const downloadUrl = (id, where) =>
  call(`/drops/${id}/download?${query(where)}`, { method: "POST" }).then((d) => d.url);

export const deleteDrop = (id, where, token) =>
  call(`/drops/${id}?${query(where)}`, { method: "DELETE", token });

export const createRoom = (mode) =>
  call("/rooms", { method: "POST", body: { mode } }).then((d) => d.room);

export const getRoom = (code) => call(`/rooms/${encodeURIComponent(code)}`).then((d) => d.room);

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
