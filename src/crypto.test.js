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

test("room keys encrypt text and files; another room's key can't read them", async () => {
  const { newRoomKey, importRoomKey, encryptText, decryptText } = await import("./crypto.js");
  const raw = newRoomKey();
  assert.match(raw, /^[A-Za-z0-9_-]{43}$/);
  const key = await importRoomKey(raw);
  const long = "é".repeat(10_000); // the largest text drop, 20 KB of UTF-8
  const sealed = await encryptText(key, long);
  assert.match(sealed, /^[A-Za-z0-9_-]+$/);
  assert.ok(sealed.length < 60_000); // what the API accepts
  assert.equal(await decryptText(key, sealed), long);
  await assert.rejects(decryptText(await importRoomKey(newRoomKey()), sealed), WrongPassword);
  await assert.rejects(importRoomKey("too-short"));
});

// F12 receive links
import { exportPrivateKey, exportPublicKey, importPrivateKey, importPublicKey, newInboxKeys, openFromInbox, sealForInbox } from "./crypto.js";

test("inbox: the receiver opens what a sender sealed, after the keys travel as text", async () => {
  const keys = await newInboxKeys();
  const pub = await importPublicKey(await exportPublicKey(keys.publicKey)); // as read from the link
  const priv = await importPrivateKey(await exportPrivateKey(keys.privateKey)); // as read from storage
  const sealed = await sealForInbox(pub, header, content);
  assert.equal(new TextDecoder().decode(sealed.slice(0, 4)), "DRPI");
  const { header: h, content: c } = await openFromInbox(priv, sealed);
  assert.deepEqual(h, header);
  assert.deepEqual(new Uint8Array(c), content);
});

test("inbox: another key can't open it, and a changed byte is caught", async () => {
  const keys = await newInboxKeys();
  const other = await newInboxKeys();
  const sealed = await sealForInbox(keys.publicKey, header, content);
  await assert.rejects(openFromInbox(other.privateKey, sealed));
  const tampered = sealed.slice();
  tampered[tampered.length - 1] ^= 1;
  await assert.rejects(openFromInbox(keys.privateKey, tampered));
});

test("inbox: two sealings of the same file differ (fresh ephemeral key each time)", async () => {
  const keys = await newInboxKeys();
  const a = await sealForInbox(keys.publicKey, header, content);
  const b = await sealForInbox(keys.publicKey, header, content);
  assert.notDeepEqual(a.slice(4, 69), b.slice(4, 69));
  await assert.rejects(importPublicKey("AAAA"));
});
