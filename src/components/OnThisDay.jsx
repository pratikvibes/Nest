'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { useLibrary } from '../core/store';
import { useUI } from '../core/ui';

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MAX = 10; // slides in the "On this day" box
const MONTH_MAX = 15; // slides in the "highlights" box
const SLIDE_MS = 3800;

const monthOf = (p) => Number(String(p.takenAt).slice(5, 7));
const dayOf = (p) => Number(String(p.takenAt).slice(8, 10));
const doy = (m, d) => Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 864e5); // non-leap year, so Feb 29 never breaks the sums
const gapOf = (a, b) => { const g = Math.abs(a - b); return Math.min(g, 365 - g); };

/* small seeded shuffle, so the "random" picks do not jump around on every redraw */
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(list, rand) { const a = list.slice(); for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* Slideshow: cross-fades, auto-plays, pauses on hover/touch, arrows + dots, click opens the viewer. */
function Slideshow({ photos, onOpen, title, name }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = photos.length;
  const key = photos.map((p) => p.id).join('|');
  useEffect(() => setI(0), [key]);
  useEffect(() => {
    if (n < 2 || paused) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % n), SLIDE_MS);
    return () => clearInterval(t);
  }, [n, paused, key]);
  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);
  if (!n) return null;
  const cur = Math.min(i, n - 1);
  return (
    <div className="otd-show" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)} onTouchEnd={() => setPaused(false)}>
      <ul className="otd-slides">
        {photos.map((p, k) => (
          <li key={p.id} className={k === cur ? 'on' : ''} aria-hidden={k !== cur}>
            {Math.abs(k - cur) <= 1 || (cur === 0 && k === n - 1) || (cur === n - 1 && k === 0) ? (
              <button type="button" className="otd-slide" tabIndex={k === cur ? 0 : -1} onClick={() => onOpen(k)} aria-label={`Open ${name} photo`}>
                <PhotoImg photo={p} badge="sm" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="otd-shade" />
      <h2 className="otd-title">{title}</h2>
      {n > 1 && (
        <>
          <button type="button" className="otd-nav prev" onClick={() => go(-1)} aria-label="Previous photo"><Icon name="left" size={16} /></button>
          <button type="button" className="otd-nav next" onClick={() => go(1)} aria-label="Next photo"><Icon name="right" size={16} /></button>
          <div className="otd-dots" aria-hidden="true">
            {photos.map((p, k) => <span key={p.id} className={k === cur ? 'on' : ''} />)}
          </div>
          <span className="otd-count">{cur + 1}/{n}</span>
        </>
      )}
    </div>
  );
}

/* Home side: two boxes.
   1) "On this day": photos taken on today's date in any year (max 10, favourites first). Nothing on this exact day -> the closest dates.
   2) "<Month> highlights": random photos from this month in every year (max 15), favourites of the month always included. */
export default function OnThisDay() {
  const { photos: allMedia, albums, favPhotoIds, favAlbumIds } = useLibrary();
  /* pictures only: videos (and their previews) never show in these two boxes */
  const photos = useMemo(() => allMedia.filter((p) => p.kind !== 'video'), [allMedia]);
  const { openViewer } = useUI();
  const [seed, setSeed] = useState(() => { const d = new Date(); return d.getFullYear() * 400 + (d.getMonth() + 1) * 32 + d.getDate(); });
  useEffect(() => setSeed(Math.floor(Math.random() * 1e9)), []); // a fresh random mix on every visit (after mount, so server and browser agree)

  const data = useMemo(() => {
    const now = new Date();
    const Y = now.getFullYear(), M = now.getMonth() + 1, D = now.getDate();
    const today = doy(M, D);
    const rand = rng(seed);

    /* a starred event counts as a favourite too: its cover (or first photo) stands in for it */
    const eventPick = new Map(); // album id -> photo
    for (const al of albums) {
      if (!favAlbumIds.has(al.id)) continue;
      const cover = al.cover && photos.find((p) => p.id === al.cover);
      const any = cover || photos.find((p) => p.albumId === al.id);
      if (any) eventPick.set(al.id, { photo: any, date: al.date || any.takenAt });
    }
    const favs = photos.filter((p) => favPhotoIds.has(p.id));
    const favDayLike = (m, d, maxGap) => {
      const out = [...favs.filter((p) => gapOf(doy(monthOf(p), dayOf(p)), doy(m, d)) <= maxGap)];
      for (const { photo, date } of eventPick.values()) {
        if (gapOf(doy(Number(String(date).slice(5, 7)), Number(String(date).slice(8, 10))), doy(m, d)) <= maxGap) out.push(photo);
      }
      return out;
    };

    /* ----- box 1: this day ----- */
    const ranked = photos.map((p) => ({ p, diff: gapOf(doy(monthOf(p), dayOf(p)), today) })).sort((a, b) => a.diff - b.diff || b.p.takenAt.localeCompare(a.p.takenAt));
    const exact = ranked.filter((x) => x.diff === 0).map((x) => x.p);
    let dayPool = exact, near = false;
    if (!exact.length && ranked.length) { // nothing on this very day: the photos closest to it
      near = true;
      dayPool = ranked.slice(0, DAY_MAX * 3).map((x) => x.p);
    }
    const dayFavs = [...new Map(favDayLike(M, D, near ? (ranked[0] ? ranked[0].diff + 6 : 0) : 0).map((p) => [p.id, p])).values()];
    const dayIds = new Set();
    const day = [];
    for (const p of [...dayFavs, ...dayPool]) { if (day.length >= DAY_MAX) break; if (!dayIds.has(p.id)) { dayIds.add(p.id); day.push(p); } }
    /* inside the box: oldest year last, so "this year" shows first; keep favourites at the very front */
    day.sort((a, b) => (favPhotoIds.has(b.id) - favPhotoIds.has(a.id)) || b.takenAt.localeCompare(a.takenAt));

    /* ----- box 2: this month, every year ----- */
    const monthAll = photos.filter((p) => monthOf(p) === M);
    const monthFavs = [...new Map([...monthAll.filter((p) => favPhotoIds.has(p.id)), ...[...eventPick.values()].filter((e) => Number(String(e.date).slice(5, 7)) === M).map((e) => e.photo)].map((p) => [p.id, p])).values()];
    const pinned = shuffle(monthFavs, rand).slice(0, MONTH_MAX);
    const pinnedIds = new Set(pinned.map((p) => p.id));
    const rest = shuffle(monthAll.filter((p) => !pinnedIds.has(p.id) && !dayIds.has(p.id)), rand);
    const filler = rest.length ? rest : shuffle(monthAll.filter((p) => !pinnedIds.has(p.id)), rand);
    const month = shuffle([...pinned, ...filler.slice(0, Math.max(0, MONTH_MAX - pinned.length))], rand);
    return { M, day, month };
  }, [photos, albums, favPhotoIds, favAlbumIds, seed]);

  const { M, day, month } = data;
  const dayIds = useMemo(() => day.map((p) => p.id), [day]);
  const monthIds = useMemo(() => month.map((p) => p.id), [month]);

  return (
    <>
      <section className="otd otd-top card-a" aria-label="On this day">
        {day.length > 0
          ? <Slideshow photos={day} title="On this day" name="on this day" onOpen={(k) => openViewer(dayIds, k, { title: 'On this day' })} />
          : <div className="otd-empty"><h2 className="otd-title">On this day</h2><Icon name="history" size={26} strokeWidth={1.8} /></div>}
      </section>

      <section className="otd otd-bottom card-a" aria-label={`${LONG[M - 1]} highlights`}>
        {month.length > 0
          ? <Slideshow photos={month} title={`${LONG[M - 1]} highlights`} name={`${LONG[M - 1]} highlights`} onOpen={(k) => openViewer(monthIds, k, { title: `${LONG[M - 1]} highlights` })} />
          : <div className="otd-empty"><h2 className="otd-title">{LONG[M - 1]} highlights</h2><Icon name="history" size={26} strokeWidth={1.8} /></div>}
      </section>
    </>
  );
}