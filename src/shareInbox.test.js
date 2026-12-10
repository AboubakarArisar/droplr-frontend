import { test } from "node:test";
import assert from "node:assert/strict";
import { joinShared } from "./shareInbox.js";

test("url already inside text is not repeated", () => {
  assert.equal(joinShared({ title: "", text: "Look at this https://a.com/x", url: "https://a.com/x" }), "Look at this https://a.com/x");
});

test("title, text and url each on a line", () => {
  assert.equal(joinShared({ title: "Agenda", text: "for Monday", url: "https://a.com" }), "Agenda\nfor Monday\nhttps://a.com");
});

test("title equal to the url is dropped; empty fields give empty text", () => {
  assert.equal(joinShared({ title: "https://a.com", url: "https://a.com" }), "https://a.com");
  assert.equal(joinShared({}), "");
});
