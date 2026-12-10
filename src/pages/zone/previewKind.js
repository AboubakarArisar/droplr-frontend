// F07 AC-7: types we show inline. SVG and HTML are never rendered (they can run code).
export const previewKind = (mime = "", name = "") => {
  const extension = name.split(".").pop().toLowerCase();
  if (mime === "image/svg+xml" || ["svg", "html", "htm"].includes(extension)) return null;
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf" || extension === "pdf") return "pdf";
  if (mime.startsWith("text/") || ["txt", "md", "csv", "json", "log"].includes(extension)) return "text";
  return null;
};
