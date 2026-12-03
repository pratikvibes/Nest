'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { USERS } from './users';

/* Name / email / photo that each person can change. Saved in Neon, so both of you see the same names and icons on every device. */
export const initialOf = (name) => (String(name || '').trim().slice(0, 1) || '?').toUpperCase();

function build(over) {
  const out = {};
  for (const id of Object.keys(USERS)) {
    const base = USERS[id];
    const o = (over && over[id]) || {};
    const name = String(o.name || '').trim() || base.name;
    out[id] = { ...base, name, initial: initialOf(name), email: o.email || '', image: o.image || '', icon: '' };
  }
  return out;
}

const fallback = build(null);
const Ctx = createContext({ get: (id) => fallback[id] || null, update() {}, loaded: true });
export const useProfiles = () => useContext(Ctx);

export function ProfilesProvider({ children }) {
  const [over, setOver] = useState({});
  const [loaded, setLoaded] = useState(false); // false until the saved names / photos arrive: avatars and names show as skeletons meanwhile

  useEffect(() => {
    let live = true;
    const pull = (first) => fetch('/api/profile', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && typeof d === 'object') setOver((o) => (JSON.stringify(o) === JSON.stringify(d) ? o : d)); })
      .catch(() => {})
      .finally(() => { if (live && first) setLoaded(true); });
    pull(true);
    /* the other person may change their photo while this one is open: pick it up when the tab is shown again, and now and then */
    const again = () => { if (document.visibilityState === 'visible') pull(false); };
    const t = setInterval(again, 45000);
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', again); window.removeEventListener('focus', again); };
  }, []);

  const users = useMemo(() => build(over), [over]);
  const get = useCallback((id) => users[id] || null, [users]);
  const update = useCallback((id, patch) => {
    if (!USERS[id]) return;
    setOver((o) => {
      const next = { ...(o[id] || {}), ...patch };
      fetch('/api/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId: id, name: next.name || '', email: next.email || '', image: next.image || '' }) }).catch(() => {});
      return { ...o, [id]: next };
    });
  }, []);
  const value = useMemo(() => ({ get, update, loaded }), [get, update, loaded]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/* Reads an image file, crops it to a centred square and shrinks it to a small JPEG data URL (small enough to store in the database). */
export function resizeImage(file, px = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        const c = document.createElement('canvas');
        c.width = c.height = px;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, px, px);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, px, px);
        resolve(c.toDataURL('image/jpeg', 0.86));
      } catch (e) { reject(e); }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}