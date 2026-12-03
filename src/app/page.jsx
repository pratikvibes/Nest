'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '../components/Icon';
import HomeSkeleton from '../components/skeletons/HomeSkeleton';
import PhotoImg from '../components/PhotoImg';
import { NestIllustration } from '../components/Illustrations';
import OnThisDay from '../components/OnThisDay';
import { useLibrary } from '../core/store';
import { useUI } from '../core/ui';
import { fmtRange, plural } from '../core/utils';

const RAIL_MAX = 4; // phone: 3 thumbnails, the 4th slot is "+N more"
const TILE = 76, TILE_GAP = 10; // PC thumbnail size / gap (kept in step with the CSS)

/* The "+N more" drop-down: always opens UPWARD, above the button, on phones and on PC. It is drawn on the page itself (not inside the thumbnail strip,
   which scrolls sideways and would cut it off) and kept on screen whatever the strip's scroll position. */
function RailPop({ anchor, popRef, label, children }) {
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current;
      if (!a) return;
      const r = a.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const need = Math.min(vw - 28, vw > 900 ? 440 : 330); // the pop-up's width, so it never runs off the left edge
      const right = Math.min(Math.max(14, vw - r.right), vw - 14 - need);
      setPos({ bottom: Math.round(window.innerHeight - r.top + 12), right: Math.round(right), cx: r.left + r.width / 2 });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor]);
  // point the little arrow at the button
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!el || !pos) return;
    const left = el.getBoundingClientRect().left;
    el.style.setProperty('--ax', `${Math.round(Math.max(18, Math.min(el.offsetWidth - 30, pos.cx - left - 6)))}px`);
  }, [pos, popRef]);
  if (!pos) return null;
  return createPortal(
    <div className="rail-pop" ref={popRef} role="dialog" aria-label={label} style={{ bottom: pos.bottom, right: pos.right, maxWidth: `calc(100vw - ${pos.right + 14}px)` }}>
      <div className="rail-pop-grid">{children}</div>
    </div>,
    document.body
  );
}

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function HomePage() {
  const { ready } = useLibrary();
  return ready ? <HomeContent /> : <HomeSkeleton />;
}

function HomeContent() {
  const { events, byAlbum, lobby } = useLibrary();
  const { openViewer } = useUI();

  const slides = useMemo(() => {
    const out = [];
    // Every event with a cover photo is in the slideshow (the cover is shown as chosen);
    // events without a cover fill up to the 6 most recent, using a landscape photo.
    events.forEach((ev, i) => {
      const list = byAlbum.get(ev.id) || [];
      if (!list.length) return;
      const cover = list.find((p) => p.id === ev.cover);
      if (cover) { out.push({ album: ev, photo: cover, list }); return; }
      if (i < 6) out.push({ album: ev, photo: list.find((p) => p.w >= p.h) || list[0], list });
    });
    return out;
  }, [events, byAlbum]);

  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (!playing || hold || slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setCur((c) => (c + 1) % slides.length), 5600);
    return () => clearInterval(t);
  }, [playing, hold, slides.length]);

  const idx = slides.length ? cur % slides.length : 0;
  const s = slides[idx];

  /* PC: the thumbnails sit on 2 lines; "+N more" is the very last slot of line 2 and opens a small pop-up next to it (no dimming, no blur). */
  const [isPc, setIsPc] = useState(false);
  const [perRow, setPerRow] = useState(9);
  const [pop, setPop] = useState(false);
  const railRef = useRef(null);
  const moreRef = useRef(null);
  const popRef = useRef(null);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const on = () => setIsPc(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const el = railRef.current;
    if (!el || !isPc) return undefined;
    const calc = () => {
      const w = el.clientWidth - 8; // the rail has 4px padding each side
      setPerRow(Math.max(2, Math.floor((w + TILE_GAP) / (TILE + TILE_GAP))));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPc, !!s]); // eslint-disable-line react-hooks/exhaustive-deps
  const cap2 = perRow * 2;
  const pcOverflow = isPc && slides.length > cap2;
  const pcShown = pcOverflow ? slides.slice(0, cap2 - 1) : slides;
  const pcRest = pcOverflow ? slides.slice(cap2 - 1) : [];
  useEffect(() => { if (!pcOverflow && isPc) setPop(false); }, [pcOverflow, isPc]);
  useEffect(() => { setPop(false); }, [isPc]);
  const mobOverflow = !isPc && slides.length > RAIL_MAX;
  const mobShown = mobOverflow ? slides.slice(0, RAIL_MAX - 1) : slides;
  const mobRest = mobOverflow ? slides.slice(RAIL_MAX - 1) : [];
  useEffect(() => {
    if (!pop) return undefined;
    const down = (e) => { if (!moreRef.current?.contains(e.target) && !popRef.current?.contains(e.target)) setPop(false); };
    const key = (e) => { if (e.key === 'Escape') setPop(false); };
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [pop]);
  const go = (d) => setCur((c) => (c + d + slides.length) % slides.length);
  const fan = lobby.slice(0, 3);

  return (
    <div className="home">
      <div className="home-main">
        <div className="stage" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
          {slides.map((sl, i) => (
            <button key={sl.album.id} type="button" className={`slide ${i === idx ? 'on' : ''}`} tabIndex={i === idx ? 0 : -1} aria-hidden={i !== idx}
              onClick={() => openViewer(sl.list.map((p) => p.id), sl.list.findIndex((p) => p.id === sl.photo.id), { albumId: sl.album.id })}
              aria-label={`Open ${sl.album.title}`}>
              <PhotoImg photo={sl.photo} full still eager={i === 0} alt={sl.album.title} badge="none" />
            </button>
          ))}
          {!s && <div className="stage-empty"><NestIllustration /><p>Add your first event to fill this stage.</p></div>}
          {s && (
            <>
              <div className="stage-shade" />
              <div className="stage-title">
                <p aria-live="polite">{s.album.title}</p>
              </div>
              <div className="stage-chips">
                <span className="chip chip-white"><Icon name="calendar" size={13} />{fmtRange(s.album.date, s.album.endDate)}</span>
                <Link href={`/albums/${s.album.id}`} className="chip chip-sun">Open event <Icon name="arrow" size={13} strokeWidth={2.4} /></Link>
              </div>
              <div className="stage-ctrl">
                <button type="button" className="ctrl" onClick={() => go(-1)} aria-label="Previous slide"><Icon name="left" size={18} strokeWidth={2.4} /></button>
                <button type="button" className="ctrl ctrl-main" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}><Icon name={playing ? 'pause' : 'play'} size={16} /></button>
                <button type="button" className="ctrl" onClick={() => go(1)} aria-label="Next slide"><Icon name="right" size={18} strokeWidth={2.4} /></button>
              </div>
            </>
          )}
        </div>
        {s && isPc && (
        <div ref={railRef} className="home-rail two" role="tablist" aria-label="Slides">
          {pcShown.map((sl, i) => (
            <button key={sl.album.id} type="button" role="tab" aria-selected={i === idx} className={i === idx ? 'on' : ''} onClick={() => setCur(i)} aria-label={sl.album.title} title={sl.album.title}>
              <PhotoImg photo={sl.photo} badge="sm" />
            </button>
          ))}
          {pcOverflow && (
            <span className="rail-more-wrap" ref={moreRef}>
              <button type="button" className={`rail-more ${idx >= cap2 - 1 ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={pop} onClick={() => setPop((o) => !o)} aria-label={`Show ${pcRest.length} more`}>
                <PhotoImg photo={slides[cap2 - 1].photo} badge="none" />
                <span className="rail-more-label"><b>+{pcRest.length}</b><small>more</small></span>
              </button>
              {pop && (
                <RailPop anchor={moreRef} popRef={popRef} label="More slides">
                  {pcRest.map((sl, k) => {
                    const i = cap2 - 1 + k;
                    return (
                      <button key={sl.album.id} type="button" className={i === idx ? 'on' : ''} onClick={() => setCur(i)} aria-label={sl.album.title} title={sl.album.title}>
                        <PhotoImg photo={sl.photo} badge="sm" />
                      </button>
                    );
                  })}
                </RailPop>
              )}
            </span>
          )}
        </div>
        )}
        {s && !isPc && (
        <div className="home-rail" role="tablist" aria-label="Slides">
          {mobShown.map((sl, i) => (
            <button key={sl.album.id} type="button" role="tab" aria-selected={i === idx} className={i === idx ? 'on' : ''} onClick={() => setCur(i)} aria-label={sl.album.title}>
              <PhotoImg photo={sl.photo} badge="sm" />
            </button>
          ))}
          {mobOverflow && (
            <span className="rail-more-wrap" ref={moreRef}>
              <button type="button" className={`rail-more ${idx >= RAIL_MAX - 1 ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={pop} onClick={() => setPop((o) => !o)} aria-label={`Show ${mobRest.length} more`}>
                <PhotoImg photo={slides[RAIL_MAX - 1].photo} badge="none" />
                <span className="rail-more-label"><b>+{mobRest.length}</b><small>more</small></span>
              </button>
              {pop && (
                <RailPop anchor={moreRef} popRef={popRef} label="More slides">
                  {mobRest.map((sl, k) => {
                    const i = RAIL_MAX - 1 + k;
                    return (
                      <button key={sl.album.id} type="button" className={i === idx ? 'on' : ''} onClick={() => { setCur(i); setPop(false); }} aria-label={sl.album.title} title={sl.album.title}>
                        <PhotoImg photo={sl.photo} badge="sm" />
                      </button>
                    );
                  })}
                </RailPop>
              )}
            </span>
          )}
        </div>
        )}
      </div>

      <aside className="home-side">
        <OnThisDay />

        <Link href="/lobby" className="lobbybox card-a" aria-label="Open the lobby">
          <span className="lobbybox-fan" aria-hidden="true">
            {fan.map((p, i) => <span key={p.id} className={`fan f${i}`}><PhotoImg photo={p} badge="none" /></span>)}
            {fan.length === 0 && <Icon name="lobby" size={30} />}
          </span>
          <span className="lobbybox-text">
            <strong>Lobby</strong>
            <small>{lobby.length ? `${plural(lobby.length, 'photo')} waiting for a home` : 'Nothing waiting'}</small>
          </span>
          <Icon name="arrow" size={18} className="lobbybox-arrow" />
        </Link>
      </aside>
    </div>
  );
}