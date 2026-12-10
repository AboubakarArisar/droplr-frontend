// Run with: node --test src/crypto.test.js  (Node has Web Crypto built in; no test framework needed)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WrongPassword,
  decryptFile,
  deriveKey,
  encryptFile,
  generatePassword,
  newSalt,
} from "./crypto.js";

const content = new TextEncoder().encode("top secret notes ✓");
const header = { name: "notes ✓.txt", mime: "text/plain" };

test("round trip restores the name, type and bytes", async () => {
  const salt = newSalt();
  const sealed = await encryptFile(await deriveKey("correct horse", salt), header, content.buffer);
  const { header: h, content: c } = await decryptFile(await deriveKey("correct horse", salt), sealed);
  assert.deepEqual(h, header);
  assert.deepEqual(c, content);
});

test("ciphertext contains neither the name nor the content", async () => {
  const sealed = await encryptFile(await deriveKey("pw-1234567", newSalt()), header, content.buffer);
  const text = new TextDecoder("latin1").decode(sealed);
  assert.ok(text.startsWith("DRP1"));
  assert.ok(!text.includes("notes"));
  assert.ok(!text.includes("secret"));
});

test("wrong password and tampering both fail", async () => {
  const salt = newSalt();
  const sealed = await encryptFile(await deriveKey("right-password", salt), header, content.buffer);
  await assert.rejects(decryptFile(await deriveKey("wrong-password", salt), sealed), WrongPassword);
  const tampered = sealed.slice();
  tampered[tampered.length - 1] ^= 1;
  await assert.rejects(decryptFile(await deriveKey("right-password", salt), tampered), WrongPassword);
});

test("same file and password encrypt differently each time (fresh IV)", async () => {
  const key = await deriveKey("same-password", newSalt());
  const a = await encryptFile(key, header, content.buffer);
  const b = await encryptFile(key, header, content.buffer);
  assert.notDeepEqual(a.slice(4, 16), b.slice(4, 16));
});

test("generated passwords are long, readable and unique", () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const p = generatePassword();
    assert.match(p, /^[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}$/);
    seen.add(p);
  }
  assert.equal(seen.size, 1000);
});

test("salts are 16 random bytes in base64url (what the API accepts)", () => {
  assert.match(newSalt(), /^[A-Za-z0-9_-]{22}$/);
});
