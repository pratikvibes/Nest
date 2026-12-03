/* The photo / video files of local mode. Each file is saved in IndexedDB under a number (the same role a Telegram message id has in the
   normal deployment: `tgMsgId` / `thumbMsgId` in the photo records point at these). The browser shows them through blob: URLs. */
import { blobDelMany, blobGet, blobGetMany, blobPut } from './idb';

const URLS = new Map(); // id -> blob: URL (kept for the whole visit; the files themselves stay on disk)

const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', avif: 'image/avif' };

/* Make sure the file carries a type the browser can play. iPhone .mov (H.264) plays fine when it is typed as mp4. */
function typed(blob, name, mime) {
  let t = blob.type || mime || '';
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (!t || t === 'application/octet-stream') t = MIME[ext] || t;
  if (t === 'video/quicktime') t = 'video/mp4';
  return t && t !== blob.type ? new Blob([blob], { type: t }) : blob;
}

/* Time-based number (so two tabs never clash, and old unused files can be told apart by age). */
let lastId = 0;
export const newBlobId = () => { const id = Math.max(Date.now() * 1000 + Math.floor(Math.random() * 1000), lastId + 1); lastId = id; return id; }; // always increasing, so two files saved in the same millisecond never clash
export const blobAgeMs = (id) => Date.now() - Math.floor(Number(id) / 1000);

export async function putBlob(blob, name, mime) {
  const id = newBlobId();
  const b = typed(blob, name, mime);
  try {
    await blobPut(id, b);
  } catch (e) {
    const quota = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message)));
    throw new Error(quota ? 'This browser has run out of storage space. Delete some photos or back up and free space.' : 'Could not save the file in this browser.');
  }
  URLS.set(id, URL.createObjectURL(b));
  return id;
}

export const urlOf = (id) => (id ? URLS.get(Number(id)) || null : null);

/* Create blob: URLs for files that do not have one yet (one database transaction for all of them). */
export async function ensureUrls(ids) {
  const need = [...new Set(ids.filter(Boolean).map(Number))].filter((id) => !URLS.has(id));
  if (!need.length) return;
  const found = await blobGetMany(need);
  for (const [id, b] of found) URLS.set(id, URL.createObjectURL(b));
}

export const getBlob = (id) => blobGet(id);

export async function removeBlobs(ids, revokeAfter = 10000) {
  const list = [...new Set(ids.filter(Boolean).map(Number))];
  if (!list.length) return;
  await blobDelMany(list).catch(() => {});
  setTimeout(() => { list.forEach((id) => { const u = URLS.get(id); if (u) { URL.revokeObjectURL(u); URLS.delete(id); } }); }, revokeAfter);
}
