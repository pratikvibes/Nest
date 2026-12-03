/* The local "server": the same library, ops, bin, people and profile logic as src/server/*.js, but running in the browser on top of
   IndexedDB. Only used in local mode (no env attached). Single user: Pratik (admin), so there is no sharing / permission logic. */
import { kvGet, kvSet, blobKeys, wipeEverything } from './idb';
import { blobAgeMs, ensureUrls, removeBlobs, urlOf } from './blobs';

export const ME = 'pratik';
export const KEEP_DAYS = 30;
const DAY = 86400000;

const str = (v, max) => String(v ?? '').slice(0, max);
const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
const ids80 = (v, max) => (Array.isArray(v) ? [...new Set(v.map((x) => str(x, 80)))].slice(0, max) : []);
const cleanColor = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6})?$/.test(v) ? v : '');
const nowIso = () => new Date().toISOString();

const emptyLib = () => ({ schema: 1, v: 1, albums: [], photos: [], comments: [], circles: [], favPhotos: [], favAlbums: [], profile: { name: '', email: '', image: '' }, theme: null });
const emptyFaces = () => ({ people: [], faces: [], scans: [] });

let lib = null;
let faces = null;
let loading = null;
let dirty = false;
let timer = null;
let channel = null;

/* ---------- loading and saving ---------- */
export function ready() {
  if (!loading) {
    loading = (async () => {
      lib = { ...emptyLib(), ...((await kvGet('lib')) || {}) };
      faces = { ...emptyFaces(), ...((await kvGet('faces')) || {}) };
      listen();
      setTimeout(() => { purgeExpired(); gcBlobs().catch(() => {}); }, 4000);
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

function listen() {
  if (typeof BroadcastChannel === 'undefined' || channel) return;
  channel = new BroadcastChannel('nest-local');
  // another tab changed something: take its version (unless this tab still has changes that are not saved yet)
  channel.onmessage = async (e) => {
    if (e.data !== 'changed' || dirty) return;
    try { lib = { ...emptyLib(), ...((await kvGet('lib')) || {}) }; faces = { ...emptyFaces(), ...((await kvGet('faces')) || {}) }; } catch (err) { /* keep what we have */ }
  };
  const flushNow = () => { if (dirty) flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
  window.addEventListener('pagehide', flushNow);
}

export async function flush() {
  clearTimeout(timer); timer = null;
  if (!dirty || !lib) return;
  dirty = false;
  try {
    await kvSet('lib', lib);
    await kvSet('faces', faces);
    channel?.postMessage('changed');
  } catch (e) {
    dirty = true;
    throw e;
  }
}
function touch(bump = true) {
  if (bump) lib.v = (lib.v || 0) + 1;
  dirty = true;
  if (!timer) timer = setTimeout(() => { flush().catch((e) => console.error('[nest-local] save failed:', e.message)); }, 250);
}

/* Files nobody points at any more (an upload that was cancelled) are removed after a day. */
async function gcBlobs() {
  const used = new Set();
  for (const p of lib.photos) { if (p.tgMsgId) used.add(Number(p.tgMsgId)); if (p.thumbMsgId) used.add(Number(p.thumbMsgId)); }
  const orphans = (await blobKeys()).filter((k) => !used.has(Number(k)) && blobAgeMs(k) > DAY);
  if (orphans.length) await removeBlobs(orphans, 0);
}

/* ---------- shapes the app expects (same as the server's) ---------- */
const albumOut = (a) => ({ id: a.id, type: a.type, title: a.title, date: a.date, endDate: a.endDate || null, description: a.description || '', cover: a.cover || null, tint: a.tint || 0, owner: ME, createdBy: ME });
const photoOut = (p) => {
  const o = { id: p.id, albumId: p.albumId || null, kind: p.kind, mime: p.mime, name: p.name, size: p.size, w: p.w, h: p.h, duration: p.duration ?? null, takenAt: p.takenAt, caption: p.caption || '', owner: ME };
  if (p.thumbMsgId) o.th = 1;
  if (p.ev) o.ev = p.ev;
  if (p.circleIds && p.circleIds.length) o.circleIds = p.circleIds;
  o.u = urlOf(p.tgMsgId); // local mode: where the browser finds the file (blob: URL)
  o.tu = p.thumbMsgId ? urlOf(p.thumbMsgId) : null;
  return o;
};
const circleOut = (c) => { const o = { id: c.id, name: c.name, tint: c.tint || 0, albumIds: c.albumIds || [] }; if (c.icon) o.icon = c.icon; if (c.color) o.color = c.color; if (c.kind === 'person') o.kind = 'person'; return o; };

export async function loadLibrary() {
  await ready();
  purgeExpired();
  const photos = lib.photos.filter((p) => !p.deletedAt);
  await ensureUrls(photos.flatMap((p) => [p.tgMsgId, p.thumbMsgId]));
  return {
    albums: lib.albums.filter((a) => !a.deletedAt).map(albumOut),
    photos: photos.map(photoOut),
    comments: lib.comments.map((c) => ({ ...c })),
    circles: lib.circles.filter((c) => !c.deletedAt).map(circleOut),
    favs: { photos: [...lib.favPhotos], albums: [...lib.favAlbums] },
  };
}
export const libraryVersion = async () => { await ready(); return String(lib.v || 1); };

/* ---------- covers: an event always keeps a cover while it has photos ---------- */
function repairCovers(albumIds) {
  for (const id of new Set((albumIds || []).filter(Boolean))) {
    const a = lib.albums.find((x) => x.id === id && !x.deletedAt);
    if (!a) continue;
    const inside = lib.photos.filter((p) => p.albumId === id && !p.deletedAt);
    if (a.cover && inside.some((p) => p.id === a.cover)) continue;
    inside.sort((x, y) => (x.kind === 'video') - (y.kind === 'video') || String(x.takenAt).localeCompare(String(y.takenAt)) || String(x.id).localeCompare(String(y.id)));
    a.cover = inside[0]?.id || null;
  }
}

/* ---------- patches (only these fields can be changed, with the same limits as the server) ---------- */
function patchInto(target, patch, kind) {
  for (const k of Object.keys(patch || {})) {
    let v = patch[k];
    if (kind === 'album') {
      if (k === 'title') v = str(v, 200);
      else if (k === 'description') v = str(v, 4000);
      else if (k === 'tint') v = int(v);
      else if (k === 'type') v = v === 'day' ? 'day' : 'event';
      else if (k === 'date') { if (!isDate(v)) continue; v = str(v, 10); }
      else if (k === 'endDate') v = v ? str(v, 10) : null;
      else if (k === 'cover') v = v ? str(v, 80) : null;
      else continue;
    } else if (kind === 'photo') {
      if (k === 'caption') v = str(v, 2000);
      else if (k === 'albumId') v = v ? str(v, 80) : null;
      else if (k === 'takenAt') { if (!isDate(v)) continue; v = str(v, 40); }
      else if (k === 'circleIds') v = ids80(v, 2000);
      else if (k === 'duration') { v = Number(v); if (!Number.isFinite(v) || v <= 0 || v > 86400) continue; }
      else continue;
    } else { // circle
      if (k === 'name') v = str(v, 60);
      else if (k === 'tint') v = int(v);
      else if (k === 'albumIds') v = ids80(v, 2000);
      else if (k === 'icon') v = typeof v === 'string' && v.startsWith('data:image/') ? str(v, 60000) : '';
      else if (k === 'color') v = cleanColor(v);
      else if (k === 'kind') v = v === 'person' ? 'person' : 'other';
      else continue;
    }
    target[k] = v;
  }
}

/* ---------- ops (the same small actions the screen's reducer uses) ---------- */
function apply(op) {
  switch (op.type) {
    case 'addAlbum': {
      const a = op.album || {};
      if (!a.id || !isDate(a.date) || lib.albums.some((x) => x.id === a.id)) break;
      lib.albums.push({ id: str(a.id, 80), type: a.type === 'day' ? 'day' : 'event', title: str(a.title, 200), date: str(a.date, 10), endDate: a.endDate ? str(a.endDate, 10) : null, description: str(a.description, 4000), cover: a.cover ? str(a.cover, 80) : null, tint: int(a.tint), deletedAt: null, deletedKeep: [] });
      break;
    }
    case 'updateAlbum': {
      const a = lib.albums.find((x) => x.id === str(op.id, 80));
      if (a) patchInto(a, op.patch, 'album');
      break;
    }
    case 'deleteAlbum': {
      const id = str(op.id, 80);
      const a = lib.albums.find((x) => x.id === id && !x.deletedAt);
      if (!a) break;
      const live = lib.photos.filter((p) => p.albumId === id && !p.deletedAt);
      if (op.quiet && !live.length) { // an emptied random day tidying itself up: nothing to bring back
        lib.comments = lib.comments.filter((c) => !(c.targetType === 'album' && c.targetId === id));
        lib.favAlbums = lib.favAlbums.filter((x) => x !== id);
        lib.albums = lib.albums.filter((x) => x.id !== id);
        break;
      }
      const at = nowIso();
      if (op.keepPhotos) { // the event goes to the bin; its photos stay in the library (lobby). Their ids are remembered for a restore.
        a.deletedAt = at; a.deletedKeep = live.map((p) => p.id);
        live.forEach((p) => { p.albumId = null; });
      } else { // the event and every photo in it go to the bin together
        live.forEach((p) => { p.deletedAt = at; p.deletedVia = id; p.deletedBy = ME; });
        a.deletedAt = at; a.deletedKeep = [];
      }
      break;
    }
    case 'addPhotos': {
      const touched = new Set();
      for (const p of (op.photos || []).slice(0, 100)) {
        const tg = int(p.tgMsgId);
        if (!p.id || tg <= 0 || lib.photos.some((x) => x.id === p.id)) continue;
        const albumId = p.albumId ? str(p.albumId, 80) : null;
        if (albumId) touched.add(albumId);
        lib.photos.push({
          id: str(p.id, 80), albumId, kind: p.kind === 'video' ? 'video' : 'image', mime: str(p.mime, 100), name: str(p.name, 300), size: int(p.size), w: Math.max(1, int(p.w, 1)), h: Math.max(1, int(p.h, 1)),
          duration: Number.isFinite(Number(p.duration)) ? Number(p.duration) : null, tgMsgId: tg, thumbMsgId: int(p.thumbMsgId) > 0 ? int(p.thumbMsgId) : null,
          takenAt: isDate(p.takenAt) ? str(p.takenAt, 40) : nowIso(), caption: str(p.caption, 2000), circleIds: ids80(p.circleIds, 200), deletedAt: null, deletedVia: null, deletedBy: null,
        });
      }
      repairCovers([...touched]);
      break;
    }
    case 'setPhotosDate': { // one day for a group; each photo keeps its own time of day
      const ids = new Set(ids80(op.ids, 500));
      if (!ids.size || !isDate(op.date)) break;
      for (const p of lib.photos) if (ids.has(p.id)) p.takenAt = str(op.date, 10) + String(p.takenAt || '').slice(10);
      break;
    }
    case 'circlePhotos': {
      const ids = new Set(ids80(op.ids, 500));
      const add = ids80(op.add, 200);
      const remove = new Set(ids80(op.remove, 200));
      if (!ids.size || (!add.length && !remove.size)) break;
      for (const p of lib.photos) if (ids.has(p.id)) p.circleIds = [...new Set([...(p.circleIds || []).filter((x) => !remove.has(x)), ...add])].slice(0, 200);
      break;
    }
    case 'movePhotos': {
      const ids = new Set(ids80(op.ids, 500));
      const target = op.albumId ? str(op.albumId, 80) : null;
      if (!ids.size) break;
      const from = new Set();
      for (const p of lib.photos) if (ids.has(p.id)) { if (p.albumId) from.add(p.albumId); p.albumId = target; }
      repairCovers([...from, target]);
      break;
    }
    case 'deletePhotos': { // to the bin (comments, hearts and circles stay, so a restore brings the photo back exactly as it was)
      const ids = new Set(ids80(op.ids, 500));
      const albums = [];
      const at = nowIso();
      for (const p of lib.photos) if (ids.has(p.id) && !p.deletedAt) { p.deletedAt = at; p.deletedBy = ME; p.deletedVia = null; if (p.albumId) albums.push(p.albumId); }
      repairCovers(albums);
      break;
    }
    case 'restore': {
      for (const it of (Array.isArray(op.items) ? op.items : []).slice(0, 500)) {
        const id = str(it?.id, 80);
        if (!id) continue;
        if (it.kind === 'photo') {
          const p = lib.photos.find((x) => x.id === id && x.deletedAt);
          if (!p) continue;
          p.deletedAt = null; p.deletedVia = null; p.deletedBy = null;
          repairCovers([p.albumId]);
        } else if (it.kind === 'album') {
          const a = lib.albums.find((x) => x.id === id && x.deletedAt);
          if (!a) continue;
          a.deletedAt = null;
          lib.photos.forEach((p) => { if (p.deletedVia === id) { p.deletedAt = null; p.deletedVia = null; p.deletedBy = null; } });
          const keep = new Set(a.deletedKeep || []);
          lib.photos.forEach((p) => { if (keep.has(p.id) && !p.albumId && !p.deletedAt) p.albumId = id; });
          a.deletedKeep = [];
          repairCovers([id]);
        } else if (it.kind === 'circle') {
          const c = lib.circles.find((x) => x.id === id && x.deletedAt);
          if (c) c.deletedAt = null;
        }
      }
      break;
    }
    case 'transferAlbum': break; // one person only: nothing to hand over
    case 'setThumb': { // a preview image for a video that had none
      const tid = int(op.thumbMsgId);
      const p = lib.photos.find((x) => x.id === str(op.id, 80));
      if (tid > 0 && p && p.kind === 'video' && !p.thumbMsgId) p.thumbMsgId = tid;
      break;
    }
    case 'replaceImage': { // a photo edited in the app (rotate / crop / zoom): the new file replaces the old one
      const tg = int(op.tgMsgId);
      const p = lib.photos.find((x) => x.id === str(op.id, 80));
      if (tg <= 0 || !p || p.kind !== 'image') break;
      const oldFiles = [p.tgMsgId, p.thumbMsgId];
      const tid = int(op.thumbMsgId);
      Object.assign(p, { tgMsgId: tg, thumbMsgId: tid > 0 ? tid : null, size: int(op.size), w: Math.max(1, int(op.w, 1)), h: Math.max(1, int(op.h, 1)), mime: str(op.mime, 100) || 'image/jpeg', name: str(op.name, 300), ev: int(op.ev) > 0 ? int(op.ev) : Date.now() });
      removeBlobs(oldFiles.filter((x) => x && x !== p.tgMsgId && x !== p.thumbMsgId)); // the old picture is no longer needed: free the space
      break;
    }
    case 'updatePhoto': {
      const p = lib.photos.find((x) => x.id === str(op.id, 80));
      if (p) patchInto(p, op.patch, 'photo');
      break;
    }
    case 'addCircle': {
      const ci = op.circle || {};
      if (!ci.id || lib.circles.some((x) => x.id === ci.id)) break;
      const c = { id: str(ci.id, 80), name: str(ci.name, 60), tint: int(ci.tint), albumIds: ids80(ci.albumIds, 2000), icon: '', color: '', kind: 'other', deletedAt: null };
      patchInto(c, { icon: ci.icon, color: ci.color, kind: ci.kind }, 'circle');
      lib.circles.push(c);
      break;
    }
    case 'updateCircle': {
      const id = str(op.id, 80);
      let c = lib.circles.find((x) => x.id === id);
      if (!c) { c = { id, name: '', tint: 0, albumIds: [], icon: '', color: '', kind: 'other', deletedAt: null }; lib.circles.push(c); }
      patchInto(c, op.patch, 'circle');
      break;
    }
    case 'deleteCircle': {
      const id = str(op.id, 80);
      if (op.quiet) lib.circles = lib.circles.filter((x) => x.id !== id); // two people merged into one circle: nothing to bring back
      else { const c = lib.circles.find((x) => x.id === id && !x.deletedAt); if (c) c.deletedAt = nowIso(); }
      break;
    }
    case 'addComment': {
      const m = op.comment || {};
      if (!m.id || !['album', 'photo'].includes(m.targetType) || !m.targetId || lib.comments.some((x) => x.id === m.id)) break;
      lib.comments.push({ id: str(m.id, 80), targetType: m.targetType, targetId: str(m.targetId, 80), author: str(m.author, 60), authorId: ME, text: str(m.text, 4000), at: str(m.at, 40) });
      break;
    }
    case 'favPhotos': {
      const ids = ids80(op.ids, 500);
      if (!ids.length) break;
      const set = new Set(lib.favPhotos);
      ids.forEach((id) => (op.on === false ? set.delete(id) : set.add(id)));
      lib.favPhotos = [...set];
      break;
    }
    case 'favAlbum': {
      const id = str(op.id, 80);
      if (!id) break;
      const set = new Set(lib.favAlbums);
      if (op.on === false) set.delete(id); else set.add(id);
      lib.favAlbums = [...set];
      break;
    }
    case 'deleteComment':
      lib.comments = lib.comments.filter((c) => c.id !== str(op.id, 80));
      break;
    default: break;
  }
}

export async function applyOps(ops) {
  await ready();
  const list = (Array.isArray(ops) ? ops : []).slice(0, 200);
  for (const op of list) apply(op || {});
  if (list.length) touch();
}

/* ---------- Recently deleted ---------- */
export async function loadTrash() {
  await ready();
  const photos = lib.photos.filter((p) => p.deletedAt && !p.deletedVia).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)).slice(0, 3000);
  const albums = lib.albums.filter((a) => a.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  const circles = lib.circles.filter((c) => c.deletedAt).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  const albumPhotos = (a) => lib.photos.filter((p) => p.deletedVia === a.id || (a.deletedKeep || []).includes(p.id));
  const prevOf = (a) => albumPhotos(a).sort((x, y) => (y.id === a.cover) - (x.id === a.cover) || String(x.takenAt).localeCompare(String(y.takenAt))).slice(0, 4);
  const show = [...photos, ...albums.flatMap(prevOf)];
  await ensureUrls(show.flatMap((p) => [p.tgMsgId, p.thumbMsgId]));
  const slim = (p) => { const o = { id: p.id, kind: p.kind, mime: p.mime, name: p.name, size: p.size, w: p.w, h: p.h, duration: p.duration ?? null, takenAt: p.takenAt, owner: ME, deletedAt: p.deletedAt }; if (p.thumbMsgId) o.th = 1; o.u = urlOf(p.tgMsgId); o.tu = p.thumbMsgId ? urlOf(p.thumbMsgId) : null; return o; };
  return {
    photos: photos.map(slim),
    albums: albums.map((a) => ({ id: a.id, type: a.type, title: a.title, date: a.date, endDate: a.endDate || null, owner: ME, count: albumPhotos(a).length, prev: prevOf(a).map((p) => ({ id: p.id, th: p.thumbMsgId ? 1 : 0, u: urlOf(p.tgMsgId), tu: p.thumbMsgId ? urlOf(p.thumbMsgId) : null })), deletedAt: a.deletedAt })),
    circles: circles.map((c) => ({ id: c.id, name: c.name, tint: c.tint || 0, icon: c.icon || '', color: c.color || '', kind: c.kind === 'person' ? 'person' : 'other', photos: lib.photos.filter((p) => !p.deletedAt && (p.circleIds || []).includes(c.id)).length, events: (c.albumIds || []).length, deletedAt: c.deletedAt })),
  };
}
export async function countTrash() {
  await ready();
  return lib.photos.filter((p) => p.deletedAt && !p.deletedVia).length + lib.albums.filter((a) => a.deletedAt).length + lib.circles.filter((c) => c.deletedAt).length;
}

function wipePhotos(ids) {
  const gone = new Set(ids);
  if (!gone.size) return;
  const files = [];
  const kept = [];
  for (const p of lib.photos) { if (gone.has(p.id)) { files.push(p.tgMsgId, p.thumbMsgId); } else kept.push(p); }
  lib.photos = kept;
  lib.comments = lib.comments.filter((c) => !(c.targetType === 'photo' && gone.has(c.targetId)));
  lib.favPhotos = lib.favPhotos.filter((x) => !gone.has(x));
  const hit = [];
  lib.albums.forEach((a) => { if (gone.has(a.cover)) { a.cover = null; hit.push(a.id); } });
  repairCovers(hit); // an event that lost its cover for good takes another photo
  removeBlobs(files, 0); // this is local storage: the files really go, which frees the space
}
function wipeAlbums(ids) {
  for (const id of ids) {
    wipePhotos(lib.photos.filter((p) => p.deletedVia === id).map((p) => p.id));
    lib.comments = lib.comments.filter((c) => !(c.targetType === 'album' && c.targetId === id));
    lib.favAlbums = lib.favAlbums.filter((x) => x !== id);
    lib.albums = lib.albums.filter((a) => a.id !== id);
  }
}
export async function purgeItems(items) {
  await ready();
  const list = (Array.isArray(items) ? items : []).slice(0, 3000);
  const pick = (kind) => [...new Set(list.filter((x) => x?.kind === kind).map((x) => str(x.id, 80)).filter(Boolean))];
  wipePhotos(pick('photo').filter((id) => lib.photos.some((p) => p.id === id && p.deletedAt)));
  wipeAlbums(pick('album').filter((id) => lib.albums.some((a) => a.id === id && a.deletedAt)));
  const ci = new Set(pick('circle').filter((id) => lib.circles.some((c) => c.id === id && c.deletedAt)));
  if (ci.size) lib.circles = lib.circles.filter((c) => !ci.has(c.id));
  touch();
}
export async function emptyTrash() {
  const t = await loadTrash();
  await purgeItems([...t.photos.map((x) => ({ kind: 'photo', id: x.id })), ...t.albums.map((x) => ({ kind: 'album', id: x.id })), ...t.circles.map((x) => ({ kind: 'circle', id: x.id }))]);
}
/* Everything that has been in the bin for 30 days goes for good. */
export function purgeExpired() {
  if (!lib) return;
  const cut = Date.now() - KEEP_DAYS * DAY;
  const old = (x) => x.deletedAt && new Date(x.deletedAt).getTime() < cut;
  const al = lib.albums.filter(old).map((a) => a.id);
  const ph = lib.photos.filter(old).map((p) => p.id);
  const ci = lib.circles.filter(old).map((c) => c.id);
  if (!al.length && !ph.length && !ci.length) return;
  wipeAlbums(al);
  wipePhotos(ph);
  lib.circles = lib.circles.filter((c) => !ci.includes(c.id));
  touch();
}

/* ---------- people (faces found in the browser) ---------- */
const STATUS = new Set(['auto', 'suggest', 'ok', 'ign']);
const cleanEmb = (v) => (typeof v === 'string' && /^[A-Za-z0-9+/]{171}=$|^[A-Za-z0-9+/]{172}$/.test(v) ? v : null);
const cleanBox = (b) => (Array.isArray(b) && b.length === 4 && b.every((n) => Number.isFinite(Number(n))) ? b.map((n) => Math.round(Math.min(1.5, Math.max(-0.5, Number(n))) * 10000) / 10000) : null);

export async function loadFaces() {
  await ready();
  const exists = new Set(lib.photos.map((p) => p.id));
  const inBin = new Set(lib.photos.filter((p) => p.deletedAt).map((p) => p.id));
  faces.faces = faces.faces.filter((f) => exists.has(f.photo_id));
  faces.scans = faces.scans.filter((id) => exists.has(id));
  return {
    people: faces.people.map((r) => ({ id: r.id, name: r.name, circleId: r.circleId || null, cover: r.cover || null, hidden: !!r.hidden })),
    faces: faces.faces.filter((f) => !inBin.has(f.photo_id)).map((r) => ({ id: r.id, p: r.photo_id, b: r.box, e: r.emb, pid: r.person_id || null, s: r.status, r: Array.isArray(r.rej) && r.rej.length ? r.rej : undefined })),
    scanned: faces.scans.filter((id) => !inBin.has(id)),
  };
}
export async function applyFaceOps(ops) {
  await ready();
  const photoIds = new Set(lib.photos.map((p) => p.id));
  for (const op of (Array.isArray(ops) ? ops : []).slice(0, 100)) {
    switch (op?.type) {
      case 'saveScans':
        for (const s of (Array.isArray(op.scans) ? op.scans : []).slice(0, 60)) {
          const photoId = str(s?.photoId, 80);
          if (!photoId || !photoIds.has(photoId)) continue;
          let n = 0;
          for (const f of (Array.isArray(s.faces) ? s.faces : []).slice(0, 30)) {
            const box = cleanBox(f?.b);
            const emb = cleanEmb(f?.e);
            if (!f?.id || !box || !emb || faces.faces.some((x) => x.id === f.id)) continue;
            faces.faces.push({ id: str(f.id, 80), photo_id: photoId, box, emb, person_id: f.pid ? str(f.pid, 80) : null, status: STATUS.has(f.s) ? f.s : 'auto', rej: [] });
            n += 1;
          }
          if (!faces.scans.includes(photoId)) faces.scans.push(photoId);
          void n;
        }
        break;
      case 'setFaces':
        for (const u of (Array.isArray(op.updates) ? op.updates : []).slice(0, 500)) {
          const f = u?.id && faces.faces.find((x) => x.id === str(u.id, 80));
          if (f) { f.person_id = u.pid ? str(u.pid, 80) : null; f.status = STATUS.has(u.s) ? u.s : 'auto'; f.rej = ids80(u.r, 200); }
        }
        break;
      case 'addPerson': {
        const p = op.person || {};
        if (!p.id || faces.people.some((x) => x.id === p.id)) break;
        faces.people.push({ id: str(p.id, 80), name: str(p.name, 60), circleId: p.circleId ? str(p.circleId, 80) : null, cover: p.cover ? str(p.cover, 80) : null, hidden: !!p.hidden });
        break;
      }
      case 'updatePerson': {
        const p = faces.people.find((x) => x.id === str(op.id, 80));
        const patch = op.patch || {};
        if (!p) break;
        if ('name' in patch) p.name = str(patch.name, 60);
        if ('circleId' in patch) p.circleId = patch.circleId ? str(patch.circleId, 80) : null;
        if ('cover' in patch) p.cover = patch.cover ? str(patch.cover, 80) : null;
        if ('hidden' in patch) p.hidden = !!patch.hidden;
        break;
      }
      case 'deletePeople': {
        const gone = new Set(ids80(op.ids, 500));
        faces.people = faces.people.filter((x) => !gone.has(x.id));
        break;
      }
      default: break;
    }
  }
  touch(false);
}

/* ---------- profile and theme ---------- */
export async function loadProfiles() {
  await ready();
  const p = lib.profile || {};
  return { [ME]: { name: p.name || '', email: p.email || '', image: p.image || '' } };
}
export async function saveProfile(p) {
  await ready();
  lib.profile = { name: str(p.name, 30), email: str(p.email, 120), image: str(p.image, 150000) };
  touch(false);
}
export async function getTheme() { await ready(); return lib.theme === 'dark' || lib.theme === 'light' ? lib.theme : null; }
export async function saveTheme(theme) { await ready(); lib.theme = theme === 'dark' ? 'dark' : 'light'; touch(false); }

/* ---------- guest upload (tap E three times on the login page): files go to the lobby ---------- */
export async function addGuestPhotos(items) {
  const photos = [];
  for (const f of (Array.isArray(items) ? items : []).slice(0, 60)) {
    const tg = Number(f?.tgMsgId);
    if (!Number.isFinite(tg) || tg <= 0) continue;
    photos.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), albumId: null, kind: f.kind === 'video' ? 'video' : 'image', mime: String(f.mime || ''), name: String(f.name || 'file'), size: Number(f.size) || 0, w: Number(f.w) || 1, h: Number(f.h) || 1, duration: f.duration ?? null, tgMsgId: tg, thumbMsgId: Number(f.thumbMsgId) > 0 ? Number(f.thumbMsgId) : null, takenAt: f.takenAt, caption: String(f.caption || ''), circleIds: [] });
  }
  if (!photos.length) return 0;
  await applyOps([{ type: 'addPhotos', photos }]);
  return photos.length;
}

/* ---------- plumbing for the settings card (backup / restore / reset) ---------- */
export async function snapshot() { await ready(); await flush().catch(() => {}); return { lib: JSON.parse(JSON.stringify(lib)), faces: JSON.parse(JSON.stringify(faces)) }; }
export async function replaceAll(nextLib, nextFaces) {
  await ready();
  lib = { ...emptyLib(), ...nextLib, v: (lib.v || 1) + 1 };
  faces = { ...emptyFaces(), ...nextFaces };
  dirty = true;
  await flush();
}
export async function eraseAll() {
  await ready();
  clearTimeout(timer); timer = null; dirty = false;
  await wipeEverything();
  lib = emptyLib(); faces = emptyFaces();
  channel?.postMessage('changed');
}
export const counts = () => (lib ? { photos: lib.photos.filter((p) => !p.deletedAt).length, albums: lib.albums.filter((a) => !a.deletedAt).length } : { photos: 0, albums: 0 });
export const photoRecords = () => (lib ? lib.photos : []);
export const dbObjects = () => ({ lib, faces });

/* ---------- sample photos (local mode shows some on first use; every record is tagged `sample` so they can be removed in one go) ---------- */
export async function addSeed(part) {
  await ready();
  for (const a of part.albums || []) if (!lib.albums.some((x) => x.id === a.id)) lib.albums.push({ endDate: null, description: '', cover: null, tint: 0, deletedAt: null, deletedKeep: [], ...a, sample: true });
  for (const p of part.photos || []) if (!lib.photos.some((x) => x.id === p.id)) lib.photos.push({ caption: '', circleIds: [], deletedAt: null, deletedVia: null, deletedBy: null, ...p, sample: true });
  for (const c of part.circles || []) if (!lib.circles.some((x) => x.id === c.id)) lib.circles.push({ icon: '', color: '', kind: 'other', deletedAt: null, ...c, sample: true });
  for (const m of part.comments || []) if (!lib.comments.some((x) => x.id === m.id)) lib.comments.push({ ...m, authorId: ME, sample: true });
  for (const id of part.favPhotos || []) if (!lib.favPhotos.includes(id)) lib.favPhotos.push(id);
  for (const id of part.favAlbums || []) if (!lib.favAlbums.includes(id)) lib.favAlbums.push(id);
  repairCovers((part.albums || []).map((a) => a.id));
  touch();
  await flush().catch(() => {});
}
export async function sampleCount() { await ready(); return lib.photos.filter((p) => p.sample).length; }
export async function removeSamples() {
  await ready();
  const gonePhotos = new Set(lib.photos.filter((p) => p.sample).map((p) => p.id));
  const goneAlbums = new Set(lib.albums.filter((a) => a.sample).map((a) => a.id));
  const goneCircles = new Set(lib.circles.filter((c) => c.sample).map((c) => c.id));
  const files = lib.photos.filter((p) => p.sample).flatMap((p) => [p.tgMsgId, p.thumbMsgId]);
  lib.photos = lib.photos.filter((p) => !gonePhotos.has(p.id));
  lib.photos.forEach((p) => { if (goneAlbums.has(p.albumId)) p.albumId = null; p.circleIds = (p.circleIds || []).filter((c) => !goneCircles.has(c)); });
  lib.albums = lib.albums.filter((a) => !goneAlbums.has(a.id));
  lib.circles = lib.circles.filter((c) => !goneCircles.has(c.id));
  lib.circles.forEach((c) => { c.albumIds = (c.albumIds || []).filter((a) => !goneAlbums.has(a)); });
  lib.comments = lib.comments.filter((m) => !m.sample && !gonePhotos.has(m.targetId) && !goneAlbums.has(m.targetId));
  lib.favPhotos = lib.favPhotos.filter((x) => !gonePhotos.has(x));
  lib.favAlbums = lib.favAlbums.filter((x) => !goneAlbums.has(x));
  await removeBlobs(files, 0);
  touch();
  await flush();
  return gonePhotos.size;
}
