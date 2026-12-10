import { config } from "./config";

// Client for droplr-api (Cloudflare Worker). `loc` is { lat, lng, acc }.
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const query = ({ lat, lng, acc }) =>
  new URLSearchParams({ lat, lng, ...(acc ? { acc: Math.min(5000, Math.round(acc)) } : {}) });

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
  if (!response.ok) throw new ApiError(data.message || "Something went wrong", response.status);
  return data;
}

export const listDrops = (loc) => call(`/drops?${query(loc)}`).then((d) => d.drops);

export const createText = (loc, text) =>
  call("/drops/text", { method: "POST", body: { lat: loc.lat, lng: loc.lng, text } });

/** meta: { name, mime, size } or { e2e: "password", salt, size } */
export const createFile = (loc, meta) =>
  call("/drops/file", { method: "POST", body: { lat: loc.lat, lng: loc.lng, ...meta } });

export const confirmFile = (id, loc, token) =>
  call(`/drops/${id}/confirm?${query(loc)}`, { method: "POST", token });

export const downloadUrl = (id, loc) =>
  call(`/drops/${id}/download?${query(loc)}`, { method: "POST" }).then((d) => d.url);

export const deleteDrop = (id, loc, token) =>
  call(`/drops/${id}?${query(loc)}`, { method: "DELETE", token });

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
