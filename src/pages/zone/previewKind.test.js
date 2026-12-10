// Audit C1 regression: a stranger's file must never preview as something that runs script.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanMime, previewKind } from "./previewKind.js";

test("C1 preview: never previews a .pdf name with a runnable type", () => {
  for (const mime of ["text/html", "application/xhtml+xml", "text/xml", "Image/SVG+xml", "image/svg+xml; charset=utf-8"]) {
    assert.notEqual(previewKind(mime, "invoice.pdf"), "pdf", mime);
    assert.ok(!["pdf", "image", "video", "audio"].includes(previewKind(mime, "invoice.pdf")), mime);
  }
});

test("C1 preview: only treats exactly application/pdf as a PDF", () => {
  assert.equal(previewKind("application/pdf", "invoice.pdf"), "pdf");
  assert.equal(previewKind("Application/PDF; x=1", "doc"), "pdf");
  assert.equal(previewKind("application/octet-stream", "invoice.pdf"), null);
});

test("C1 preview: refuses SVG and HTML whatever the type or trailing dots", () => {
  assert.equal(previewKind("image/png", "x.svg"), null);
  assert.equal(previewKind("image/png", "x.html."), null);
  assert.equal(previewKind("IMAGE/SVG+XML", "x.png"), null);
});

test("C1 preview: survives non-string input from a decrypted header", () => {
  assert.equal(previewKind({}, { a: 1 }), null);
  assert.equal(cleanMime(null), "");
});

test("C1 preview: keeps the normal previews working", () => {
  assert.equal(previewKind("image/jpeg", "a.jpg"), "image");
  assert.equal(previewKind("video/mp4", "a.mp4"), "video");
  assert.equal(previewKind("", "notes.md"), "text");
  assert.equal(previewKind("application/vnd.ms-excel", "a.csv"), "text");
});
