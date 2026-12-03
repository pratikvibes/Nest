/* Tiny IndexedDB wrapper for local (browser-only) mode.
   Two stores: `kv` (the library and the people data, as plain objects) and `blobs` (the photo / video files and their previews, keyed by a number). */
const DB_NAME = 'nest-local';
const DB_VERSION = 1;
let dbp = null;

export function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser does not allow local storage (IndexedDB is unavailable).'));
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => {
        r.result.onversionchange = () => { r.result.close(); dbp = null; };
        resolve(r.result);
      };
      r.onerror = () => { dbp = null; reject(r.error || new Error('Could not open local storage.')); };
      r.onblocked = () => { dbp = null; reject(new Error('Local storage is blocked by another tab. Close other Nest tabs and reload.')); };
    });
  }
  return dbp;
}

const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const done = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Local storage write was aborted.')); });

export async function kvGet(key) {
  const db = await openDb();
  return req(db.transaction('kv', 'readonly').objectStore('kv').get(key));
}
export async function kvSet(key, value) {
  const db = await openDb();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, key);
  return done(tx);
}
export async function blobPut(id, blob) {
  const db = await openDb();
  const tx = db.transaction('blobs', 'readwrite');
  tx.objectStore('blobs').put(blob, id);
  return done(tx);
}
export async function blobGet(id) {
  const db = await openDb();
  return req(db.transaction('blobs', 'readonly').objectStore('blobs').get(Number(id)));
}
/* Many files in one transaction. Returns Map(id -> Blob) for the ones that exist. */
export async function blobGetMany(ids) {
  const db = await openDb();
  const store = db.transaction('blobs', 'readonly').objectStore('blobs');
  const out = new Map();
  await Promise.all(ids.map((id) => req(store.get(Number(id))).then((b) => { if (b) out.set(Number(id), b); }).catch(() => {})));
  return out;
}
export async function blobDelMany(ids) {
  if (!ids.length) return;
  const db = await openDb();
  const tx = db.transaction('blobs', 'readwrite');
  const store = tx.objectStore('blobs');
  ids.forEach((id) => store.delete(Number(id)));
  return done(tx);
}
export async function blobKeys() {
  const db = await openDb();
  return req(db.transaction('blobs', 'readonly').objectStore('blobs').getAllKeys());
}
export async function wipeEverything() {
  const db = await openDb();
  const tx = db.transaction(['kv', 'blobs'], 'readwrite');
  tx.objectStore('kv').clear();
  tx.objectStore('blobs').clear();
  return done(tx);
}
