// F07 AC-1: thumbnails are made here, in the sender's browser. The server only stores the bytes.
import { b64url } from "./crypto";

const SIDE = 160;
// 11 KB leaves room for the DRP1 envelope (≈ 50 B) when a room encrypts it, under the API's 16,384 chars.
const MAX_BYTES = 11 * 1024;

const encode = (canvas, type, quality) =>
  canvas.convertToBlob
    ? canvas.convertToBlob({ type, quality })
    : new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/** Image file → thumbnail bytes (WebP, JPEG where WebP can't be encoded), or null. Never throws. */
export async function makeThumb(file) {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas =
      typeof OffscreenCanvas === "function"
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    for (const [type, quality] of [["image/webp", 0.6], ["image/webp", 0.4], ["image/jpeg", 0.5]]) {
      const blob = await encode(canvas, type, quality);
      // Safari falls back to PNG when it can't write WebP; that is usually too big, so try the next.
      if (blob && blob.type === type && blob.size <= MAX_BYTES) return new Uint8Array(await blob.arrayBuffer());
    }
  } catch {
    // Undecodable here (e.g. HEIC on desktop Chrome): the card keeps its icon.
  }
  return null;
}

/** Thumbnail bytes → an <img> src. Browsers sniff the real image type; nothing here runs as markup (AC-5). */
export const thumbSrc = (bytes) => `data:image/webp;base64,${b64url(bytes).replace(/-/g, "+").replace(/_/g, "/")}`;
