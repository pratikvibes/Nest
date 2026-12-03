'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { uid, yearOf } from './utils';
import { makeTaken } from './photoDate';
import { useSession } from './session';
import { USERS, isAdmin, ownerOf } from './users';
import { notify, dismissToast } from './toast';
import { pingBin } from './binCount';
import { urlOf } from './local/blobs';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const Ctx = createContext(null);
export const useLibrary = () => useContext(Ctx);

/* Nothing is bundled with the app: everything comes from Neon (rows) and Telegram (the actual photos and videos). */
const initial = { albums: [], photos: [], comments: [], circles: [], favPhotos: [], favAlbums: [], ready: false, error: '' };

/* The server sends photos without URLs or empty fields; put them back. */
const vq = (p, first) => (p.ev ? `${first}v=${p.ev}` : ''); // an edited photo carries a version so the browser fetches the new picture
/* Local (browser-only) mode: the library already carries the blob: URLs of the files (`u`, `tu`). Normal mode never has them. */
const inflate = (p) => {
  const loc = p.u !== undefined;
  return { ...p, src: loc ? p.u : `/api/media/${p.id}${vq(p, '?')}`, thumb: loc ? (p.tu || null) : (p.th ? `/api/media/${p.id}?thumb=1${vq(p, '&')}` : null), sharedWith: p.sharedWith || [], sharedFrom: p.sharedFrom || null, circleIds: p.circleIds || [] };
};

/* The photo an event / random day falls back to as its cover when the chosen one is gone: the first picture by date (a photo before a video).
   Same rule as the server (src/server/covers.js), so what you see now is what you get after a reload. */
const pickCover = (list) => {
  const sorted = [...list].sort((x, y) => String(x.takenAt).localeCompare(String(y.takenAt)) || String(x.id).localeCompare(String(y.id)));
  return sorted.find((p) => p.kind !== 'video') || sorted[0] || null;
};

function reducer(state, a) {
  switch (a.type) {
    case 'hydrate': return { ...state, ...a.data, photos: (a.data.photos || []).map(inflate), circles: a.data.circles || [], favPhotos: a.data.favs?.photos || [], favAlbums: a.data.favs?.albums || [], ready: true, error: '' };
    case 'failed': return { ...state, ready: true, error: a.error };
    case 'addPhotos': return { ...state, photos: [...state.photos, ...a.photos] };
    case 'addAlbum': return { ...state, albums: [...state.albums, a.album] };
    case 'updateAlbum': return { ...state, albums: state.albums.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
    case 'deleteAlbum': {
      const gone = new Set(state.photos.filter((p) => p.albumId === a.id).map((p) => p.id));
      return {
        ...state,
        favAlbums: state.favAlbums.filter((x) => x !== a.id),
        favPhotos: a.keepPhotos ? state.favPhotos : state.favPhotos.filter((x) => !gone.has(x)),
        albums: state.albums.filter((x) => x.id !== a.id),
        photos: a.keepPhotos
          ? state.photos.map((p) => (p.albumId === a.id ? { ...p, albumId: null } : p))
          : state.photos.filter((p) => p.albumId !== a.id),
        comments: state.comments.filter((c) => {
          if (c.targetType === 'album') return c.targetId !== a.id;
          return a.keepPhotos || !gone.has(c.targetId);
        }),
      };
    }
    case 'movePhotos': {
      const ids = new Set(a.ids);
      const photos = state.photos.map((p) => (ids.has(p.id) ? { ...p, albumId: a.albumId } : p));
      let albums = state.albums;
      // a cover photo that moves out of its event: that event picks another photo as its cover
      albums = albums.map((x) => (ids.has(x.cover) && x.id !== a.albumId ? { ...x, cover: pickCover(photos.filter((p) => p.albumId === x.id))?.id || null } : x));
      return { ...state, photos, albums };
    }
    case 'deletePhotos': {
      const ids = new Set(a.ids);
      return {
        ...state,
        favPhotos: state.favPhotos.filter((x) => !ids.has(x)),
        photos: state.photos.filter((p) => !ids.has(p.id)),
        comments: state.comments.filter((c) => !(c.targetType === 'photo' && ids.has(c.targetId))),
        // a deleted cover is replaced by another photo of the same event (none left: no cover until the next upload)
        albums: state.albums.map((al) => (ids.has(al.cover) ? { ...al, cover: pickCover(state.photos.filter((p) => p.albumId === al.id && !ids.has(p.id)))?.id || null } : al)),
      };
    }
    case 'transferAlbum': { // the album and every photo inside it change owner together
      const toAdmin = USERS[a.userId]?.role === 'admin';
      return {
        ...state,
        albums: state.albums.map((al) => (al.id === a.id ? { ...al, createdBy: al.createdBy || al.owner, owner: a.userId } : al)),
        photos: state.photos.map((p) => (p.albumId === a.id && ownerOf(p) !== a.userId ? { ...p, sharedFrom: toAdmin ? null : ownerOf(p), owner: a.userId } : p)),
      };
    }
    case 'setPhotosDate': {
      const ids = new Set(a.ids);
      return { ...state, photos: state.photos.map((p) => (ids.has(p.id) ? { ...p, takenAt: a.date + String(p.takenAt || '').slice(10) } : p)) };
    }
    case 'circlePhotos': {
      const ids = new Set(a.ids);
      const rm = new Set(a.remove || []);
      return { ...state, photos: state.photos.map((p) => (ids.has(p.id) ? { ...p, circleIds: [...new Set([...(p.circleIds || []).filter((x) => !rm.has(x)), ...(a.add || [])])] } : p)) };
    }
    case 'setThumb': return { ...state, photos: state.photos.map((p) => (p.id === a.id ? { ...p, th: 1, thumb: a.tu || `/api/media/${p.id}?thumb=1` } : p)) };
    case 'localImage': return { ...state, photos: state.photos.map((p) => (p.id === a.id ? { ...p, ...a.patch } : p)) }; // on this screen only, nothing is sent
    case 'replaceImage': { const ev = a.ev || Date.now(); return { ...state, photos: state.photos.map((p) => (p.id === a.id ? { ...p, pending: false, tgMsgId: a.tgMsgId, size: a.size, w: a.w, h: a.h, mime: a.mime, name: a.name, ev, th: a.thumbMsgId ? 1 : p.th, src: a.u || `/api/media/${p.id}?v=${ev}`, thumb: a.thumbMsgId ? (a.tu || `/api/media/${p.id}?thumb=1&v=${ev}`) : p.thumb } : p)) }; }
    case 'updatePhoto': return { ...state, photos: state.photos.map((p) => (p.id === a.id ? { ...p, ...a.patch } : p)) };
    case 'addCircle': return { ...state, circles: [...state.circles, a.circle] };
    case 'updateCircle': return { ...state, circles: state.circles.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'deleteCircle': return { ...state, circles: state.circles.filter((c) => c.id !== a.id) };
    case 'favPhotos': { // hearts: personal to the signed-in person
      const set = new Set(state.favPhotos);
      for (const id of a.ids) (a.on === false ? set.delete(id) : set.add(id));
      return { ...state, favPhotos: [...set] };
    }
    case 'favAlbum': {
      const set = new Set(state.favAlbums);
      if (a.on === false) set.delete(a.id); else set.add(a.id);
      return { ...state, favAlbums: [...set] };
    }
    case 'addComment': return { ...state, comments: [...state.comments, a.comment] };
    case 'deleteComment': return { ...state, comments: state.comments.filter((c) => c.id !== a.id) };
    default: return state;
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const ref = useRef(state);
  ref.current = state;
  const user = useSession();
  const userRef = useRef(user);
  userRef.current = user;
  const uid_ = user?.id;
  const admin = isAdmin(user);

  /* ---- server sync: load from Neon, then send every change as a small "op" (in order, one at a time) ---- */
  const pending = useRef(0);
  const chain = useRef(Promise.resolve());
  const lastJson = useRef('');
  const verRef = useRef(null); // the server's change counter at the last full load
  const failedOnce = useRef(false);

  const load = useCallback(async (silent) => {
    try {
      if (silent && verRef.current !== null) { // background check: one tiny request; only download everything when something changed
        const r = await fetch('/api/library?v=1', { cache: 'no-store' }).catch(() => null);
        const d = r && r.ok ? await r.json().catch(() => null) : null;
        if (d && d.v != null && String(d.v) === verRef.current) return;
      }
      const res = await fetch('/api/library', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load your library.');
      verRef.current = res.headers.get('x-lib-v');
      const j = JSON.stringify(data);
      if (j === lastJson.current && silent) return;
      lastJson.current = j;
      dispatch({ type: 'hydrate', data });
    } catch (e) {
      if (!silent) dispatch({ type: 'failed', error: e.message || 'Could not load your library.' });
    }
  }, []);

  useEffect(() => { load(false); }, [load]);
  // Sync problems show as a notification that stays until it is fixed or dismissed.
  useEffect(() => {
    if (state.error && state.ready) notify({ key: 'sync-error', type: 'error', title: 'Couldn’t sync', text: state.error, duration: 0, action: { label: 'Retry', onClick: () => load(false) } });
    else dismissToast('sync-error');
  }, [state.error, state.ready, load]);
  useEffect(() => {
    const refresh = () => { if (pending.current === 0 && document.visibilityState === 'visible') load(true); };
    const t = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const sendRef = useRef(null);
  sendRef.current = (op) => {
    pending.current += 1;
    const done = chain.current
      .then(() => fetch('/api/ops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops: [op] }) }))
      .then((r) => { if (!r.ok) throw new Error('save-failed'); return true; })
      .catch(() => { failedOnce.current = true; return false; })
      .finally(() => {
        pending.current -= 1;
        if (pending.current === 0 && failedOnce.current) {
          failedOnce.current = false;
          load(false).then(() => dispatch({ type: 'failed', error: 'A change could not be saved, so your library was reloaded from the server.' }));
        }
      });
    chain.current = done;
    return done; // true once the server has applied it, false if it could not be saved
  };

  /* Pratik (admin) sees everything. Anyone else only sees what they made (plus any photos inside their own events). */
  const visible = useMemo(() => {
    if (admin) return { albums: state.albums, photos: state.photos, comments: state.comments };
    const albums = state.albums.filter((a) => ownerOf(a) === uid_);
    const albumIds = new Set(albums.map((a) => a.id));
    const photos = state.photos.filter((p) => ownerOf(p) === uid_ || (p.albumId && albumIds.has(p.albumId)) || (p.sharedWith || []).includes(uid_));
    const photoIds = new Set(photos.map((p) => p.id));
    const comments = state.comments.filter((c) => (c.targetType === 'album' ? albumIds.has(c.targetId) : photoIds.has(c.targetId)));
    return { albums, photos, comments };
  }, [admin, uid_, state.albums, state.photos, state.comments]);

  const derived = useMemo(() => {
    const photoMap = new Map(visible.photos.map((p) => [p.id, p]));
    const albumMap = new Map(visible.albums.map((a) => [a.id, a]));
    const byAlbum = new Map();
    const lobby = [];
    for (const p of visible.photos) {
      if (p.albumId && albumMap.has(p.albumId)) {
        if (!byAlbum.has(p.albumId)) byAlbum.set(p.albumId, []);
        byAlbum.get(p.albumId).push(p);
      } else lobby.push(p);
    }
    for (const list of byAlbum.values()) list.sort((a, b) => a.takenAt.localeCompare(b.takenAt));
    lobby.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    const commentCount = new Map();
    for (const c of visible.comments) {
      const k = c.targetType + ':' + c.targetId;
      commentCount.set(k, (commentCount.get(k) || 0) + 1);
    }
    const sorted = [...visible.albums].sort((a, b) => b.date.localeCompare(a.date));
    const events = sorted.filter((a) => a.type === 'event');
    const yearSet = new Set(visible.albums.map((a) => yearOf(a.date)));
    const years = [...yearSet].sort((a, b) => b - a).map((year) => {
      const inYear = sorted.filter((a) => yearOf(a.date) === year);
      const evs = inYear.filter((a) => a.type === 'event');
      const dayAlbums = inYear.filter((a) => a.type === 'day');
      const dayPhotos = dayAlbums.flatMap((a) => (byAlbum.get(a.id) || []).map((p) => ({ photo: p, album: a })));
      return { year, events: evs, dayAlbums, dayPhotos };
    });

    /* Which circles each event / photo shows in. "All" is not stored: everything is always in it. */
    const albumCircles = new Map(); // albumId -> Set(circleId)
    const put = (m, k, id) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(id); };
    const allCircles = state.circles;
    for (const c of allCircles) for (const aid of c.albumIds || []) put(albumCircles, aid, c.id);
    const known = new Set(allCircles.map((c) => c.id));
    const photoCircles = new Map(); // photoId -> Set(circleId): its own circles plus the ones it gets from its event
    for (const p of visible.photos) {
      const set = new Set((p.circleIds || []).filter((id) => known.has(id)));
      if (p.albumId) for (const id of albumCircles.get(p.albumId) || []) set.add(id);
      photoCircles.set(p.id, set);
    }
    return { photoMap, albumMap, byAlbum, lobby, commentCount, sorted, events, years, albumCircles, photoCircles };
  }, [visible, state.circles, admin]);

  /* Hearts (photos) and stars (events / random days): only the ones this person can still see. Kept apart so a heart does not redo everything above. */
  const favs = useMemo(() => {
    const favPhotoIds = new Set(state.favPhotos.filter((id) => derived.photoMap.has(id)));
    const favAlbumIds = new Set(state.favAlbums.filter((id) => derived.albumMap.has(id)));
    const favPhotoList = visible.photos.filter((p) => favPhotoIds.has(p.id)).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    const favAlbumList = derived.sorted.filter((a) => favAlbumIds.has(a.id));
    return { favPhotoIds, favAlbumIds, favPhotoList, favAlbumList };
  }, [visible.photos, derived, state.favPhotos, state.favAlbums]);

  const actions = useMemo(() => {
    const act = (a) => { dispatch(a); sendRef.current(a); };
    const me = () => userRef.current?.id;

    /* The random-day album for a date (made if it does not exist yet). */
    const ensureDay = (date, count, title = '') => {
      const s = ref.current;
      const existing = s.albums.find((x) => x.type === 'day' && x.date === date && ownerOf(x) === ownerOf({ owner: me() }));
      if (existing) {
        if (title && title !== existing.title) act({ type: 'updateAlbum', id: existing.id, patch: { title } }); // a name typed now renames the day
        return existing.id;
      }
      let id = 'd-' + date;
      if (s.albums.some((x) => x.id === id)) id = uid('d-');
      const wd = WEEKDAYS[new Date(date + 'T00:00:00Z').getUTCDay()];
      act({ type: 'addAlbum', album: { id, type: 'day', title: title || (count === 1 ? `${wd} single` : `${wd} snaps`), date, endDate: null, description: '', cover: null, tint: s.albums.length % 5, owner: me() } });
      return id;
    };
    const newEvent = (title, date, description = '', endDate = null) => {
      const id = uid('e-');
      act({ type: 'addAlbum', album: { id, type: 'event', title: title || 'Untitled event', date, endDate: endDate && endDate > date ? endDate : null, description, cover: null, tint: ref.current.albums.length % 5, owner: me() } });
      return id;
    };
    /* A new upload becomes the cover when the event has none, or when its cover is gone (deleted or moved away). A cover that is still there stays. */
    const ensureCover = (albumId, photoId) => {
      const s = ref.current;
      const target = s.albums.find((x) => x.id === albumId);
      const fine = target && target.cover && s.photos.some((p) => p.id === target.cover && p.albumId === albumId);
      if (!fine) act({ type: 'updateAlbum', id: albumId, patch: { cover: photoId } });
    };
    /* Put an event into exactly these circles (every other circle loses it). */
    const setAlbumCircles = (albumId, circleIds) => {
      for (const c of ref.current.circles) {
        const want = circleIds.includes(c.id);
        const has = (c.albumIds || []).includes(albumId);
        if (want !== has) act({ type: 'updateCircle', id: c.id, patch: { albumIds: want ? [...(c.albumIds || []), albumId] : c.albumIds.filter((x) => x !== albumId) } });
      }
    };
    const setPhotoCircles = (ids, add, remove = []) => { if (ids.length && (add.length || remove.length)) act({ type: 'circlePhotos', ids, add, remove }); };

    /* A photo in an event or random day shows on that album's dates everywhere (All photos, Timeline, viewer): a photo outside
       the album's date range moves to the nearest day of it (its time of day stays). Photos already inside the range keep their own day. */
    const clampTo = (idSet, start, end) => {
      const byDate = new Map();
      for (const p of ref.current.photos) {
        if (!idSet.has(p.id)) continue;
        const d = String(p.takenAt).slice(0, 10);
        const to = d < start ? start : d > end ? end : null;
        if (!to) continue;
        if (!byDate.has(to)) byDate.set(to, []);
        byDate.get(to).push(p.id);
      }
      for (const [d, list] of byDate) act({ type: 'setPhotosDate', ids: list, date: d });
    };

    /* Dates are the ones the person confirmed (detected from the photo, then editable), never the upload time. */
    const changePhotoDate = (ids, { date, time } = {}) => {
      if (!ids.length || !date) return;
      const s = ref.current;
      const list = s.photos.filter((p) => ids.includes(p.id));
      if (time && ids.length === 1) act({ type: 'updatePhoto', id: ids[0], patch: { takenAt: makeTaken(date, time) } });
      else act({ type: 'setPhotosDate', ids, date });
      // A photo in a random-day album follows its date into the day it now belongs to (the old day goes away if it is left empty).
      const moving = list.filter((p) => { const al = p.albumId && s.albums.find((x) => x.id === p.albumId); return al && al.type === 'day' && al.date !== date && ownerOf(al) === me(); });
      if (!moving.length) return;
      const mids = moving.map((p) => p.id);
      const target = ensureDay(date, mids.length);
      act({ type: 'movePhotos', ids: mids, albumId: target });
      ensureCover(target, mids[0]);
      for (const oid of new Set(moving.map((p) => p.albumId))) {
        if (!s.photos.some((p) => p.albumId === oid && !mids.includes(p.id))) act({ type: 'deleteAlbum', id: oid, keepPhotos: true, quiet: true });
      }
    };

    const filePhotos = (ids, dest, opts = {}) => {
      const circleIds = opts.circleIds || [];
      const s = ref.current;
      const from = new Set(s.photos.filter((p) => ids.includes(p.id) && p.albumId).map((p) => p.albumId)); // where they are now
      /* A random day left with nothing in it goes away. */
      const tidy = (target) => {
        for (const oid of from) {
          const al = s.albums.find((x) => x.id === oid);
          if (oid !== target && al && al.type === 'day' && ownerOf(al) === me() && !s.photos.some((p) => p.albumId === oid && !ids.includes(p.id))) act({ type: 'deleteAlbum', id: oid, keepPhotos: true, quiet: true });
        }
      };
      if (!ids.length) return { albumId: null };
      if (dest.kind === 'lobby') { // back to the lobby
        act({ type: 'movePhotos', ids, albumId: null });
        tidy(null);
        return { albumId: null };
      }
      let albumId = null;
      let range = null; // the dates the album covers; photos outside it move onto it
      if (dest.kind === 'event') {
        albumId = dest.albumId;
        const al = s.albums.find((x) => x.id === albumId);
        if (al) range = [al.date, al.endDate || al.date];
      } else if (dest.kind === 'new') {
        // With the default date (the earliest photo's day) the event spans all the photos' days; a date the person chose wins.
        const days = s.photos.filter((p) => ids.includes(p.id)).map((p) => String(p.takenAt).slice(0, 10)).sort();
        const start = dest.date;
        const end = days.length && start === days[0] && days[days.length - 1] > start ? days[days.length - 1] : start;
        albumId = newEvent(dest.title, start, '', end);
        range = [start, end];
        if (circleIds.length) setAlbumCircles(albumId, circleIds); // a new event carries its circles itself
      } else if (dest.kind === 'day') {
        albumId = ensureDay(dest.date, ids.length, dest.title || '');
        const off = s.photos.filter((p) => ids.includes(p.id) && String(p.takenAt).slice(0, 10) !== dest.date).map((p) => p.id);
        if (off.length) act({ type: 'setPhotosDate', ids: off, date: dest.date }); // the photo shows on the day it was filed under
      }
      if (!albumId) return { albumId: null };
      act({ type: 'movePhotos', ids, albumId });
      if (range) clampTo(new Set(ids), range[0], range[1]);
      if (ids.length === 1 && typeof opts.caption === 'string') act({ type: 'updatePhoto', id: ids[0], patch: { caption: opts.caption.slice(0, 2000) } });
      ensureCover(albumId, ids[0]);
      tidy(albumId);
      if (dest.kind !== 'new') setPhotoCircles(ids, circleIds);
      return { albumId };
    };

    /* Bring items back from the bin (kind: 'photo' | 'album' | 'circle'). Sent in order after any delete still on its way, then the library is reloaded. */
    const restoreItems = (items) => {
      if (!items.length) return Promise.resolve();
      sendRef.current({ type: 'restore', items });
      return chain.current.then(() => { pingBin(); return loadRef.current(false); });
    };
    const binToast = (kind, ids, title, afterUndo) => { chain.current.then(pingBin); return notify({
      key: 'bin-' + kind, type: 'info', title, text: 'Kept for 30 days in Settings › Recently deleted.', duration: 7000,
      action: { label: 'Undo', onClick: () => { restoreItems(ids.map((id) => ({ kind, id }))).then(() => { if (afterUndo) afterUndo(); notify({ key: 'bin-' + kind, type: 'success', title: 'Restored' }); }); } },
    }); };

    return {
    uploadPhotos(files, dest, opts = {}) {
      /* `files` are items already stored in Telegram: { tgMsgId, thumbMsgId, kind, mime, name, size, w, h, duration, takenAt } */
      const circleIds = opts.circleIds || [];
      const fallback = new Date().toISOString();
      let fixedAlbum = null;
      let range = null; // photos taken outside the event's dates are shown on the event's dates
      if (dest.kind === 'event') {
        fixedAlbum = dest.albumId;
        const al = ref.current.albums.find((x) => x.id === fixedAlbum);
        if (al) range = [al.date, al.endDate || al.date];
      } else if (dest.kind === 'new') {
        const days = files.map((f) => String(f.takenAt || fallback).slice(0, 10)).sort();
        const start = dest.date;
        const end = days.length && start === days[0] && days[days.length - 1] > start ? days[days.length - 1] : start;
        fixedAlbum = newEvent(dest.title, start, dest.description, end);
        range = [start, end];
        if (circleIds.length) setAlbumCircles(fixedAlbum, circleIds);
      }
      const dayOf = new Map(); // date -> album id (random days: each photo goes to the day it was taken)
      if (dest.kind === 'day') {
        const counts = new Map();
        for (const f of files) { const d = String(f.takenAt || fallback).slice(0, 10); counts.set(d, (counts.get(d) || 0) + 1); }
        for (const [d, n] of counts) dayOf.set(d, ensureDay(d, n, dest.title || ''));
      }
      const photos = files.map((f) => {
        const id = uid('p');
        let takenAt = f.takenAt || fallback;
        if (range) {
          const d = takenAt.slice(0, 10);
          if (d < range[0]) takenAt = range[0] + takenAt.slice(10);
          else if (d > range[1]) takenAt = range[1] + takenAt.slice(10);
        }
        const albumId = fixedAlbum || (dest.kind === 'day' ? dayOf.get(takenAt.slice(0, 10)) : null);
        return {
          id, albumId: albumId || null, kind: f.kind, mime: f.mime, name: f.name, size: f.size, w: f.w, h: f.h, duration: f.duration ?? null,
          tgMsgId: f.tgMsgId, thumbMsgId: f.thumbMsgId || null,
          src: f.u || `/api/media/${id}`, thumb: f.u !== undefined ? (f.tu || null) : (f.thumbMsgId ? `/api/media/${id}?thumb=1` : null),
          takenAt, caption: String(f.caption || '').slice(0, 2000), owner: me(), circleIds: dest.kind === 'new' ? [] : circleIds,
        };
      });
      act({ type: 'addPhotos', photos });
      const firstIn = new Map();
      for (const p of photos) if (p.albumId && !firstIn.has(p.albumId)) firstIn.set(p.albumId, p.id);
      for (const [aid, pid] of firstIn) ensureCover(aid, pid);
      return { albumId: firstIn.size === 1 ? [...firstIn.keys()][0] : null, albumIds: [...firstIn.keys()] };
    },
    filePhotos,
    changePhotoDate,
    setPhotoCircles,
    setAlbumCircles,
    addAlbum: (album) => { const id = uid('e-'); act({ type: 'addAlbum', album: { id, type: 'event', endDate: null, description: '', cover: null, tint: ref.current.albums.length % 5, owner: me(), ...album } }); return id; },
    updateAlbum: (id, patch) => {
      act({ type: 'updateAlbum', id, patch });
      if ('date' in patch || 'endDate' in patch) { // new dates for an event / day: its photos follow them
        const al = ref.current.albums.find((x) => x.id === id);
        if (!al) return;
        const start = patch.date || al.date;
        const end = ('endDate' in patch ? patch.endDate : al.endDate) || start;
        clampTo(new Set(ref.current.photos.filter((p) => p.albumId === id).map((p) => p.id)), start, end);
      }
    },
    /* Deleting never wipes anything at once: the item goes to "Recently deleted" (Settings) for 30 days, with an Undo. */
    deleteAlbum: (id, keepPhotos) => { act({ type: 'deleteAlbum', id, keepPhotos }); binToast('album', [id], 'Event moved to Recently deleted'); },
    movePhotos: (ids, albumId) => act({ type: 'movePhotos', ids, albumId }),
    deletePhotos: (ids) => {
      const gone = new Set(ids);
      const wasCover = ref.current.albums.filter((al) => gone.has(al.cover)).map((al) => ({ id: al.id, cover: al.cover })); // events whose cover is about to go
      act({ type: 'deletePhotos', ids }); // each of those events takes another photo as its cover straight away
      binToast('photo', ids, ids.length === 1 ? 'Photo moved to Recently deleted' : `${ids.length} photos moved to Recently deleted`,
        wasCover.length ? () => wasCover.forEach((w) => act({ type: 'updateAlbum', id: w.id, patch: { cover: w.cover } })) : undefined); // Undo puts the old cover back too
    },
    restoreItems,
    transferAlbum: (id, userId) => act({ type: 'transferAlbum', id, userId }),
    updatePhoto: (id, patch) => act({ type: 'updatePhoto', id, patch }),
    /* Show an edited picture at once (from this device) while it uploads; `patch` is { src, thumb, w, h, pending }. Nothing goes to the server. */
    localImage: (id, patch) => dispatch({ type: 'localImage', id, patch }),
    /* An edited photo (already stored in Telegram with its preview) takes the place of the old one. */
    /* The new picture only takes over on screen once the server has it, so the browser never asks for it too early (and gets the old one). Resolves true / false. */
    replaceImage: (id, f) => {
      const a = { type: 'replaceImage', id, ev: Date.now(), tgMsgId: f.tgMsgId, thumbMsgId: f.thumbMsgId || null, size: f.size, w: f.w, h: f.h, mime: f.mime, name: f.name, u: f.u, tu: f.tu };
      return sendRef.current(a).then((ok) => { if (ok) dispatch(a); return ok; });
    },
    setThumb: (id, thumbMsgId) => act({ type: 'setThumb', id, thumbMsgId, tu: urlOf(thumbMsgId) }), // tu: the blob: URL in local mode (null otherwise)
    addCircle: (name, albumIds, tint = 0, icon = '', color = '', kind = 'other') => { const id = uid('c-'); act({ type: 'addCircle', circle: { id, name, albumIds, tint, kind, ...(icon ? { icon } : {}), ...(color ? { color } : {}) } }); return id; },
    updateCircle: (id, patch) => act({ type: 'updateCircle', id, patch }),
    deleteCircle: (id, quiet = false) => { act({ type: 'deleteCircle', id, quiet }); if (!quiet) binToast('circle', [id], 'Circle moved to Recently deleted'); },
    addComment: (targetType, targetId, text) => act({ type: 'addComment', comment: { id: uid('c'), targetType, targetId, author: userRef.current?.name || 'Pratik', authorId: userRef.current?.id, text, at: new Date().toISOString() } }),
    deleteComment: (id) => act({ type: 'deleteComment', id }),
    setFavPhotos: (ids, on = true) => { if (ids.length) act({ type: 'favPhotos', ids: [...ids].slice(0, 500), on }); },
    toggleFavPhoto: (id) => act({ type: 'favPhotos', ids: [id], on: !ref.current.favPhotos.includes(id) }),
    toggleFavAlbum: (id) => act({ type: 'favAlbum', id, on: !ref.current.favAlbums.includes(id) }),
    };
  }, []);

  const value = useMemo(() => ({ ...state, albums: visible.albums, photos: visible.photos, comments: visible.comments, ...derived, ...favs, actions, refresh: () => load(true) }), [state, admin, visible, derived, favs, actions, load]);
  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}