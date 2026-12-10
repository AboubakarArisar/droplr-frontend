// Audit M2: a receive link's private key is a non-exportable CryptoKey kept in IndexedDB.
// Script in the page can use it while the page is open, but can never read the key out, so it
// can't be copied off the device. Records: { privateKey, pub, expiresAt } keyed by inbox code.
import { importPrivateKey } from "./crypto";

const LEGACY = (code) => `droplr:inbox:${code}`; // JWK in localStorage, before audit M2
const STORE = "inbox";

const db = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("droplr-keys", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async (mode, action) => {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  }).finally(() => database.close());
};

export const saveInboxKey = (code, record) => run("readwrite", (store) => store.put(record, code));

export const forgetInboxKey = async (code) => {
  localStorage.removeItem(LEGACY(code));
  await run("readwrite", (store) => store.delete(code));
};

/** The record for this inbox, moving a legacy localStorage JWK over first. null if this device has none. */
export async function loadInboxKey(code) {
  const stored = await run("readonly", (store) => store.get(code));
  if (stored) {
    localStorage.removeItem(LEGACY(code));
    return stored;
  }
  let legacy = null;
  try {
    legacy = JSON.parse(localStorage.getItem(LEGACY(code)));
  } catch {
    // unreadable: treated as missing
  }
  if (!legacy?.priv || !legacy.pub) return null;
  const record = { privateKey: await importPrivateKey(legacy.priv), pub: legacy.pub, expiresAt: Date.now() + 24 * 3_600_000 };
  await saveInboxKey(code, record);
  localStorage.removeItem(LEGACY(code)); // the exportable copy is gone once the safe one exists
  return record;
}

/** Deletes keys of receive links that have expired; moves any exportable legacy key over first. */
export async function sweepInboxKeys(now = Date.now()) {
  const legacy = Object.keys(localStorage).filter((key) => key.startsWith("droplr:inbox:"));
  for (const key of legacy) await loadInboxKey(key.slice("droplr:inbox:".length)).catch(() => localStorage.removeItem(key));
  await run("readwrite", (store) => {
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (!(cursor.value?.expiresAt > now)) cursor.delete();
      cursor.continue();
    };
    return req;
  });
}
