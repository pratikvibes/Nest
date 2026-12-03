import { isLocalMode } from './mode';
import { putBlob, urlOf } from './local/blobs';

/* Browser side of uploads: make a small preview, then push the file to /api/media/upload (which stores it in Telegram).
   In local mode (no env attached) the file is saved in this browser instead (IndexedDB) and the number it gets plays the role of the Telegram message id. */

export const MAX_BYTES = 2 * 1024 * 1024 * 1024; // Telegram's limit per file
export const isVideo = (f) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name);
export const isImage = (f) => f.type.startsWith('image/');
/* The sentence shown when a file is over the limit. */
export const limitNote = () => (isLocalMode() ? 'This browser-only nest takes files up to 2 GB, so the bigger ones were skipped.' : 'Telegram takes files up to 2 GB, so the bigger ones were skipped.');

const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob((b) => res(b), type, q));

function drawScaled(source, sw, sh, max) {
  const scale = Math.min(1, max / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(source, 0, 0, w, h);
  return { canvas: c, w, h };
}

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  } finally { URL.revokeObjectURL(url); }
}

/* Keep the original photo so server-side extraction can inspect ALL metadata, not only
   the subset the browser understands. Canvas is used only for the private preview. */
export async function prepareImage(file) {
  try {
    const img = await loadImage(file);
    const w = img.naturalWidth, h = img.naturalHeight;
    const thumb = await toBlob(drawScaled(img, w, h, 320).canvas, 'image/jpeg', 0.72);
    return { main: file, mime: file.type || 'image/jpeg', name: file.name, w, h, thumb };
  } catch (e) {
    return { main: file, mime: file.type || 'image/jpeg', name: file.name, w: 1600, h: 1200, thumb: null };
  }
}

/* A poster frame, the size and the length of a video, read in the browser. `src` is a blob: URL or a same-origin URL. null if the browser can't decode it. */
export function grabPoster(src, timeout = 15000) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'auto'; v.muted = true; v.playsInline = true;
    let done = false;
    const finish = (val) => { if (done) return; done = true; clearTimeout(timer); v.removeAttribute('src'); v.load(); resolve(val); };
    const timer = setTimeout(() => finish(null), timeout);
    v.onerror = () => finish(null);
    v.onloadedmetadata = () => { v.currentTime = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(1, v.duration / 2) : 0.1; };
    v.onseeked = async () => {
      try {
        const W = v.videoWidth, H = v.videoHeight;
        if (!W || !H) return finish(null);
        const thumb = await toBlob(drawScaled(v, W, H, 640).canvas, 'image/jpeg', 0.74);
        finish(thumb ? { w: W, h: H, duration: Number.isFinite(v.duration) ? v.duration : null, thumb } : null);
      } catch (e) { finish(null); }
    };
    v.src = src;
  });
}

/* Just the length (seconds) of a video, from its metadata. null if the browser can't read it. */
export function readDuration(src, timeout = 20000) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true;
    let done = false;
    const finish = (val) => { if (done) return; done = true; clearTimeout(timer); v.removeAttribute('src'); v.load(); resolve(val); };
    const timer = setTimeout(() => finish(null), timeout);
    v.onerror = () => finish(null);
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null);
    v.src = src;
  });
}

/* Video: stored untouched. We only grab a poster frame, the size and the length. */
export async function prepareVideo(file) {
  const fallback = { main: file, mime: file.type || 'video/mp4', name: file.name, w: 1280, h: 720, duration: null, thumb: null };
  const url = URL.createObjectURL(file);
  try {
    const r = await grabPoster(url, 15000);
    return r ? { ...fallback, ...r } : fallback;
  } finally { URL.revokeObjectURL(url); }
}

const PART = 24 * 1024 * 1024; // each request carries at most this much

/* Sends the bytes in parts. onPct gets 0-100: the first half is browser to server, the second half is server to Telegram. */
async function sendBlob(blob, name, mime, onPct, extra = '') {
  if (isLocalMode()) {
    onPct && onPct(15);
    const msgId = await putBlob(blob, name, mime);
    onPct && onPct(100);
    return { msgId, size: blob.size };
  }
  const uploadId = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  let up = 0, tg = 0;
  const report = () => onPct && onPct(Math.min(99, Math.round(up * 0.5 + tg * 0.5)));
  const poll = blob.size > 2 * 1024 * 1024
    ? setInterval(async () => {
        try { const r = await fetch(`/api/media/progress/${uploadId}`, { cache: 'no-store' }); const d = await r.json(); tg = d.pct || 0; report(); } catch (e) {}
      }, 900)
    : null;

  const putPart = (slice, offset, last, onBytes) => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/media/upload?uploadId=${uploadId}&name=${encodeURIComponent(name)}&offset=${offset}&last=${last ? 1 : 0}${extra}`);
    xhr.setRequestHeader('Content-Type', mime || 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onBytes(e.loaded); };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(Object.assign(new Error(data.error || `Upload failed (${xhr.status})`), { fatal: xhr.status >= 400 && xhr.status < 500 }));
    };
    xhr.onerror = () => reject(new Error('No connection while uploading.'));
    xhr.send(slice);
  });

  try {
    const total = blob.size;
    let offset = 0;
    let result = {};
    do {
      const end = Math.min(total, offset + PART);
      const last = end >= total;
      let attempt = 0;
      for (;;) {
        try {
          result = await putPart(blob.slice(offset, end), offset, last, (loaded) => { up = ((offset + loaded) / total) * 100; report(); });
          break;
        } catch (e) {
          if (e.fatal || ++attempt >= 3) throw e;
          await new Promise((r) => setTimeout(r, 800 * attempt)); // brief pause, then retry this part
        }
      }
      up = (end / total) * 100; report();
      offset = end;
    } while (offset < total);
    if (!result.msgId) throw new Error('Upload failed.');
    onPct && onPct(100);
    return result;
  } finally {
    if (poll) clearInterval(poll);
  }
}

/* Prepares and uploads one file (and its preview). Returns what the library needs to record it. */
export async function uploadMedia(file, onPct, opts = {}) {
  const video = isVideo(file);
  const asQ = opts.as ? `&as=${encodeURIComponent(opts.as)}` : ''; // secret login-page upload: no session, goes to this person's lobby
  const p = video ? await prepareVideo(file) : await prepareImage(file);
  const mainShare = p.thumb ? 0.92 : 1;
  const extra = (video ? `&video=1&w=${p.w || 0}&h=${p.h || 0}&dur=${p.duration || 0}` : '') + asQ;
  // The small preview travels at the same time as the main file (it used to wait until the main file was finished).
  const thumbJob = p.thumb ? sendBlob(p.thumb, 'preview.jpg', 'image/jpeg', undefined, asQ).then((r) => r.msgId).catch(() => null) : Promise.resolve(null);
  let uploaded;
  try {
    uploaded = await sendBlob(p.main, p.name, p.mime, (x) => onPct && onPct(x * mainShare), extra);
  } catch (e) { thumbJob.catch(() => {}); throw e; }
  const thumbMsgId = await thumbJob;
  onPct && onPct(100);
  const local = isLocalMode() ? { u: urlOf(uploaded.msgId), tu: thumbMsgId ? urlOf(thumbMsgId) : null } : {}; // local mode: where the browser finds the saved files
  return { tgMsgId: uploaded.msgId, thumbMsgId, kind: video ? 'video' : 'image', mime: p.mime, name: p.name, size: p.main.size, w: p.w, h: p.h, duration: p.duration ?? null, ...local };
}

/* Uploads several files at once (default 3 at a time; more would only trip Telegram's rate limits). Results come back in the same order as `files`:
   { ok: true, value } or { ok: false, error }. onState(i, 'live' | 'done' | 'fail') and onPct(i, 0-100) report each file. */
export async function uploadMany(files, { limit = 3, as, onState, onPct } = {}) {
  const res = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      onState && onState(i, 'live');
      try {
        res[i] = { ok: true, value: await uploadMedia(files[i], (x) => onPct && onPct(i, Math.round(x)), as ? { as } : {}) };
        onState && onState(i, 'done');
      } catch (e) {
        res[i] = { ok: false, error: (e && e.message) || 'Upload failed.' };
        onState && onState(i, 'fail');
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, files.length) }, worker));
  return res;
}

/* Uploads a preview image on its own (used to give an existing video the poster it was missing). Returns the message id. */
export const uploadThumb = (blob) => sendBlob(blob, 'preview.jpg', 'image/jpeg').then((r) => r.msgId);