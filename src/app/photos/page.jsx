'use client';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '../../components/Icon';
import PhotosSkeleton from '../../components/skeletons/PhotosSkeleton';
import PhotoImg from '../../components/PhotoImg';
import Dropdown from '../../components/Dropdown';
import CirclesFilter from '../../components/CirclesFilter';
import CircleManager from '../../components/CircleManager';
import Windowed, { chunk } from '../../components/Windowed';
import PhotoEditDialog from '../../components/PhotoEditDialog';
import MoveDialog from '../../components/MoveDialog';
import { CopyButton, DownloadButton, FavSelButton, ZipButton } from '../../components/PhotoActions';
import SelBar from '../../components/SelBar';
import CollapsingSearch from '../../components/CollapsingSearch';
import { FavHeart } from '../../components/FavButtons';
import { useQuickMenu, QuickMenu } from '../../components/QuickMenu';
import { NestIllustration } from '../../components/Illustrations';
import { OwnerBadge } from '../../components/UserCircle';
import { useLibrary } from '../../core/store';
import { useUI } from '../../core/ui';
import { useSession } from '../../core/session';
import { useProfiles } from '../../core/profiles';
import { useRangeSelect } from '../../core/useRangeSelect';
import { useSelectAll } from '../../core/useSelectAll';
import { notify } from '../../core/toast';
import { confirmDeletePhotos } from '../../core/confirm';
import { matchesAll, photoSearchText, searchTerms } from '../../core/search';
import { ownerOf } from '../../core/users';
import { fmtDate, fmtDay, groupByDay, plural, yearOf } from '../../core/utils';

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function PhotosPage() {
  const { ready } = useLibrary();
  return ready ? <PhotosContent /> : <PhotosSkeleton />;
}

function PhotosContent() {
  const { photos, albumMap, photoMap, circles, photoCircles, favPhotoIds, actions } = useLibrary();
  const me = useSession();
  const { get: profileOf } = useProfiles();
  const editable = (p) => me?.role === 'admin' || ownerOf(p) === me?.id; // shared-with-you items are view-only
  const { openViewer } = useUI();
  const [year, setYear] = useState('all');
  const [source, setSource] = useState('all');
  const [circleSel, setCircleId] = useState('all');
  const circleId = circleSel === 'all' || circles.some((c) => c.id === circleSel) ? circleSel : 'all'; // a deleted circle falls back to All
  const [manage, setManage] = useState(false); // "Edit circles" (the pencil in the circles panel)
  const [q, setQ] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const dq = useDeferredValue(q);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [editor, setEditor] = useState(null);
  const [mover, setMover] = useState(null);
  const qm = useQuickMenu();
  const stop = () => { setSelecting(false); setSel(new Set()); range.forget(); };

  // Select a whole day or month at once (only the photos you are allowed to change), so one date change moves the whole group.
  const toggleGroup = (list) => {
    const mine = list.filter(editable);
    const every = mine.length > 0 && mine.every((p) => sel.has(p.id));
    setSel((cur) => { const n = new Set(cur); mine.forEach((p) => (every ? n.delete(p.id) : n.add(p.id))); return n; });
  };
  const allOn = (list) => { const mine = list.filter(editable); return mine.length > 0 && mine.every((p) => sel.has(p.id)); };

  const all = useMemo(() => [...photos].sort((a, b) => b.takenAt.localeCompare(a.takenAt)), [photos]);
  const circleCounts = useMemo(() => {
    const m = new Map();
    for (const p of all) for (const id of photoCircles.get(p.id) || []) m.set(id, (m.get(id) || 0) + 1);
    return m;
  }, [all, photoCircles]);
  const years = useMemo(() => [...new Set(all.map((p) => yearOf(p.takenAt)))].sort((a, b) => b - a), [all]);

  /* What each photo can be found by: its event, circles, who added it, caption, file name and date. */
  const texts = useMemo(() => {
    const names = new Map(circles.map((c) => [c.id, c.name]));
    const ctx = { albumMap, photoCircles, circleName: (id) => names.get(id) || '', ownerName: (p) => profileOf(ownerOf(p))?.name || '' };
    return new Map(all.map((p) => [p.id, photoSearchText(p, ctx)]));
  }, [all, albumMap, photoCircles, circles, profileOf]);
  const terms = useMemo(() => searchTerms(dq), [dq]);

  const filtered = useMemo(() => all.filter((p) => {
    if (favOnly && !favPhotoIds.has(p.id)) return false;
    if (terms.length && !matchesAll(texts.get(p.id) || '', terms)) return false;
    if (year !== 'all' && yearOf(p.takenAt) !== year) return false;
    if (source === 'events' && !(p.albumId && albumMap.get(p.albumId)?.type === 'event')) return false;
    if (source === 'lobby' && p.albumId) return false;
    if (circleId !== 'all' && !photoCircles.get(p.id)?.has(circleId)) return false; // "All" shows everything; a circle shows what is in it
    if (source === 'days' && !(p.albumId && albumMap.get(p.albumId)?.type === 'day')) return false;
    return true;
  }), [all, year, source, albumMap, circleId, photoCircles, favOnly, favPhotoIds, terms, texts]);

  // group year → month → photos
  const groups = useMemo(() => {
    const map = new Map();
    for (const p of filtered) {
      const d = new Date(p.takenAt);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      if (!map.has(y)) map.set(y, new Map());
      const byMonth = map.get(y);
      if (!byMonth.has(m)) byMonth.set(m, []);
      byMonth.get(m).push(p);
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([y, months]) => ({
      year: y,
      months: [...months.entries()].sort((a, b) => b[0] - a[0]).map(([m, list]) => ({ month: m, list })),
      count: [...months.values()].reduce((n, l) => n + l.filter((p) => p.kind !== 'video').length, 0), // photos only (videos are counted separately)
    }));
  }, [filtered]);

  const [activeYear, setActiveYear] = useState(null);
  useEffect(() => {
    const els = [...document.querySelectorAll('.ap-year-section')];
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const seen = new Map();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target.id, e.isIntersecting);
      const top = els.find((el) => seen.get(el.id));
      if (top) setActiveYear(Number(top.id.slice(1)));
    }, { rootMargin: '-90px 0px -60% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [groups]);
  const railYear = groups.some((g) => g.year === activeYear) ? activeYear : groups[0]?.year;
  const jump = (e, y) => { e.preventDefault(); document.getElementById(`y${y}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActiveYear(y); };
  const dirty = year !== 'all' || source !== 'all' || circleId !== 'all' || favOnly || q.trim() !== '';
  const reset = () => { setYear('all'); setSource('all'); setCircleId('all'); setFavOnly(false); setQ(''); };
  const videos = useMemo(() => filtered.filter((p) => p.kind === 'video').length, [filtered]);
  const ids = useMemo(() => filtered.map((p) => p.id), [filtered]);
  const indexOf = useMemo(() => new Map(filtered.map((p, i) => [p.id, i])), [filtered]); // was a slow search per tile
  const range = useRangeSelect({ order: ids, sel, setSel, canPick: (id) => { const ph = photoMap.get(id); return Boolean(ph && editable(ph)); } }); // Shift-click selects everything between two photos
  /* Ctrl+A: select every photo that is shown (and that you may change) */
  useSelectAll({
    selecting,
    onEscape: stop,
    onSelectAll: () => {
      const mine = filtered.filter(editable);
      if (!mine.length) { notify({ key: 'sel-none', type: 'info', title: 'Nothing to select', text: 'These photos are view-only for you.' }); return; }
      setSelecting(true);
      setSel(new Set(mine.map((p) => p.id)));
    },
  });
  const filters = [
    { value: 'all', label: 'Everything' },
    { value: 'events', label: 'Events' },
    { value: 'days', label: 'Random days' },
    { value: 'lobby', label: 'Lobby' },
  ];

  return (
    <div className="all-photos">
      <header className="ap-head ap-hero">
        <div>
          <p className="eyebrow">The whole roll</p>
          <h1>All photos</h1>
          <div className="ap-stats" aria-label="Summary">
            <span><b>{filtered.length - videos}</b> photos</span>
            {videos > 0 && <span><b>{videos}</b> videos</span>}
            <span className="ap-stat-x"><b>{groups.length}</b> {groups.length === 1 ? 'year' : 'years'}</span>
            <span className="ap-stat-x"><b>{circles.length}</b> circles</span>
          </div>
        </div>
        <div className="row-wrap" style={{ gap: 8 }}>
          <Link href="/favourites" className="btn btn-ghost btn-sm ap-sq"><Icon name="heart" size={15} />Favourites</Link>
          <Link href="/events" className="btn btn-ghost btn-sm ap-sq"><Icon name="sparkle" size={15} />Events</Link>
          <Link href="/timeline" className="btn btn-primary btn-sm ap-sq">Timeline<Icon name="arrow" size={15} strokeWidth={2.2} /></Link>
        </div>
      </header>

      <div className="ap-bar">
      <div className="ap-toolbar">
        <button type="button" className={`btn btn-sm ap-fav ${favOnly ? 'is-on' : ''}`} aria-pressed={favOnly} onClick={() => setFavOnly((o) => !o)} title="Show only your favourites">
          <Icon name="heart" size={15} className={favOnly ? 'is-filled' : ''} />Favourites{favPhotoIds.size > 0 && <b>{favPhotoIds.size}</b>}
        </button>
        <Dropdown
          className="ap-dd-year"
          label="Year"
          icon="calendar"
          value={year}
          onChange={setYear}
          options={[{ value: 'all', label: 'All years', hint: all.length }, ...years.map((y) => ({ value: y, label: String(y), hint: all.filter((p) => yearOf(p.takenAt) === y).length }))]}
        />
        <Dropdown className="ap-dd-src" label="Source" icon="layers" value={source} onChange={setSource} options={filters} />
        <CirclesFilter className="ap-dd-circ" circles={circles} value={circleId} onChange={setCircleId} countOf={(c) => circleCounts.get(c.id) || 0} total={all.length} onEdit={() => setManage(true)} />
        <button type="button" className={`btn btn-sm ap-select ${selecting ? 'is-on' : ''}`} onClick={() => (selecting ? stop() : setSelecting(true))}>
          <Icon name={selecting ? 'close' : 'check'} size={15} strokeWidth={2.3} />{selecting ? 'Done' : 'Select'}
        </button>
        {dirty && <button type="button" className="ap-clear" onClick={reset}><Icon name="close" size={13} strokeWidth={2.6} />Clear filters</button>}
      </div>
      <CollapsingSearch value={q} onChange={setQ} selecting={selecting} />
      </div>

      <div className={`ap-body ${groups.length > 1 ? 'has-rail' : ''}`}>
        <div className="ap-main">
        {groups.length === 0 ? (
          <div className="empty-page"><NestIllustration className="empty-art" /><h1>No photos here yet</h1><p>Try a different year or filter.</p></div>
        ) : groups.map((g) => (
          <section key={g.year} className="ap-year-section" id={`y${g.year}`}>
            <div className="ap-year-banner">
              <h2>{g.year}</h2>
              <span className="ap-year-n">{plural(g.count, 'photo')} · {plural(g.months.length, 'month')}</span>
            </div>
            {g.months.map(({ month, list }) => (
              <div key={month} className="ap-month">
                <div className="ap-month-head">
                  <h3>{MONTH_LONG[month]}</h3>
                  <span>{list.length}</span>
                  {selecting && list.some(editable) && <button type="button" className="btn btn-ghost btn-sm ap-sel-btn" onClick={() => toggleGroup(list)}>{allOn(list) ? 'Clear month' : 'Select month'}</button>}
                </div>
                {groupByDay(list).map(({ day, list: dayList }) => (
                  <div key={day} className="ap-day">
                    <div className="ap-day-head">
                      <h4>{fmtDay(day)}</h4><span>{dayList.length}</span>
                      {selecting && dayList.some(editable) && <button type="button" className="btn btn-quiet btn-sm ap-sel-btn" onClick={() => toggleGroup(dayList)}>{allOn(dayList) ? 'Clear day' : 'Select day'}</button>}
                    </div>
                    {chunk(dayList, 60).map((part, ci) => (
                    <Windowed key={ci} margin={700} estimate={Math.ceil(part.length / 9) * 110}>
                    <div className="ap-month-grid">
                      {part.map((p) => {
                        const i = indexOf.get(p.id);
                        const al = p.albumId ? albumMap.get(p.albumId) : null;
                        return (
                          <button key={p.id} type="button" className={`ap-cell ${sel.has(p.id) ? 'is-selected' : ''} ${qm.menu?.photo.id === p.id ? 'is-held' : ''}`}
                            {...qm.bind(p, { disabled: selecting })}
                            onClick={(e) => (selecting ? (editable(p) && range.pick(p.id, e.shiftKey)) : openViewer(ids, i, al ? { albumId: al.id } : undefined))}
                            aria-pressed={selecting ? sel.has(p.id) : undefined}
                            aria-label={`Open ${al ? al.title + ' · ' : ''}${fmtDate(p.takenAt)}`}>
                            <PhotoImg photo={p} />
                            <FavHeart inline id={p.id} on={favPhotoIds.has(p.id)} toggle={actions.toggleFavPhoto} className="on-tile" />
                            {selecting && editable(p) && <span className="tile-check">{sel.has(p.id) && <Icon name="check" size={16} strokeWidth={3.2} />}</span>}
                            <OwnerBadge item={p} compact className="ap-owner" />
                            <span className="ap-cell-time">{al ? al.title : 'Lobby'} · {fmtDate(p.takenAt, false)}</span>
                          </button>
                        );
                      })}
                    </div>
                    </Windowed>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))}
        </div>
        {groups.length > 1 && (
          <nav className="ap-rail" aria-label="Jump to year">
            {groups.map((g) => <a key={g.year} href={`#y${g.year}`} className={g.year === railYear ? 'on' : ''} aria-current={g.year === railYear ? 'true' : undefined} onClick={(e) => jump(e, g.year)} title={`${g.year} · ${plural(g.count, 'photo')}`}>{g.year}</a>)}
          </nav>
        )}
      </div>

      {selecting && (
        <SelBar
          count={sel.size}
          allOn={sel.size > 0}
          onToggleAll={() => setSel(sel.size ? new Set() : new Set(filtered.filter(editable).map((p) => p.id)))}
          onClose={stop}
          primary={<>
            <button type="button" className="btn btn-primary btn-sm" disabled={!sel.size} onClick={() => setMover([...sel])}><Icon name="folder" size={15} />Move to…</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!sel.size} onClick={() => setEditor([...sel])}><Icon name="calendar" size={15} />Date &amp; circles</button>
            <FavSelButton photos={filtered.filter((p) => sel.has(p.id))} />
            <DownloadButton photos={filtered.filter((p) => sel.has(p.id))} />
          </>}
          more={<>
            <ZipButton photos={filtered.filter((p) => sel.has(p.id))} />
            {sel.size === 1 && <CopyButton photo={filtered.find((p) => sel.has(p.id))} />}
            <button type="button" className="btn btn-ghost btn-sm selbar-danger" disabled={!sel.size} onClick={async () => { if (await confirmDeletePhotos(sel.size)) { actions.deletePhotos([...sel]); stop(); } }}><Icon name="trash" size={15} />Delete</button>
          </>}
        />
      )}
      {manage && <CircleManager open onClose={() => setManage(false)} countOf={(c) => circleCounts.get(c.id) || 0} unit="photo" onPick={setCircleId} />}
      {qm.menu && <QuickMenu menu={qm.menu} onClose={qm.close} canEdit={editable} onSelect={(ph) => { setSelecting(true); setSel(new Set([ph.id])); }} onEdit={(ph) => setEditor([ph.id])} onMove={(ph) => setMover([ph.id])} />}
      {editor && <PhotoEditDialog ids={editor} onClose={() => setEditor(null)} onDone={stop} />}
      {mover && <MoveDialog ids={mover} onClose={() => setMover(null)} onDone={stop} />}
    </div>
  );
}