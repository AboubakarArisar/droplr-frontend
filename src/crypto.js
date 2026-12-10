// Spec F10: password drops are encrypted here, in the browser. The server never sees
// the password, the key, the file name or the content.
// Format: "DRP1" (4 B) | IV (12 B) | AES-GCM( header_len (4 B) | header JSON | content )
// ponytail: whole file in memory (Web Crypto has no streaming AES-GCM); fine to 100 MB,
// switch to 1 MiB chunks ("DRP2") if low-end phones run out of memory.

const MAGIC = new TextEncoder().encode("DRP1");
const ITERATIONS = 600_000;

export class WrongPassword extends Error {}

// Loop instead of String.fromCharCode(...bytes): spreading ~50 KB of ciphertext overflows the stack.
export const b64url = (bytes) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const fromB64url = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const newSalt = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

export async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: fromB64url(salt), iterations: ITERATIONS },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** header: { name, mime } of the original file. Returns the bytes to upload. */
export async function encryptFile(key, header, content) {
  const head = new TextEncoder().encode(JSON.stringify(header));
  const plain = new Uint8Array(4 + head.length + content.byteLength);
  new DataView(plain.buffer).setUint32(0, head.length);
  plain.set(head, 4);
  plain.set(new Uint8Array(content), 4 + head.length);

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));

  const out = new Uint8Array(MAGIC.length + iv.length + cipher.length);
  out.set(MAGIC, 0);
  out.set(iv, MAGIC.length);
  out.set(cipher, MAGIC.length + iv.length);
  return out;
}

/** Returns { header, content }. Throws WrongPassword if the key is wrong or the data was changed. */
export async function decryptFile(key, data) {
  const bytes = new Uint8Array(data);
  if (bytes.length < 32 || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new Error("Not a Droplr encrypted file");
  }
  let plain;
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(4, 16) }, key, bytes.slice(16))
    );
  } catch {
    throw new WrongPassword("Wrong password");
  }
  // Audit M5: the header is the sender's, so it's checked like any other untrusted input.
  const headLength = plain.length >= 4 ? new DataView(plain.buffer).getUint32(0) : -1;
  if (headLength < 0 || headLength > plain.length - 4) throw new Error("Damaged file");
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + headLength)));
  } catch {
    throw new Error("Damaged file");
  }
  return { header: cleanHeader(header), content: plain.slice(4 + headLength) };
}

const MIME_PATTERN = /^[\w.+-]+\/[\w.+-]+$/;
/** Audit M5: only a string name (≤ 255) and a well-formed type ever leave the decryptor. */
export const cleanHeader = (header) => {
  const name = typeof header?.name === "string" ? header.name.slice(0, 255) : "";
  const mime = typeof header?.mime === "string" ? header.mime.trim().toLowerCase() : "";
  return { name, mime: MIME_PATTERN.test(mime) ? mime : "application/octet-stream" };
};

// Spec F10 AC-6: ~59 bits, easy to read aloud, no look-alike characters (e.g. "k7qx-2mpt-r9vh").
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export function generatePassword() {
  const chars = [];
  while (chars.length < 12) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < 248 && chars.length < 12) chars.push(ALPHABET[byte % ALPHABET.length]); // 248 = 8 × 31, no bias
    }
  }
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export const MIN_PASSWORD_LENGTH = 10;

// Spec F10 AC-2 / F05: a Private room's key is 256 random bits, made in the host's browser and
// shared only in the link fragment (#k=...), which browsers never send to a server.
export const newRoomKey = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

export async function importRoomKey(encoded) {
  const raw = fromB64url(encoded);
  if (raw.length !== 32) throw new Error("Invalid room key");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Text drops in Private rooms: same DRP1 format, sent as base64url. */
export const encryptText = async (key, text) =>
  b64url(await encryptFile(key, { name: "", mime: "text/plain" }, new TextEncoder().encode(text)));

export const decryptText = async (key, encoded) =>
  new TextDecoder().decode((await decryptFile(key, fromB64url(encoded))).content);

// F12: receive links. The receiver's browser makes a P-256 key pair; only the public key goes in
// the link (fragment). Each item gets a fresh ephemeral key, so senders can't read each other's items.
// Format: "DRPI" (4 B) | ephemeral public key (65 B, raw) | DRP1 blob (key from ECDH + HKDF).
const INBOX_MAGIC = new TextEncoder().encode("DRPI");
const ECDH = { name: "ECDH", namedCurve: "P-256" };

// Audit M2: the private key can't be exported, so even script running in the page can't copy it
// out; it lives as a CryptoKey in IndexedDB (keystore.js). The public key is always exportable.
export const newInboxKeys = () => crypto.subtle.generateKey(ECDH, false, ["deriveBits"]);

export const exportPublicKey = async (key) => b64url(new Uint8Array(await crypto.subtle.exportKey("raw", key)));

export async function importPublicKey(encoded) {
  const raw = fromB64url(encoded);
  if (raw.length !== 65) throw new Error("Invalid receive link key");
  return crypto.subtle.importKey("raw", raw, ECDH, true, []);
}

/** Legacy (before audit M2): keys saved as JWK in localStorage; imported non-exportable once, then deleted. */
export const importPrivateKey = (jwk) => crypto.subtle.importKey("jwk", jwk, ECDH, false, ["deriveBits"]);

async function inboxKey(privateKey, publicKey, ephemeralRaw) {
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const hkdf = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: ephemeralRaw, info: new TextEncoder().encode("droplr inbox v1") },
    hkdf,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Encrypts for the receiver's public key. Same header/content shape as encryptFile. */
export async function sealForInbox(publicKey, header, content) {
  const ephemeral = await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  const ephemeralRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const body = await encryptFile(await inboxKey(ephemeral.privateKey, publicKey, ephemeralRaw), header, content);
  const out = new Uint8Array(INBOX_MAGIC.length + ephemeralRaw.length + body.length);
  out.set(INBOX_MAGIC, 0);
  out.set(ephemeralRaw, INBOX_MAGIC.length);
  out.set(body, INBOX_MAGIC.length + ephemeralRaw.length);
  return out;
}

/** Returns { header, content }. Throws if this isn't the receiver's key or the data was changed. */
export async function openFromInbox(privateKey, data) {
  const bytes = new Uint8Array(data);
  if (bytes.length < 69 + 32 || INBOX_MAGIC.some((b, i) => bytes[i] !== b)) throw new Error("Not a Droplr inbox item");
  const ephemeralRaw = bytes.slice(4, 69);
  const ephemeral = await crypto.subtle.importKey("raw", ephemeralRaw, ECDH, false, []);
  return decryptFile(await inboxKey(privateKey, ephemeral, ephemeralRaw), bytes.slice(69));
}
