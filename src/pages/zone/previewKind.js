// F07 AC-7: types we show inline. Audit C1: only these exact types, whatever the name says.
// A preview blob gets its URL on our own origin, so a type a browser runs as a page (HTML, SVG,
// XML, ...) would run as Droplr. Anything not listed here is download-only.
const PREVIEW = {
  "image/png": "image", "image/jpeg": "image", "image/gif": "image", "image/webp": "image", "image/avif": "image", "image/bmp": "image",
  "video/mp4": "video", "video/webm": "video", "video/quicktime": "video",
  "audio/mpeg": "audio", "audio/mp4": "audio", "audio/wav": "audio", "audio/ogg": "audio", "audio/webm": "audio", "audio/aac": "audio", "audio/flac": "audio",
  "application/pdf": "pdf",
  "text/plain": "text", "text/csv": "text", "text/markdown": "text", "application/json": "text",
};
const NEVER = ["svg", "svgz", "html", "htm", "xhtml", "xht", "xml", "xsl", "mht", "mhtml"];
// Text is decoded into a <pre>, never handed to the browser as a document, so its name is enough.
const TEXT_EXTENSIONS = ["txt", "md", "csv", "json", "log"];

/** "Image/PNG; charset=x" → "image/png". */
export const cleanMime = (mime) => String(mime ?? "").split(";")[0].trim().toLowerCase();

export const previewKind = (mime = "", name = "") => {
  const extension = String(name ?? "").replace(/[.\s]+$/, "").split(".").pop().toLowerCase();
  if (NEVER.includes(extension)) return null;
  return PREVIEW[cleanMime(mime)] ?? (TEXT_EXTENSIONS.includes(extension) ? "text" : null);
};
