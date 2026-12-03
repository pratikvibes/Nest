'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '../../../components/Icon';
import TrashSkeleton from '../../../components/skeletons/TrashSkeleton';
import { NestIllustration } from '../../../components/Illustrations';
import { useQuickMenu, QuickMenu } from '../../../components/QuickMenu';
import { useLibrary } from '../../../core/store';
import { useSelectAll } from '../../../core/useSelectAll';
import { confirmDialog } from '../../../core/confirm';
import { notify } from '../../../core/toast';
import { pingBin } from '../../../core/binCount';
import { circleVars } from '../../../core/circleColors';
import { fmtRange, plural } from '../../../core/utils';
import { isLocalMode } from '../../../core/mode';

const KEEP_DAYS = 30;
const key = (it) => `${it.kind}:${it.id}`;
const daysLeft = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() + KEEP_DAYS * 86400000 - Date.now()) / 86400000));
const leftText = (iso) => { const d = daysLeft(iso); return d <= 0 ? 'Wiped today' : d === 1 ? '1 day left' : `${d} days left`; };
const thumbOf = (ph) => (ph.u !== undefined ? ph.tu || ph.u : ph.th ? `/api/media/${ph.id}?thumb=1` : `/api/media/${ph.id}`); // local mode: the saved file's blob: URL
const centred = (size) => (el) => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; return { left: x - size / 2, top: y - size / 2, width: size, height: size, right: x + size / 2, bottom: y + size / 2 }; };
const TABS = [['all', 'All'], ['photo', 'Photos'], ['album', 'Events'], ['circle', 'Circles']];

/* Skeleton until the library and the bin have loaded, then the real page (the page's own hooks only run once there is data). */
export default function TrashPage() {
  const { ready } = useLibrary();
  return ready ? <TrashContent /> : <TrashSkeleton />;
}

function TrashContent() {
  const lib = useLibrary();
  const qm = useQuickMenu();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('all');
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/trash', { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not load the bin.');
      setData(d); setErr('');
    } catch (e) { setErr(e.message || 'Could not load the bin.'); setData((x) => x || { photos: [], albums: [], circles: [] }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  /* every item as { kind, id, ... }, per tab */
  const photos = useMemo(() => (data?.photos || []).map((x) => ({ ...x, kind: 'photo' })), [data]);
  const albums = useMemo(() => (data?.albums || []).map((x) => ({ ...x, kind: 'album' })), [data]);
  const circles = useMemo(() => (data?.circles || []).map((x) => ({ ...x, kind: 'circle' })), [data]);
  const total = photos.length + albums.length + circles.length;
  const shown = useMemo(() => (tab === 'photo' ? photos : tab === 'album' ? albums : tab === 'circle' ? circles : [...circles, ...albums, ...photos]), [tab, photos, albums, circles]);
  const counts = { all: total, photo: photos.length, album: albums.length, circle: circles.length };

  const stop = () => { setSelecting(false); setSel(new Set()); };
  const toggle = (it) => setSel((cur) => { const n = new Set(cur); const k = key(it); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const selectAll = () => { if (!shown.length) return; setSelecting(true); setSel(new Set(shown.map(key))); };
  useSelectAll({ selecting, onEscape: stop, onSelectAll: selectAll });
  useEffect(() => { setSel((cur) => { const ok = new Set(shown.map(key)); const n = new Set([...cur].filter((k) => ok.has(k))); return n.size === cur.size ? cur : n; }); }, [shown]);
  useEffect(() => { if (selecting && !total) stop(); }, [total, selecting]);

  const dropLocal = (items) => {
    const gone = new Set(items.map(key));
    setData((d) => d && ({ photos: d.photos.filter((x) => !gone.has(`photo:${x.id}`)), albums: d.albums.filter((x) => !gone.has(`album:${x.id}`)), circles: d.circles.filter((x) => !gone.has(`circle:${x.id}`)) }));
  };
  const brief = (items) => items.map((x) => ({ kind: x.kind, id: x.id }));
  const nameOf = (items) => (items.length === 1 ? ({ photo: 'photo', album: 'event', circle: 'circle' })[items[0].kind] : `${items.length} items`);

  const restore = async (items) => {
    if (!items.length || busy) return;
    setBusy(true);
    dropLocal(items); stop();
    try {
      await lib.actions.restoreItems(brief(items)); // restoreItems already refreshes the sidebar count
      notify({ type: 'success', title: items.length === 1 ? `Restored the ${nameOf(items)}` : `Restored ${items.length} items`, text: 'It is back where it was.' });
    } catch (e) { notify({ type: 'error', title: 'Could not restore', text: 'Try again.' }); load(); }
    setBusy(false);
  };
  const wipe = async (items, all = false) => {
    if (!items.length || busy) return;
    const ok = await confirmDialog({
      title: all ? 'Empty Recently deleted?' : items.length === 1 ? `Delete this ${nameOf(items)} forever?` : `Delete ${items.length} items forever?`,
      text: all ? `Everything here (${plural(items.length, 'item')}) is removed from Nest for good. This can’t be undone. ${isLocalMode() ? 'The files are erased from this browser.' : 'Your files in Telegram are never touched.'}` : `It is removed from Nest for good. This can’t be undone. ${isLocalMode() ? 'The files are erased from this browser.' : 'Your files in Telegram are never touched.'}`,
      confirmLabel: all ? 'Empty bin' : 'Delete forever', danger: true, icon: 'trash',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await fetch('/api/trash', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(all ? { action: 'empty' } : { action: 'purge', items: brief(items) }) });
      if (!r.ok) throw new Error('failed');
      dropLocal(items); stop();
      pingBin();
      notify({ type: 'success', title: all ? 'Bin emptied' : 'Deleted forever' });
    } catch (e) { notify({ type: 'error', title: 'Could not delete', text: 'Nothing was removed. Try again.' }); load(); }
    setBusy(false);
  };
  const chosen = shown.filter((x) => sel.has(key(x)));

  /* the hold / right-click menu on a photo, event or circle */
  const menuFor = (it) => qm.bind({
    custom: true, id: key(it), round: it.kind === 'circle', label: 'Deleted item actions',
    preview: it.kind === 'photo' ? <img src={thumbOf(it)} alt="" draggable={false} />
      : it.kind === 'album' ? (it.prev[0] ? <img src={thumbOf(it.prev[0])} alt="" draggable={false} /> : <span className="qm-av" />)
      : (it.icon ? <span className="qm-av"><img src={it.icon} alt="" draggable={false} /></span> : <span className="qm-av" style={circleVars(it)} />),
    items: [
      { key: 'restore', label: 'Restore', icon: 'history', run: () => restore([it]) },
      { key: 'select', label: 'Select', icon: 'check', run: () => { setSelecting(true); setSel(new Set([key(it)])); } },
      { key: 'wipe', label: 'Delete forever', icon: 'trash', cls: 'qm-danger', run: () => wipe([it]) },
    ],
  }, { disabled: selecting, rectOf: it.kind === 'circle' ? centred(84) : undefined });

  const cardProps = (it) => {
    const on = sel.has(key(it));
    return { on, held: qm.menu?.photo.id === key(it), menu: menuFor(it), pick: () => { setSelecting(true); toggle(it); }, selecting, onRestore: () => restore([it]), onWipe: () => wipe([it]) };
  };

  if (!data) return <TrashSkeleton />;
  return (
    <div className="manage rd-page">
      <div className="album-top"><Link href="/settings" className="back"><Icon name="left" size={16} strokeWidth={2.4} />Settings</Link></div>
      <header className="ap-head">
        <div>
          <p className="eyebrow">Your nest</p>
          <h1>Recently deleted</h1>
          <p>Photos, events and circles you delete stay here for {KEEP_DAYS} days, then they are wiped for good.</p>
        </div>
        {total > 0 && (
          <div className="row-wrap rd-head-btns">
            <button type="button" className={`btn btn-sm ${selecting ? 'btn-sun sel-done' : 'btn-ghost'}`} onClick={() => (selecting ? stop() : setSelecting(true))}><Icon name={selecting ? 'close' : 'check'} size={15} strokeWidth={2.3} />{selecting ? 'Done' : 'Select'}</button>
            <button type="button" className="btn btn-ghost btn-sm rd-empty" disabled={busy} onClick={() => wipe([...circles, ...albums, ...photos], true)}><Icon name="trash" size={15} />Empty bin</button>
          </div>
        )}
      </header>
      {err && <p className="pc-err">{err}</p>}

      {total === 0 ? (
        <div className="empty-inline rd-empty-state">
          <NestIllustration className="empty-art" />
          <h2>Nothing deleted</h2>
          <p>Deleted photos, events and circles show up here for {KEEP_DAYS} days so you can bring them back.</p>
        </div>
      ) : (
        <>
          <div className="rd-tabs" role="tablist" aria-label="Kind of item">
            {TABS.map(([k, label]) => (counts[k] > 0 || k === 'all') && (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={`rd-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}<b>{counts[k]}</b></button>
            ))}
          </div>

          {(tab === 'all' || tab === 'circle') && circles.length > 0 && (
            <section className="rd-sec" aria-label="Circles">
              {tab === 'all' && <div className="rd-sec-h"><h2>Circles</h2><span>{circles.length}</span></div>}
              <div className="rd-circles">{circles.map((c) => <CircleCard key={key(c)} c={c} {...cardProps(c)} />)}</div>
            </section>
          )}
          {(tab === 'all' || tab === 'album') && albums.length > 0 && (
            <section className="rd-sec" aria-label="Events">
              {tab === 'all' && <div className="rd-sec-h"><h2>Events</h2><span>{albums.length}</span></div>}
              <div className="rd-albums">{albums.map((a) => <AlbumCard key={key(a)} a={a} {...cardProps(a)} />)}</div>
            </section>
          )}
          {(tab === 'all' || tab === 'photo') && photos.length > 0 && (
            <section className="rd-sec" aria-label="Photos">
              {tab === 'all' && <div className="rd-sec-h"><h2>Photos</h2><span>{photos.length}</span></div>}
              <div className="rd-photos">{photos.map((p) => <PhotoTile key={key(p)} p={p} {...cardProps(p)} />)}</div>
            </section>
          )}
        </>
      )}

      {qm.menu && <QuickMenu menu={qm.menu} onClose={qm.close} />}

      {selecting && (
        <div className="pc-selbar rd-bar" role="toolbar" aria-label="Actions for the selected items">
          <span className="pc-selbar-n">{chosen.length} selected</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSel(chosen.length === shown.length ? new Set() : new Set(shown.map(key)))}>{chosen.length === shown.length ? 'Clear' : `Select all (${shown.length})`}</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!chosen.length || busy} onClick={() => restore(chosen)}><Icon name="history" size={15} />Restore</button>
          <button type="button" className="btn btn-ghost btn-sm selbar-danger" disabled={!chosen.length || busy} onClick={() => wipe(chosen)}><Icon name="trash" size={15} />Delete forever</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={stop}>Cancel</button>
        </div>
      )}
    </div>
  );
}

const Tick = ({ on }) => <span className="tile-check rd-tick">{on && <Icon name="check" size={14} strokeWidth={3.4} />}</span>;

function PhotoTile({ p, on, held, menu, pick, selecting }) {
  return (
    <button type="button" {...menu} className={`rd-photo ${on ? 'is-selected' : ''} ${held ? 'is-held' : ''}`} aria-pressed={selecting ? on : undefined}
      aria-label={`Deleted ${p.kind === 'video' ? 'video' : 'photo'}, ${leftText(p.deletedAt)}`} onClick={pick}>
      <img src={thumbOf(p)} alt="" loading="lazy" draggable={false} />
      {p.kind === 'video' && <span className="vid-badge sm"><Icon name="play" size={8} /></span>}
      <span className="rd-left">{daysLeft(p.deletedAt)}d</span>
      {selecting && <Tick on={on} />}
    </button>
  );
}

function Actions({ onRestore, onWipe }) {
  return (
    <span className="rd-acts">
      <button type="button" className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); onRestore(); }}><Icon name="history" size={14} />Restore</button>
      <button type="button" className="icon-btn rd-wipe" aria-label="Delete forever" title="Delete forever" onClick={(e) => { e.stopPropagation(); onWipe(); }}><Icon name="trash" size={16} /></button>
    </span>
  );
}

function AlbumCard({ a, on, held, menu, pick, selecting, onRestore, onWipe }) {
  const prev = a.prev || [];
  return (
    <div role="button" tabIndex={0} {...menu} className={`rd-card rd-album ${on ? 'is-selected' : ''} ${held ? 'is-held' : ''}`} onClick={selecting ? pick : undefined} onKeyDown={(e) => { if (selecting && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(); } }}>
      <span className={`rd-collage n${Math.min(prev.length, 4)}`}>
        {prev.length ? prev.map((x) => <img key={x.id} src={thumbOf(x)} alt="" loading="lazy" draggable={false} />) : <span className="rd-none"><Icon name="image" size={22} /></span>}
        {selecting && <Tick on={on} />}
      </span>
      <span className="rd-body">
        <strong>{a.title || 'Untitled'}</strong>
        <small>{fmtRange(a.date, a.endDate)} · {plural(a.count, 'photo')}</small>
        <em>{leftText(a.deletedAt)}</em>
      </span>
      {!selecting && <Actions onRestore={onRestore} onWipe={onWipe} />}
    </div>
  );
}

function CircleCard({ c, on, held, menu, pick, selecting, onRestore, onWipe }) {
  return (
    <div role="button" tabIndex={0} {...menu} className={`rd-card rd-circle ${on ? 'is-selected' : ''} ${held ? 'is-held' : ''}`} onClick={selecting ? pick : undefined} onKeyDown={(e) => { if (selecting && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(); } }}>
      <span className="rd-circ-av" style={circleVars(c)}>{c.icon && <img src={c.icon} alt="" draggable={false} />}{selecting && <Tick on={on} />}</span>
      <span className="rd-body">
        <strong>{c.name || 'Circle'}</strong>
        <small>{plural(c.photos, 'photo')}{c.events ? ` · ${plural(c.events, 'event')}` : ''}</small>
        <em>{leftText(c.deletedAt)}</em>
      </span>
      {!selecting && <Actions onRestore={onRestore} onWipe={onWipe} />}
    </div>
  );
}