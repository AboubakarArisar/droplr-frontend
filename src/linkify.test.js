import { test } from "node:test";
import assert from "node:assert/strict";
import { linkify } from "./linkify.js";

test("plain text stays one piece", () => {
  assert.deepEqual(linkify("no links here"), [{ text: "no links here" }]);
});

test("several urls, trailing punctuation left out", () => {
  assert.deepEqual(linkify("Slides: https://a.com/x. Also http://b.org/y?q=1!"), [
    { text: "Slides: " },
    { href: "https://a.com/x" },
    { text: ". Also " },
    { href: "http://b.org/y?q=1" },
    { text: "!" },
  ]);
});

test("balanced parentheses stay in the link", () => {
  assert.deepEqual(linkify("(see https://en.wikipedia.org/wiki/Foo_(bar))"), [
    { text: "(see " },
    { href: "https://en.wikipedia.org/wiki/Foo_(bar)" },
    { text: ")" },
  ]);
});

test("javascript: and markup never become links", () => {
  const parts = linkify('javascript:alert(1) <a href="https://x.y">x</a> <img src=x onerror=alert(1)>');
  assert.equal(parts.filter((p) => p.href).length, 1);
  assert.equal(parts.find((p) => p.href).href, "https://x.y");
  assert.ok(parts.every((p) => !p.href || /^https?:\/\//.test(p.href)));
});
