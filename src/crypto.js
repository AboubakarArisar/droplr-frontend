// Spec F10: password drops are encrypted here, in the browser. The server never sees
// the password, the key, the file name or the content.
// Format: "DRP1" (4 B) | IV (12 B) | AES-GCM( header_len (4 B) | header JSON | content )
// ponytail: whole file in memory (Web Crypto has no streaming AES-GCM); fine to 100 MB,
// switch to 1 MiB chunks ("DRP2") if low-end phones run out of memory.

const MAGIC = new TextEncoder().encode("DRP1");
const ITERATIONS = 600_000;

export class WrongPassword extends Error {}

export const b64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64url = (s) =>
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
  const headLength = new DataView(plain.buffer).getUint32(0);
  const header = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + headLength)));
  return { header, content: plain.slice(4 + headLength) };
}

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
