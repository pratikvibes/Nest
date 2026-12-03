'use client';
import { useEffect, useRef, useState } from 'react';
import { useLibrary } from '../core/store';
import { useSession } from '../core/session';
import { isAdmin, ownerOf } from '../core/users';
import { grabPoster, readDuration, uploadThumb } from '../core/media';

const KEY = 'nest-thumb-failed';
const IDLE_MS = 8000; // wait for this long without scrolling, tapping or typing before doing any background work
const readFailed = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { return new Set(); } };
const saveFailed = (set) => { try { localStorage.setItem(KEY, JSON.stringify([...set].slice(-500))); } catch (e) { /* storage may be blocked */ } };

/* Every video should have a preview image, wherever it came from (website, Telegram, an old upload).
   When one has none, this makes a poster frame in the browser, stores it, and the tile switches to it. One video at a time, in the background.
   A video the browser can't decode is remembered and not tried again. */
export default function ThumbBackfill() {
  const { photos, ready, actions } = useLibrary();
  const me = useSession();
  const busy = useRef(false);
  const tried = useRef(null);
  const [tick, setTick] = useState(0);
  const lastMove = useRef(Date.now());

  // note every sign of the person using the site
  useEffect(() => {
    const note = () => { lastMove.current = Date.now(); };
    const evs = ['scroll', 'wheel', 'pointerdown', 'pointermove', 'keydown', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, note, { passive: true, capture: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, note, { capture: true }));
  }, []);

  useEffect(() => {
    if (!ready || !me || busy.current) return undefined;
    const quiet = Date.now() - lastMove.current;
    if (quiet < IDLE_MS) { // still browsing: come back once it has been quiet for a while
      const t = setTimeout(() => setTick((x) => x + 1), IDLE_MS - quiet + 100);
      return () => clearTimeout(t);
    }
    if (!tried.current) tried.current = readFailed();
    const admin = isAdmin(me);
    const mine = (p) => admin || ownerOf(p) === me.id;
    const next = photos.find((p) => p.kind === 'video' && !p.thumb && !tried.current.has(p.id) && mine(p));
    if (!next) {
      // Every video preview shows its length: an older video that has none gets it read once (from its metadata) and saved.
      const nod = photos.find((p) => p.kind === 'video' && !(p.duration > 0) && !tried.current.has('d' + p.id) && mine(p));
      if (!nod) return undefined;
      busy.current = true;
      tried.current.add('d' + nod.id);
      (async () => {
        let ok = false;
        try {
          const d = await readDuration(nod.src);
          if (d) { actions.updatePhoto(nod.id, { duration: d }); ok = true; }
        } catch (e) { /* ignore */ }
        if (!ok) saveFailed(tried.current);
        busy.current = false;
        setTick((t) => t + 1);
      })();
      return undefined;
    }
    busy.current = true;
    tried.current.add(next.id);
    (async () => {
      let ok = false;
      try {
        const r = await grabPoster(next.src, 25000);
        if (r?.thumb) {
          actions.setThumb(next.id, await uploadThumb(r.thumb));
          if (r.duration > 0) actions.updatePhoto(next.id, { duration: r.duration });
          ok = true;
        }
      } catch (e) { /* try again another day */ }
      if (ok) tried.current.delete(next.id); else saveFailed(tried.current);
      busy.current = false;
      setTick((t) => t + 1);
    })();
  }, [photos, ready, me, actions, tick]);

  return null;
}