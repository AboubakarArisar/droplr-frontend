// Audit H3: the CSP in public/_headers (and vercel.json) must allow exactly the inline scripts in index.html.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const inlineHashes = [...read("index.html").matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
  ([, body]) => `'sha256-${createHash("sha256").update(body).digest("base64")}'`
);
const cspOf = (text) => text.match(/Content-Security-Policy"?\s*[:,]\s*(?:"value":\s*)?"?([^"\n]+)/)[1];

for (const file of ["public/_headers", "vercel.json"]) {
  test(`H3: ${file} has a CSP that allows the inline scripts and nothing third-party`, () => {
    const csp = cspOf(read(file));
    const scriptSrc = csp.match(/script-src ([^;]+)/)[1].trim().split(/\s+/);
    assert.deepEqual(scriptSrc.sort(), ["'self'", ...inlineHashes].sort());
    // object-src blob: only: a full-page PDF preview is a blob: plugin document under our CSP.
    for (const directive of ["frame-ancestors 'none'", "object-src blob:;", "base-uri 'none'", "default-src 'self'"]) {
      assert.ok(csp.includes(directive), directive);
    }
    assert.ok(!/unsafe-eval|cloudflareinsights|\*/.test(csp));
  });
}
