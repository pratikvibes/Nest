'use client';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '../../components/Icon';
import TimelineSkeleton from '../../components/skeletons/TimelineSkeleton';
import Collage from '../../components/Collage';
import CommentBox from '../../components/CommentBox';
import Windowed from '../../components/Windowed';
import CircleDialog, { circleVars } from '../../components/CircleDialog';
import { splitCircles } from '../../core/circleColors';
import CircleLookDialog from '../../components/CircleLookDialog';
import ManageCircles from '../../components/ManageCircles';
import Dropdown from '../../components/Dropdown';
import UserCircle from '../../components/UserCircle';
import { FavStar } from '../../components/FavButtons';
import { downloadZip } from '../../core/zip';
import { useLibrary } from '../../core/store';
import { useUI } from '../../core/ui';
import { useSession } from '../../core/session';
import { useProfiles } from '../../core/profiles';
import { notify } from '../../core/toast';
import { confirmDeleteCircle } from '../../core/confirm';
import { ownerOf } from '../../core/users';
import { MONTHS, fmtRange, plural } from '../../core/utils';

/* One "post" on the train line: an event or a random day. */
function Post({ album, side, index, authorFor, only, narrow }) {
  const author = authorFor(album);
  const { byAlbum, commentCount, favAlbumIds, actions } = useLibrary();
  const { openViewer } = useUI();
  const full = byAlbum.get(album.id) || [];
  const list = only ? full.filter((p) => only.has(p.id)) : full; // in a circle, a post shows just the photos that are in it
  const cover = list.find((p) => p.id === album.cover) || list[0];
  const lead = cover ? [cover, ...list.filter((p) => p.id !== cover.id)] : list;
  const ids = list.map((p) => p.id);
  const isEvent = album.type === 'event';
  const when = fmtRange(album.date, album.endDate); // "24 Nov 2026" / "24–26 Nov 2026"
  const kindTag = <span className={`tl-kind ${isEvent ? 'ev' : 'dy'} ${narrow ? '' : 'chip'}`}><span className="tl-kico"><Icon name={isEvent ? 'sparkle' : 'calendar'} size={narrow ? 12 : 11} strokeWidth={2.4} /></span>{isEvent ? 'Event' : 'Random'}</span>;
  const comments = commentCount.get('album:' + album.id) || 0;
  const videos = list.filter((p) => p.kind === 'video').length;
  const images = list.length - videos;
  const starred = favAlbumIds.has(album.id);

  /* Comment dropdown: the comment pill opens a floating panel OUTSIDE the card (rendered on <body>, so the card and the
     timeline never move). Smart open: it drops below the icon, flips above when there is no room, stays inside the screen
     (on a phone it also keeps clear of the bottom bar), follows the icon while you scroll, and only focuses the input when
     there are no comments yet. Esc or a tap outside closes it, unless a half-written comment is in the box. */
  const [cOpen, setCOpen] = useState(false);
  const [cMounted, setCMounted] = useState(false); // stays mounted after the first open so a draft survives closing
  const [cKey, setCKey] = useState(0);
  const [cPos, setCPos] = useState(null);
  const cBtn = useRef(null);
  const cPanel = useRef(null);
  const toggleComments = () => {
    if (cOpen) { setCOpen(false); return; }
    setCMounted(true); setCOpen(true); setCKey((k) => k + 1);
  };
  useLayoutEffect(() => {
    if (!cOpen) return undefined;
    let raf = 0;
    const place = () => {
      const btn = cBtn.current;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const vv = window.visualViewport;
      const vw = window.innerWidth, vh = vv ? vv.height : window.innerHeight;
      const reserveBottom = vw <= 900 ? 100 : 12; // phone: the bottom bar sits there
      if (r.bottom < 0 || r.top > vh) { setCOpen(false); return; } // the icon scrolled out of sight
      const w = Math.min(340, vw - 24);
      const left = Math.min(Math.max(12, r.left), vw - w - 12);
      const roomBelow = vh - r.bottom - reserveBottom - 8, roomAbove = r.top - 12 - 8;
      const want = Math.min(cPanel.current?.scrollHeight || 260, 380);
      const below = roomBelow >= want || roomBelow >= roomAbove;
      const maxH = Math.max(150, Math.min(below ? roomBelow : roomAbove, 420));
      setCPos({ left, width: w, maxH, below, ax: Math.min(Math.max(r.left + r.width / 2 - left, 20), w - 20),
        ...(below ? { top: r.bottom + 8 } : { bottom: vh - r.top + 8 }) });
    };
    const queue = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
    place();
    window.addEventListener('scroll', queue, true);
    window.addEventListener('resize', queue);
    window.visualViewport?.addEventListener('resize', queue);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', queue, true); window.removeEventListener('resize', queue); window.visualViewport?.removeEventListener('resize', queue); };
  }, [cOpen]);
  useEffect(() => {
    if (!cOpen) return undefined;
    const draft = () => !!cPanel.current?.querySelector('input')?.value.trim();
    const away = (e) => { if (!cPanel.current?.contains(e.target) && !cBtn.current?.contains(e.target) && !draft()) setCOpen(false); };
    const esc = (e) => { if (e.key === 'Escape' && !draft()) { setCOpen(false); cBtn.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [cOpen]);

  /* The star stays hidden until you hover the card (PC) or tap it (phone); a starred card always shows it. */
  const [showStar, setShowStar] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => {
    if (!showStar) return undefined;
    const away = (e) => { if (!cardRef.current?.contains(e.target)) setShowStar(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [showStar]);
  const onCardClick = (e) => {
    if (typeof window === 'undefined' || !window.matchMedia('(hover: none)').matches) return; // PC uses hover
    if (e.target.closest('a, button, [role="button"]')) { setShowStar(true); return; }
    setShowStar((s) => !s);
  };

  return (
    <article ref={cardRef} onClick={onCardClick} className={`tl-card ${side} ${showStar ? 'show-star' : ''} ${starred ? 'is-starred' : ''}`} style={{ '--i': Math.min(index, 6) }}>
      <span className="tl-dot" aria-hidden="true" />
      <FavStar id={album.id} on={starred} toggle={actions.toggleFavAlbum} className="on-tl" size={17} />
      {narrow && kindTag}
      {!narrow && <time className="tl-vdate" dateTime={album.date}>{when}</time>}
      {!narrow && isEvent && <span className="tl-vkind">Event</span>}
      <header className={`tl-head ${narrow ? '' : 'pc'}`}>
        <UserCircle user={author.id} size="md" />
        <span className="tl-who">
          <span className="tl-name"><strong>{author.name}</strong>{author.you && <span className="tl-you">YOU</span>}</span>
          <small>@{author.handle}{narrow ? ` · ${when}` : ''}</small>
        </span>
      </header>

      <Link href={`/albums/${album.id}`} className="tl-title">{album.title}</Link>
      {album.description && <p className="tl-desc">{album.description}</p>}

      <div className="tl-media">
        {lead.length
          ? <Windowed estimate={250} margin={900}><Collage photos={lead} total={list.length} onPick={(i) => openViewer(ids, ids.indexOf(lead[i].id), { albumId: album.id })} /></Windowed>
          : <span className="tl-empty">No photos yet</span>}
      </div>

      <footer className="tl-actions">
        <button ref={cBtn} type="button" className={`tl-pill tl-cmt ${cOpen ? 'on' : ''}`} onClick={toggleComments} aria-expanded={cOpen} aria-haspopup="dialog" aria-controls={`tlc-${album.id}`}
          title={comments ? plural(comments, 'comment') : 'Add a comment'} aria-label={comments ? plural(comments, 'comment') : 'Add a comment'}><Icon name="chat" size={15} />{comments}<i className="tl-caret" aria-hidden="true" /></button>
        {images > 0 && <span className="tl-pill tl-count" title={plural(images, 'photo')} aria-label={plural(images, 'photo')}><Icon name="image" size={15} />{images}</span>}
        {videos > 0 && <span className="tl-pill tl-count tl-vid" title={plural(videos, 'video')} aria-label={plural(videos, 'video')}><Icon name="video" size={16} />{videos}</span>}
        <Link href={`/albums/${album.id}`} className="tl-open">Open<Icon name="external" size={14} strokeWidth={2.2} /></Link>
      </footer>

      {cMounted && typeof document !== 'undefined' && createPortal(
        <div ref={cPanel} id={`tlc-${album.id}`} role="dialog" aria-label={`Comments on ${album.title}`} hidden={!cOpen}
          className={`tl-pop ${cPos?.below === false ? 'above' : 'below'}`}
          style={cPos ? { left: cPos.left, width: cPos.width, maxHeight: cPos.maxH, top: cPos.top, bottom: cPos.bottom, '--ax': `${cPos.ax}px` } : { left: 12, top: 0, visibility: 'hidden' }}>
          <div className="tl-pop-head">
            <strong>Comments</strong>{comments > 0 && <b>{comments}</b>}
            <button type="button" className="tl-pop-x" onClick={() => setCOpen(false)} aria-label="Close comments"><Icon name="close" size={14} /></button>
          </div>
          <CommentBox compact targetType="album" targetId={album.id} placeholder="Add a comment" focusKey={cOpen ? cKey : undefined} />
        </div>,
        document.body
      )}
    </article>
  );
}

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function MonthGroup({ month, items, offset = 0, narrow, authorFor, onlyFor }) {
  const { byAlbum } = useLibrary();
  const memories = items.reduce((n, a) => n + (byAlbum.get(a.id) || []).length, 0);
  // Alternate sides across the WHOLE timeline (`offset` = posts before this month), so a month with one post doesn't always land on the left.
  // The right column starts lower than the left so the two sides interlock.
  const firstLeft = offset % 2 === 0; // which column holds this month's first post
  const left = narrow ? [] : items.filter((_, i) => (offset + i) % 2 === 0);
  const right = narrow ? items : items.filter((_, i) => (offset + i) % 2 === 1);

  return (
    <div className="tl-month" id={`m-${month.key}`}>
      <div className="tl-mark" title={MONTH_LONG[month.m]}>
        <span className="tl-mark-pill">
          <i className="tl-mark-dot" aria-hidden="true" />
          <b>{MONTH_LONG[month.m]}</b>
          <em>{memories}</em>
        </span>
      </div>
      <div className={`tl-cols ${narrow ? 'narrow' : ''}`}>
        {!narrow && (
          <div className="tl-col l">
            {!firstLeft && left.length > 0 && right.length > 0 && <div className="tl-spacer" aria-hidden="true" />}
            {left.map((a) => <Post key={a.id} album={a} side="l" index={items.indexOf(a)} authorFor={authorFor} only={onlyFor(a)} narrow={narrow} />)}
          </div>
        )}
        <div className="tl-col r">
          {!narrow && firstLeft && left.length > 0 && right.length > 0 && <div className="tl-spacer" aria-hidden="true" />}
          {right.map((a) => <Post key={a.id} album={a} side="r" index={items.indexOf(a)} authorFor={authorFor} only={onlyFor(a)} narrow={narrow} />)}
        </div>
      </div>
    </div>
  );
}

function YearSection({ data, base = 0, narrow, authorFor, onlyFor }) {
  const { byAlbum } = useLibrary();
  const items = useMemo(() => [...data.events, ...data.dayAlbums].sort((a, b) => b.date.localeCompare(a.date)), [data]);
  const months = useMemo(() => {
    const map = new Map();
    for (const a of items) {
      const m = Number(a.date.slice(5, 7)) - 1;
      if (!map.has(m)) map.set(m, []);
      map.get(m).push(a);
    }
    return [...map.entries()].sort((x, y) => y[0] - x[0]).map(([m, list]) => ({ month: { m, key: `${data.year}-${m + 1}` }, list }));
  }, [items, data.year]);
  const memories = items.reduce((n, a) => n + (byAlbum.get(a.id) || []).length, 0);
  const secRef = useRef(null);
  const svgRef = useRef(null);
  const pathRef = useRef(null);

  /* One winding line that passes through every card's dot, in time order (PC: big curves, phone: a gentle wiggle). */
  useEffect(() => {
    const sec = secRef.current, svg = svgRef.current, path = pathRef.current;
    if (!sec || !svg || !path) return undefined;
    const draw = () => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const inv = ctm.inverse();
      const to = (x, y) => { const q = new DOMPoint(x, y).matrixTransform(inv); return [q.x, q.y]; };
      const box = svg.getBoundingClientRect();
      const [w, h] = to(box.right, box.bottom);
      const dots = [...sec.querySelectorAll('.tl-dot')].map((d) => { const r = d.getBoundingClientRect(); return to(r.left + r.width / 2, r.top + r.height / 2); }).sort((a, b) => a[1] - b[1]);
      if (!dots.length) { path.setAttribute('d', ''); return; }
      const lx = narrow ? dots[0][0] : w / 2; // phone: the line runs through the dots' own column
      const pts = [[lx, 70], ...dots, [lx, h - 6]];
      let d = `M${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i += 1) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], m = (y2 - y1) / 2;
        if (narrow) { // phone: a gentle S-wiggle between two dots, alternating sides, always passing through each dot
          const a = (i % 2 ? 1 : -1) * Math.min(9, Math.abs(y2 - y1) / 6);
          d += ` C${x1 + a} ${y1 + m} ${x2 - a} ${y2 - m} ${x2} ${y2}`;
        } else d += ` C${x1} ${y1 + m} ${x2} ${y2 - m} ${x2} ${y2}`;
      }
      path.setAttribute('d', d);
    };
    draw();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(draw) : null;
    ro?.observe(sec);
    window.addEventListener('resize', draw);
    const t = setTimeout(draw, 400); // after images / fonts settle
    return () => { ro?.disconnect(); window.removeEventListener('resize', draw); clearTimeout(t); };
  }, [narrow, items]);

  return (
    <section ref={secRef} id={`y${data.year}`} data-year={data.year} className={`tl-sec ${narrow ? 'narrow' : ''}`}>
      <svg ref={svgRef} className="tl-wind" aria-hidden="true"><path ref={pathRef} /></svg>
      <div className="tl-badge">
        <strong>{data.year}</strong>
        <small>{plural(memories, 'memory', 'memories')}</small>
      </div>
      {months.map(({ month, list }, mi) => (
        <MonthGroup key={month.key} month={month} items={list} offset={base + months.slice(0, mi).reduce((n, m) => n + m.list.length, 0)} narrow={narrow} authorFor={authorFor} onlyFor={onlyFor} />
      ))}
    </section>
  );
}

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function TimelinePage() {
  const { ready } = useLibrary();
  return ready ? <TimelineContent /> : <TimelineSkeleton />;
}

function TimelineContent() {
  const { years: allYears, albums, photos, albumMap, circles, byAlbum, photoCircles, actions } = useLibrary();
  const session = useSession();
  const { get } = useProfiles();
  const [active, setActive] = useState(null);
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches); // read at once, so a phone never paints the wide layout first
  const [circleId, setCircleId] = useState('all');
  const [dialog, setDialog] = useState(null); // events step: null | { circle? | draft?, back: 'manage' | 'look' | 'create', from }
  const [manage, setManage] = useState(false);
  const [look, setLook] = useState(null); // name / image / colour step: null | { circle } to edit, or { create: true, draft } for a new circle; `from: 'manage'` adds a Back to Edit circles
  const startNew = (kind = 'other', from = null) => setLook({ create: true, draft: { name: '', icon: '', tint: 0, color: '', kind, albumIds: [] }, from });
  const [circOpen, setCircOpen] = useState(false); // mobile: circles dropdown
  const circRef = useRef(null);
  const [circQ, setCircQ] = useState(''); // PC panel: filter when there are many circles
  const [grpOpen, setGrpOpen] = useState({ person: false, other: false }); // PC panel: People / Other start hidden (tiny icons only)
  const pick = (id) => setCircleId(id);
  const toggleGrp = (k) => setGrpOpen((o) => ({ ...o, [k]: !o[k] }));

  const allKnown = circles;
  const circle = allKnown.find((c) => c.id === circleId) || null;
  const panelCircles = circles;
  const { people: pplAll, other: othAll } = splitCircles(panelCircles);
  const qn = circQ.trim().toLowerCase();
  const pplList = pplAll.filter((c) => c.name.toLowerCase().includes(qn));
  const othList = othAll.filter((c) => c.name.toLowerCase().includes(qn));
  /* An event / day is in a circle when the whole thing is in it, or when some of its photos are. */
  const { idsOf, partial } = useMemo(() => {
    const m = new Map();
    const part = new Map(); // circleId -> Map(albumId -> Set(photoId)) for events that are only partly in the circle
    for (const c of allKnown) {
      const whole = new Set(c.albumIds);
      const some = new Map();
      for (const a of albums) {
        if (whole.has(a.id)) continue;
        const inside = (byAlbum.get(a.id) || []).filter((p) => (p.circleIds || []).includes(c.id));
        if (inside.length) some.set(a.id, new Set(inside.map((p) => p.id)));
      }
      m.set(c.id, new Set([...whole, ...some.keys()]));
      part.set(c.id, some);
    }
    return { idsOf: m, partial: part };
  }, [allKnown, albums, byAlbum, photoCircles]);
  const onlyFor = (a) => (circle ? partial.get(circle.id)?.get(a.id) || null : null);
  useEffect(() => { if (circleId !== 'all' && !circle) setCircleId('all'); }, [circleId, circle]);

  // Only the posts inside the selected circle; "All" shows everything.
  const years = useMemo(() => {
    if (!circle) return allYears;
    const ids = idsOf.get(circle.id) || new Set();
    return allYears
      .map((y) => ({ ...y, events: y.events.filter((a) => ids.has(a.id)), dayAlbums: y.dayAlbums.filter((a) => ids.has(a.id)) }))
      .filter((y) => y.events.length + y.dayAlbums.length > 0);
  }, [allYears, circle, idsOf]);
  const countOf = (c) => allYears.reduce((n, y) => n + [...y.events, ...y.dayAlbums].filter((a) => (idsOf.get(c.id) || new Set()).has(a.id)).length, 0);
  useEffect(() => {
    if (!circOpen) return;
    const onDown = (e) => { if (!circRef.current?.contains(e.target)) setCircOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setCircOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [circOpen]);
  /* A whole circle as one zip: every photo in it, in a folder per event / random day. */
  const zipCircle = (c) => {
    const list = photos.filter((p) => photoCircles.get(p.id)?.has(c.id));
    if (!list.length) { notify({ key: 'zip', type: 'info', title: c.name, text: 'Nothing in this circle to download yet.' }); return; }
    downloadZip(c.name, list.map((p) => ({ id: p.id, folder: p.albumId ? (albumMap.get(p.albumId)?.title || 'Event') : 'Lobby' })));
  };
  const totalAll = allYears.reduce((n, y) => n + y.events.length + y.dayAlbums.length, 0);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll('[data-year]');
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) setActive(Number(e.target.dataset.year));
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [years, circleId]);

  const authorFor = (album) => {
    const id = ownerOf(album);
    const u = get(id);
    return { id, name: u.name, handle: u.name.toLowerCase().replace(/\s+/g, ''), you: id === session?.id };
  };

  const jumpTo = (year) => {
    setActive(year);
    document.getElementById(`y${year}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const links = years.map((y) => <a key={y.year} href={`#y${y.year}`} className={active === y.year ? 'on' : ''} aria-label={`Jump to ${y.year}`}>{y.year}</a>);

  return (
    <div className="tl">
      <header className="ap-head">
        <div>
          <p className="eyebrow tl-eyebrow">The story so far</p>
          <h1>Timeline</h1>
          <p className="tl-sub">Every event and random day, riding one line — newest first.</p>
        </div>
        <div className="row-wrap tl-ctl" style={{ gap: 8 }}>
          {years.length > 1 && (
            <Dropdown
              label="Jump to year"
              icon="calendar"
              align="right"
              value={active ?? years[0].year}
              onChange={jumpTo}
              options={years.map((y) => ({ value: y.year, label: String(y.year), hint: [...y.events, ...y.dayAlbums].length }))}
            />
          )}
          {circle && <button type="button" className="btn btn-ghost btn-sm" onClick={() => zipCircle(circle)} title={`Download everything in ${circle.name} as a zip`}><Icon name="zip" size={15} />Download circle</button>}
          <Link href="/events" className="btn btn-primary btn-sm">Events<Icon name="arrow" size={15} strokeWidth={2.2} /></Link>
        </div>
      </header>

      <div className="tl-body">
      <div className="circ-side" ref={circRef}>
      <div className="circ-mrow">
        <button type="button" className={`circ-toggle ${circOpen ? 'open' : ''}`} aria-haspopup="listbox" aria-expanded={circOpen} onClick={() => setCircOpen((o) => !o)} style={circle ? circleVars(circle) : { '--c': 'var(--terra)' }}>
          <i /><span className="circ-nm">{circle ? circle.name : 'All'}</span><b>{circle ? countOf(circle) : totalAll}</b>
          <Icon name="down" size={16} strokeWidth={2.4} className="circ-chev" />
        </button>
        {<button type="button" className="circ-mnew" onClick={() => { setCircOpen(false); startNew(); }}><Icon name="plus" size={16} strokeWidth={2.5} />New</button>}
      </div>
      <div className={`circ-bar ${circOpen ? 'open' : ''}`} role="tablist" aria-label="Circles">
        <div className="circ-head">
          <span>Circles</span>
          {<button type="button" className="icon-btn tiny" onClick={() => { setCircOpen(false); setManage(true); }} aria-label="Edit circles" title="Edit circles"><Icon name="edit" size={14} /></button>}
        </div>
        <button type="button" role="tab" aria-selected={circleId === 'all'} className={`circ-chip ${circleId === 'all' ? 'on' : ''}`} style={{ '--c': 'var(--terra)' }} onClick={() => { setCircleId('all'); setCircOpen(false); }}>
          <i /><span className="circ-nm">All</span><b>{totalAll}</b>
        </button>
        {[['People', pplList], ['Other', othList]].map(([label, list]) => (list.length > 0 || !circQ) && (
          <Fragment key={label}>
            <span className="circ-grp">{label}<em>{list.length}</em></span>
            {list.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={circleId === c.id} className={`circ-chip ${circleId === c.id ? 'on' : ''}`} style={circleVars(c)} onClick={() => { setCircleId(c.id); setCircOpen(false); }}>
                {c.icon ? <span className="circ-man-ico" aria-hidden="true"><img src={c.icon} alt="" draggable={false} /></span> : c.builtin ? <span className="circ-av" aria-hidden="true">{c.name.slice(0, 1)}</span> : <i />}<span className="circ-nm">{c.name}</span><b>{countOf(c)}</b>
              </button>
            ))}
          </Fragment>
        ))}
        {<button type="button" className="circ-chip circ-new" onClick={() => startNew()}><Icon name="plus" size={14} strokeWidth={2.6} />New circle</button>}
      </div>
      {<div className="circ-addcard">
        <button type="button" className="circ-add" onClick={() => startNew()}><Icon name="plus" size={18} strokeWidth={2.4} />New circle</button>
      </div>}
      <section className="cpc" aria-label="Circles">
        <header className="cpc-head">
          <div>
            <h3>Circles</h3>
          </div>
          {<button type="button" className="cpc-edit" onClick={() => setManage(true)} aria-label="Edit circles" title="Edit circles"><Icon name="edit" size={15} /></button>}
        </header>
        {panelCircles.length > 6 && (
          <input className="cpc-search" type="search" value={circQ} onChange={(e) => setCircQ(e.target.value)} placeholder="Find a circle" aria-label="Find a circle" />
        )}
        <div className="cpc-body" role="tablist" aria-label="Circles">
          {(() => {
            const me = null;
            return (
              <>
                {!circQ.trim() && (
                  <div className={`cpc-grid cpc-all cpc-toprow ${me ? '' : 'solo'}`}>
                    <button type="button" role="tab" aria-selected={circleId === 'all'} className={`cpc-tile all ${circleId === 'all' ? 'on' : ''}`} style={{ '--c': 'var(--terra)' }} onClick={() => pick('all')} title="Everything">
                      <span className="cpc-ico all"><Icon name="grid" size={18} strokeWidth={2.1} /><b className="cpc-n">{totalAll}</b></span>
                      <span className="cpc-allt"><strong>All</strong></span>
                    </button>
                    {me && (
                      <button type="button" role="tab" aria-selected={circleId === me.id} className={`cpc-tile all ${circleId === me.id ? 'on' : ''}`} style={circleVars(me)} onClick={() => pick(me.id)} title={`${me.name} · ${plural(countOf(me), 'post')}`}>
                        <span className={`cpc-ico ${me.icon ? 'has-img' : ''}`}>
                          {me.icon ? <img src={me.icon} alt="" draggable={false} /> : <span className="cpc-ltr">{me.name.trim().slice(0, 1).toUpperCase() || '•'}</span>}
                          <b className="cpc-n">{countOf(me)}</b>
                        </span>
                        <span className="cpc-allt"><strong>{me.name}</strong></span>
                      </button>
                    )}
                  </div>
                )}
                {[['People', 'person', me ? pplList.filter((c) => c.id !== me.id) : pplList], ['Other', 'other', othList]].map(([label, kind, list]) => (list.length > 0 || !circQ.trim()) && (
                  <section key={kind} className={`cpc-sec ${grpOpen[kind] || circQ.trim() ? 'open' : 'shut'}`} aria-label={label}>
                    <h4 className="cpc-grp">
                      <button type="button" className="cpc-grp-t" aria-expanded={!!(grpOpen[kind] || circQ.trim())} onClick={() => toggleGrp(kind)} title={grpOpen[kind] ? `Hide ${label}` : `Show ${label}`}>
                        <Icon name="right" size={12} strokeWidth={2.8} className="cpc-chev" /><span>{label}</span><em>{list.length}</em>
                      </button>
                      {<button type="button" className="cpc-grp-add" onClick={() => startNew(kind)} aria-label={`New ${kind === 'person' ? 'person' : 'other'} circle`} title={`New circle in ${label}`}><Icon name="plus" size={13} strokeWidth={2.8} /></button>}
                    </h4>
                    {list.length === 0
                      ? (grpOpen[kind] || circQ.trim()) && <p className="cpc-empty">{kind === 'person' ? 'Add someone with +' : 'Nothing here yet'}</p>
                      : (grpOpen[kind] || circQ.trim())
                        ? (
                          <div className="cpc-grid in">
                            {list.map((c) => (
                              <button key={c.id} type="button" role="tab" aria-selected={circleId === c.id} className={`cpc-tile ${circleId === c.id ? 'on' : ''}`} style={circleVars(c)} onClick={() => pick(c.id)} title={`${c.name} · ${plural(countOf(c), 'post')}`}>
                                <span className={`cpc-ico ${c.icon ? 'has-img' : ''}`}>
                                  {c.icon ? <img src={c.icon} alt="" draggable={false} /> : <span className="cpc-ltr">{c.name.trim().slice(0, 1).toUpperCase() || '•'}</span>}
                                  <b className="cpc-n">{countOf(c)}</b>
                                </span>
                                <span className="cpc-nm">{c.name}</span>
                              </button>
                            ))}
                          </div>
                        )
                        : (
                          <div className="cpc-mini" role="group" aria-label={`${label} (hidden)`}>
                            {list.map((c) => (
                              <button key={c.id} type="button" role="tab" aria-selected={circleId === c.id} className={`cpc-mi ${circleId === c.id ? 'on' : ''}`} style={circleVars(c)} onClick={() => pick(c.id)} title={`${c.name} · ${plural(countOf(c), 'post')}`} aria-label={c.name}>
                                <span className={`cpc-ico ${c.icon ? 'has-img' : ''}`}>
                                  {c.icon ? <img src={c.icon} alt="" draggable={false} /> : <span className="cpc-ltr">{c.name.trim().slice(0, 1).toUpperCase() || '•'}</span>}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                  </section>
                ))}
              </>
            );
          })()}
          {circQ.trim() && pplList.length + othList.length === 0 && <p className="cpc-none">No circle called “{circQ.trim()}”.</p>}
        </div>
        {<button type="button" className="cpc-new" onClick={() => startNew()}><Icon name="plus" size={16} strokeWidth={2.5} />New circle</button>}
      </section>
      </div>
      <div className="tl-main">
      {manage && <ManageCircles circles={circles} countOf={countOf} onZip={(c) => { setManage(false); zipCircle(c); }}
        onClose={() => setManage(false)}
        onNew={() => { setManage(false); startNew('other', 'manage'); }}
        onLook={(c) => { setManage(false); setLook({ circle: c, from: 'manage' }); }}
        onEvents={(c) => { setManage(false); setDialog({ circle: c, back: 'manage' }); }}
        onDelete={async (c) => { if (await confirmDeleteCircle(c.name)) { actions.deleteCircle(c.id); if (circleId === c.id) setCircleId('all'); } }} />}
      {look && <CircleLookDialog
        circle={look.create ? null : (circles.find((c) => c.id === look.circle.id) || look.circle)}
        draft={look.draft}
        onClose={() => setLook(null)}
        onBack={look.from === 'manage' ? () => { setLook(null); setManage(true); } : null}
        onEvents={look.create ? null : () => { const c = circles.find((x) => x.id === look.circle.id) || look.circle; setLook(null); setDialog({ circle: c, back: 'look', from: look.from }); }}
        onNext={(d) => { setLook(null); setDialog({ draft: d, back: 'create', from: look.from }); }} />}
      {dialog && <CircleDialog
        circle={dialog.circle ? (circles.find((c) => c.id === dialog.circle.id) || dialog.circle) : null}
        draft={dialog.draft}
        onClose={() => setDialog(null)}
        onBack={(ids) => {
          const d = dialog; setDialog(null);
          if (d.back === 'manage') setManage(true);
          else if (d.back === 'look') setLook({ circle: d.circle, from: d.from });
          else setLook({ create: true, draft: { ...d.draft, albumIds: ids }, from: d.from });
        }}
        onSaved={(id) => setCircleId(id)} />}

      <nav className="year-rail" aria-label="Years">{links}</nav>
      {years.length === 0 && <p className="year-empty">{circle ? 'Nothing in this circle yet — edit it to add events or days.' : 'Nothing archived yet.'}</p>}
      {years.map((y, yi) => <YearSection key={y.year} data={y} base={years.slice(0, yi).reduce((n, v) => n + v.events.length + v.dayAlbums.length, 0)} narrow={narrow} authorFor={authorFor} onlyFor={onlyFor} />)}
      </div>
      </div>
    </div>
  );
}