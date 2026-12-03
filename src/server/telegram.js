/* Telegram storage over MTProto (no bot). Every photo / video lives as a document in one private channel;
   the database only keeps the message id. One persistent connection per server process.

   Env: TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION, TELEGRAM_CHAT_ID (the channel, e.g. -1001234567890) */
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/StringSession';
import { CustomFile } from 'telegram/client/uploads';
import bigInt from 'big-integer'; // GramJS wants this type for offsets, not native BigInt

const g = globalThis;
const S = (g.__nestTg = g.__nestTg || { client: null, channel: null, connecting: null, booted: false, docs: new Map() });
S.own = S.own || new Map(); // message ids this server uploaded itself (msgId -> time), so the channel scan does not mistake them for outside uploads

const API_ID = () => parseInt(process.env.TELEGRAM_API_ID || '', 10);
const API_HASH = () => process.env.TELEGRAM_API_HASH || '';
const SESSION = () => process.env.TELEGRAM_SESSION || '';
const CHAT = () => (process.env.TELEGRAM_CHAT_ID || '').replace(/^-100/, '');

export const telegramConfigured = () => Boolean(API_ID() && API_HASH() && SESSION() && CHAT());

function makeClient() {
  const c = new TelegramClient(new StringSession(SESSION()), API_ID(), API_HASH(), {
    connectionRetries: Infinity,
    retryDelay: 2000,
    autoReconnect: true,
    useWSS: false,
    floodSleepThreshold: 60,
  });
  c.setLogLevel('warn');
  return c;
}

async function resolveChannel() {
  if (S.channel) return S.channel;
  await S.client.getDialogs({ limit: 50 });
  S.channel = await S.client.getEntity(BigInt(CHAT()));
  console.log('[telegram] channel ready:', S.channel.title ?? CHAT());
  return S.channel;
}

async function connect() {
  if (!telegramConfigured()) throw new Error('Telegram is not configured (TELEGRAM_API_ID / API_HASH / SESSION / CHAT_ID).');
  if (!S.client) S.client = makeClient();
  if (!S.client.connected) {
    S.channel = null;
    try { await S.client.disconnect(); } catch (_) {}
    await S.client.connect();
  }
  await resolveChannel();
}

/* Only one connect / reconnect at a time. */
export async function getTelegram() {
  if (S.connecting) await S.connecting;
  if (!S.client || !S.client.connected || !S.channel) {
    S.connecting = connect().finally(() => { S.connecting = null; });
    await S.connecting;
  }
  return { client: S.client, peer: S.channel };
}

export function telegramStatus() {
  return { configured: telegramConfigured(), connected: Boolean(S.client && S.client.connected) };
}

/* Called once at server start: connect, keep the socket warm, and ping our own public URL so Render does not idle the service. */
export function boot() {
  if (S.booted) return;
  S.booted = true;
  if (telegramConfigured()) {
    getTelegram().then(() => console.log('[telegram] connected')).catch((e) => console.error('[telegram] first connect failed:', e.message));
    setInterval(async () => {
      try { await getTelegram(); await S.client.getMe(); }
      catch (e) {
        console.log('[telegram] health check failed:', e.message);
        S.channel = null;
        getTelegram().catch((err) => console.error('[telegram] reconnect failed:', err.message));
      }
    }, 60 * 1000).unref?.();
  } else {
    console.warn('[telegram] not configured yet: uploads and media will fail until the env vars are set.');
  }
  const self = (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
  if (self) {
    setInterval(() => { fetch(`${self}/api/ping`).catch(() => {}); }, 10 * 60 * 1000).unref?.();
  }
}

/* ---------- upload progress (read by /api/media/progress/[id]) ---------- */
const prog = (g.__nestProg = g.__nestProg || new Map());
export const setProgress = (id, pct) => { if (id) prog.set(id, { pct, ts: Date.now() }); };
export const getProgress = (id) => prog.get(id)?.pct ?? 0;
export const clearProgress = (id) => { if (id) setTimeout(() => prog.delete(id), 30000).unref?.(); };

/* ---------- upload one file (from disk) into the channel; returns the message id ---------- */
export async function uploadFromDisk({ path, name, size, uploadId, video }) {
  const { client, peer } = await getTelegram();
  const file = await client.uploadFile({
    file: new CustomFile(name, size, path),
    workers: 8,
    onProgress: (p) => setProgress(uploadId, Math.round(p * 100)),
  });
  let message;
  if (video) {
    // Tell Telegram it is a streamable video (size + length) so it makes its own preview and the file plays while loading.
    try {
      message = await client.sendFile(peer, {
        file, forceDocument: true, caption: name, supportsStreaming: true,
        attributes: [new Api.DocumentAttributeVideo({ duration: Math.max(0, Math.round(video.duration || 0)), w: video.w || 1280, h: video.h || 720, supportsStreaming: true })],
      });
    } catch (e) {
      console.error('[telegram] video send with attributes failed, sending plain:', e.message);
    }
  }
  if (!message) message = await client.sendFile(peer, { file, forceDocument: true, caption: name });
  S.own.set(Number(message.id), Date.now());
  setProgress(uploadId, 100);
  return message.id;
}

/* Deleting in the website only removes the item from the library. The file stays in the Telegram channel.
   The ids are remembered so the channel scan does not bring a just-deleted item back into the lobby. */
S.ignored = S.ignored || new Set();
export function ignoreMessages(ids) {
  for (const id of ids.filter(Boolean)) S.ignored.add(Number(id));
  if (S.ignored.size > 5000) S.ignored = new Set([...S.ignored].slice(-2500));
}
export const isIgnored = (id) => S.ignored.has(Number(id));

/* Not used by the website any more (kept in case a real Telegram delete is ever wanted). */
export async function deleteMessages(ids) {
  const list = ids.filter(Boolean).map(Number);
  if (!list.length || !telegramConfigured()) return;
  try {
    const { client, peer } = await getTelegram();
    await client.deleteMessages(peer, list, { revoke: true });
  } catch (e) {
    console.error('[telegram] delete failed:', e.message);
  }
}

/* ---------- download ---------- */
const DOC_TTL = 20 * 60 * 1000;
const DOC_MAX = 8000; // photos + their previews; a few KB each

async function loadDoc(msgId, force = false) {
  if (!force) {
    const hit = S.docs.get(msgId);
    if (hit && Date.now() - hit.ts < DOC_TTL) { S.docs.delete(msgId); S.docs.set(msgId, hit); return hit.doc; } // most recently used goes to the back
  }
  const { client, peer } = await getTelegram();
  const messages = await client.getMessages(peer, { ids: [msgId] });
  const media = messages?.[0]?.media;
  let doc = media?.document || null;
  if (!doc && media?.photo?.sizes) { // a photo posted from the Telegram app (not a file): stream its biggest size
    const best = bestPhotoSize(media.photo);
    if (best) doc = { isPhoto: true, photo: media.photo, best };
  }
  if (!doc) return null;
  if (S.docs.size >= DOC_MAX) S.docs.delete(S.docs.keys().next().value);
  S.docs.set(msgId, { doc, ts: Date.now() });
  return doc;
}

export async function getDocInfo(msgId) {
  const doc = await loadDoc(msgId);
  if (!doc) return null;
  return doc.isPhoto ? { size: doc.best.size, mime: 'image/jpeg' } : { size: Number(doc.size), mime: doc.mimeType };
}

const CHUNK = 512 * 1024; // Telegram wants offsets aligned to the request size, so we align and skip

async function* iterate(doc, start, end) {
  const length = end - start + 1;
  const alignedStart = Math.floor(start / CHUNK) * CHUNK;
  const skipBytes = start - alignedStart;
  const chunks = Math.ceil((skipBytes + length) / CHUNK);
  const { client } = await getTelegram();
  const loc = doc.isPhoto
    ? new Api.InputPhotoFileLocation({ id: doc.photo.id, accessHash: doc.photo.accessHash, fileReference: doc.photo.fileReference, thumbSize: doc.best.type })
    : new Api.InputDocumentFileLocation({ id: doc.id, accessHash: doc.accessHash, fileReference: doc.fileReference, thumbSize: '' });
  const dcId = doc.isPhoto ? doc.photo.dcId : doc.dcId;

  let sent = 0;
  let skipped = 0;
  for await (const chunk of client.iterDownload({ file: loc, requestSize: CHUNK, offset: bigInt(alignedStart), limit: chunks, dcId })) {
    if (sent >= length) break;
    let buf = Buffer.from(chunk);
    if (skipped < skipBytes) {
      const n = Math.min(skipBytes - skipped, buf.length);
      skipped += n;
      buf = buf.subarray(n);
    }
    if (!buf.length) continue;
    const take = Math.min(buf.length, length - sent);
    sent += take;
    yield buf.subarray(0, take);
  }
}

/* Async generator of Buffers for bytes [start, end]. Refreshes an expired file reference once, if nothing was sent yet. */
export async function* streamRange(msgId, start, end) {
  let doc = await loadDoc(msgId);
  if (!doc) throw new Error('not-found');
  let yielded = false;
  try {
    for await (const b of iterate(doc, start, end)) { yielded = true; yield b; }
  } catch (e) {
    if (!yielded && String(e).includes('FILE_REFERENCE')) {
      S.docs.delete(msgId);
      doc = await loadDoc(msgId, true);
      if (!doc) throw new Error('not-found');
      for await (const b of iterate(doc, start, end)) yield b;
    } else throw e;
  }
}


/* =====================================================================
   Media posted straight into the channel (from the Telegram app): scan, describe, preview
   ===================================================================== */

/* Biggest real size of a photo message. Progressive sizes list their byte offsets; the last one is the full length. */
function bestPhotoSize(photo) {
  let best = null;
  for (const s of photo?.sizes || []) {
    let size = 0;
    if (s.className === 'PhotoSize') size = Number(s.size) || 0;
    else if (s.className === 'PhotoSizeProgressive') size = Number(s.sizes?.[s.sizes.length - 1]) || 0;
    else continue; // cached / stripped sizes are tiny inline previews
    if (size > (best?.size || 0)) best = { type: s.type, size, w: Number(s.w) || 0, h: Number(s.h) || 0 };
  }
  return best;
}

/* Smallest preview that is at least `target` px on its long side, else the biggest one Telegram made. */
function pickThumb(sizes, target = 640) {
  let best = null;
  let bm = 0;
  for (const s of sizes || []) {
    if (!['PhotoSize', 'PhotoSizeProgressive', 'PhotoCachedSize'].includes(s.className)) continue;
    const m = Math.max(Number(s.w) || 0, Number(s.h) || 0);
    if (!m) continue;
    if (!best || (bm < target ? m > bm : m >= target && m < bm)) { best = s; bm = m; }
  }
  return best;
}

export const isOwnRecent = (id) => {
  const t = S.own.get(Number(id));
  if (!t) return false;
  if (Date.now() - t > 90 * 60 * 1000) { S.own.delete(Number(id)); return false; } // upload clearly never got recorded: treat it as an outside one
  return true;
};

/* Post a short text message into the channel (used for #in / #out / #check replies). */
export async function sendText(text, strong) {
  const { client, peer } = await getTelegram();
  const message = String(text).slice(0, 500);
  const entities = [new Api.MessageEntityBlockquote({ offset: 0, length: message.length })]; // the whole reply sits in a quote
  const at = strong ? message.indexOf(strong) : -1;
  if (at >= 0) { // the lobby name is bold and underlined
    entities.push(new Api.MessageEntityBold({ offset: at, length: strong.length }));
    entities.push(new Api.MessageEntityUnderline({ offset: at, length: strong.length }));
  }
  await client.sendMessage(peer, { message, formattingEntities: entities });
}

export async function latestMessageId() {
  const { client, peer } = await getTelegram();
  const list = await client.getMessages(peer, { limit: 1 });
  return list?.[0] ? Number(list[0].id) : 0;
}

/* Messages with id > afterId, oldest first. */
export async function fetchAfter(afterId, limit = 50) {
  const { client, peer } = await getTelegram();
  const list = await client.getMessages(peer, { limit, offsetId: afterId, reverse: true });
  return Array.from(list || []).filter((m) => m && Number(m.id) > afterId).sort((a, b) => Number(a.id) - Number(b.id));
}

/* What the library needs to know about a message, or null when it is not a photo / video (text, stickers, our own previews...). */
export function describeMessage(m) {
  const media = m?.media;
  if (!media) return null;
  const id = Number(m.id);
  const date = Number(m.date) || Math.floor(Date.now() / 1000);
  const caption = String(m.message || '').slice(0, 2000);

  if (media.className === 'MessageMediaPhoto' && media.photo?.className === 'Photo') {
    const best = bestPhotoSize(media.photo);
    if (!best) return null;
    return { id, date, kind: 'image', mime: 'image/jpeg', name: `telegram-${id}.jpg`, size: best.size, w: best.w || 1600, h: best.h || 1200, duration: null, caption };
  }

  if (media.className === 'MessageMediaDocument' && media.document?.className === 'Document') {
    const d = media.document;
    const mime = String(d.mimeType || '');
    const attrs = d.attributes || [];
    const has = (n) => attrs.find((a) => a.className === n);
    const fileName = has('DocumentAttributeFilename')?.fileName || '';
    const isVideo = mime.startsWith('video/');
    const isImage = mime.startsWith('image/');
    if (!isVideo && !isImage) return null;
    if (has('DocumentAttributeSticker') || has('DocumentAttributeCustomEmoji')) return null;
    if (/^(preview\.jpg|nest-preview-)/i.test(fileName)) return null; // the previews this app stores itself
    const vid = has('DocumentAttributeVideo');
    const img = has('DocumentAttributeImageSize');
    const t = (d.thumbs || []).filter((x) => x.w && x.h).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const w = Number(vid?.w || img?.w || t?.w) || (isVideo ? 1280 : 1600);
    const h = Number(vid?.h || img?.h || t?.h) || (isVideo ? 720 : 1200);
    const ext = (mime.split('/')[1] || (isVideo ? 'mp4' : 'jpg')).replace('jpeg', 'jpg').replace('quicktime', 'mov');
    return {
      id, date, kind: isVideo ? 'video' : 'image', mime, name: fileName || `telegram-${id}.${ext}`, size: Number(d.size) || 0, w, h,
      duration: isVideo && Number.isFinite(Number(vid?.duration)) ? Number(vid.duration) : null, caption,
    };
  }
  return null;
}

/* A small JPEG for the message, taken from the sizes Telegram already made (no image library needed). null if there is none. */
export async function previewBuffer(m) {
  const media = m?.media;
  const sizes = media?.photo ? media.photo.sizes : media?.document?.thumbs;
  // Some videos only carry Telegram's tiny "stripped" preview; GramJS turns that into a (small, blurry) JPEG, which beats no preview.
  const pick = pickThumb(sizes) || (sizes || []).find((x) => x.className === 'PhotoStrippedSize');
  if (!pick) return null;
  const { client } = await getTelegram();
  const buf = await client.downloadMedia(m, { thumb: pick });
  return buf && buf.length ? Buffer.from(buf) : null;
}