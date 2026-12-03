'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '../../components/Icon';
import PhotoImg from '../../components/PhotoImg';
import EventCard from '../../components/EventCard';
import CollapsingSearch from '../../components/CollapsingSearch';
import Windowed, { chunk } from '../../components/Windowed';
import { FavHeart } from '../../components/FavButtons';
import PhotoEditDialog from '../../components/PhotoEditDialog';
import MoveDialog from '../../components/MoveDialog';
import { CopyButton, DownloadButton, FavSelButton, ZipButton } from '../../components/PhotoActions';
import SelBar from '../../components/SelBar';
import { NestIllustration } from '../../components/Illustrations';
import { OwnerBadge } from '../../components/UserCircle';
import { useLibrary } from '../../core/store';
import { useUI } from '../../core/ui';
import { useProfiles } from '../../core/profiles';
import { useSession } from '../../core/session';
import { useRangeSelect } from '../../core/useRangeSelect';
import { useSelectAll } from '../../core/useSelectAll';
import { confirmDeletePhotos } from '../../core/confirm';
import { ownerOf } from '../../core/users';
import { albumSearchText, matchesAll, photoSearchText, searchTerms } from '../../core/search';
import { downloadZip } from '../../core/zip';
import { fmtDate, plural, yearOf } from '../../core/utils';

const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;

function FavSkeleton() {
  return (
    <div className="all-photos fav-page" role="status" aria-busy="true" aria-label="Loading favourites">
      <header className="ap-head ap-hero"><div><p className="eyebrow">Kept close</p><h1>Favourites</h1><Bar className="sk-ap-sub" /></div></header>
      <div className="ap-month-grid">{Array.from({ length: 18 }, (_, i) => <span key={i} className="ap-cell sk" />)}</div>
    </div>
  );
}

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function FavouritesPage() {
  const { ready } = useLibrary();
  return ready ? <FavouritesContent /> : <FavSkeleton />;
}

function FavouritesContent() {
  const { favPhotoList, favAlbumList, favPhotoIds, albumMap, byAlbum, albumCircles, photoCircles, circles, actions } = useLibrary();
  const { openViewer } = useUI();
  const me = useSession();
  const { get: profileOf } = useProfiles();
  const editable = (p) => me?.role === 'admin' || ownerOf(p) === me?.id; // shared-with-you items are view-only
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [editor, setEditor] = useState(null);
  const [mover, setMover] = useState(null);
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const terms = useMemo(() => searchTerms(dq), [dq]);

  const names = useMemo(() => new Map(circles.map((c) => [c.id, c.name])), [circles]);
  const photos = useMemo(() => {
    if (!terms.length) return favPhotoList;
    const ctx = { albumMap, photoCircles, circleName: (id) => names.get(id) || '', ownerName: (p) => profileOf(ownerOf(p))?.name || '' };
    return favPhotoList.filter((p) => matchesAll(photoSearchText(p, ctx), terms));
  }, [favPhotoList, terms, albumMap, photoCircles, names, profileOf]);
  const events = useMemo(() => {
    const list = terms.length ? favAlbumList.filter((a) => matchesAll(albumSearchText(a, [...(albumCircles.get(a.id) || [])].map((id) => names.get(id) || '')), terms)) : favAlbumList;
    return list.map((a) => {
      const all = byAlbum.get(a.id) || [];
      const cover = all.find((p) => p.id === a.cover) || all[0];
      return { album: a, count: all.length, lead: cover ? [cover, ...all.filter((p) => p.id !== cover.id)] : all };
    });
  }, [favAlbumList, terms, albumCircles, names, byAlbum]);

  const ids = useMemo(() => photos.map((p) => p.id), [photos]);
  const indexOf = useMemo(() => new Map(photos.map((p, i) => [p.id, i])), [photos]);
  const byYear = useMemo(() => {
    const map = new Map();
    for (const p of photos) { const y = yearOf(p.takenAt); if (!map.has(y)) map.set(y, []); map.get(y).push(p); }
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [photos]);

  const range = useRangeSelect({ order: ids, sel, setSel }); // Shift-click selects everything between two photos
  const stop = () => { setSelecting(false); setSel(new Set()); range.forget(); };
  const chosen = useMemo(() => photos.filter((p) => sel.has(p.id)), [photos, sel]);
  const chosenMine = chosen.filter(editable);
  /* Ctrl+A: select every favourite that is shown */
  useSelectAll({ selecting, onEscape: stop, onSelectAll: () => { if (!photos.length) return; setSelecting(true); setSel(new Set(photos.map((p) => p.id))); } });

  const nothing = favPhotoList.length === 0 && favAlbumList.length === 0;
  const zipAll = () => downloadZip('Favourites', photos.map((p) => ({ id: p.id, folder: p.albumId ? (albumMap.get(p.albumId)?.title || 'Event') : 'Lobby' })));

  return (
    <div className="all-photos fav-page">
      <header className="ap-head ap-hero">
        <div>
          <p className="eyebrow">Kept close</p>
          <h1>Favourites</h1>
          <div className="ap-stats" aria-label="Summary">
            <span><b>{favPhotoList.length}</b> {favPhotoList.length === 1 ? 'photo' : 'photos'}</span>
            <span><b>{favAlbumList.length}</b> starred</span>
          </div>
        </div>
        <div className="row-wrap" style={{ gap: 8 }}>
          <Link href="/photos" className="btn btn-ghost btn-sm ap-sq"><Icon name="grid" size={15} />All photos</Link>
          <button type="button" className={`btn btn-sm ap-sq ${selecting ? 'btn-sun sel-done' : 'btn-ghost'}`} disabled={!photos.length} onClick={() => (selecting ? stop() : setSelecting(true))}><Icon name={selecting ? 'close' : 'check'} size={15} strokeWidth={2.3} />{selecting ? 'Done' : 'Select'}</button>
          <button type="button" className="btn btn-primary btn-sm ap-sq" disabled={!photos.length} onClick={zipAll}><Icon name="zip" size={15} />Download zip</button>
        </div>
      </header>

      {nothing ? (
        <div className="empty-page">
          <NestIllustration className="empty-art" />
          <h1>No favourites yet</h1>
          <p>Tap the heart on any photo, or the star on an event or random day. They all gather here.</p>
        </div>
      ) : (
        <>
          <div className="ap-bar fav-bar"><CollapsingSearch value={q} onChange={setQ} selecting={selecting} /></div>

          {events.length > 0 && (
            <section className="fav-sec" aria-label="Starred events and days">
              <div className="ap-year-banner"><h2>Starred</h2><span className="ap-year-n">{plural(events.length, 'event or day', 'events and days')}</span></div>
              <div className="yb-grid">
                {events.map(({ album, lead, count }) => <EventCard key={album.id} album={album} photos={lead} count={count} />)}
              </div>
            </section>
          )}

          {byYear.map(([year, list]) => (
            <section key={year} className="ap-year-section" aria-label={String(year)}>
              <div className="ap-year-banner"><h2>{year}</h2><span className="ap-year-n">{plural(list.length, 'photo')}</span></div>
              {chunk(list, 60).map((part, ci) => (
                <Windowed key={ci} margin={700} estimate={Math.ceil(part.length / 9) * 110}>
                  <div className="ap-month-grid">
                    {part.map((p) => {
                      const al = p.albumId ? albumMap.get(p.albumId) : null;
                      return (
                        <button key={p.id} type="button" className={`ap-cell ${sel.has(p.id) ? 'is-selected' : ''}`}
                          onClick={(e) => (selecting ? range.pick(p.id, e.shiftKey) : openViewer(ids, indexOf.get(p.id), al ? { albumId: al.id } : { title: 'Favourites' }))}
                          aria-pressed={selecting ? sel.has(p.id) : undefined}
                          aria-label={`Open ${al ? al.title + ' · ' : ''}${fmtDate(p.takenAt)}`}>
                          <PhotoImg photo={p} />
                          <FavHeart inline id={p.id} on={favPhotoIds.has(p.id)} toggle={actions.toggleFavPhoto} className="on-tile" />
                          {selecting && <span className="tile-check">{sel.has(p.id) && <Icon name="check" size={16} strokeWidth={3.2} />}</span>}
                          <OwnerBadge item={p} compact className="ap-owner" />
                          <span className="ap-cell-time">{al ? al.title : 'Lobby'} · {fmtDate(p.takenAt, false)}</span>
                        </button>
                      );
                    })}
                  </div>
                </Windowed>
              ))}
            </section>
          ))}

          {terms.length > 0 && photos.length === 0 && events.length === 0 && (
            <div className="empty-inline"><p>No favourites match “{q.trim()}”.</p></div>
          )}
        </>
      )}

      {selecting && (
        <SelBar
          count={sel.size}
          allOn={sel.size > 0}
          onToggleAll={() => setSel(sel.size ? new Set() : new Set(photos.map((p) => p.id)))}
          onClose={stop}
          primary={<>
            <FavSelButton photos={chosen} onDone={stop} />
            <button type="button" className="btn btn-ghost btn-sm" disabled={!chosenMine.length} onClick={() => setMover(chosenMine.map((p) => p.id))}><Icon name="folder" size={15} />Move to…</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!chosenMine.length} onClick={() => setEditor(chosenMine.map((p) => p.id))}><Icon name="calendar" size={15} />Date &amp; circles</button>
            <DownloadButton photos={chosen} />
          </>}
          more={<>
            <ZipButton photos={chosen} name="Favourites" />
            {chosen.length === 1 && <CopyButton photo={chosen[0]} />}
            <button type="button" className="btn btn-ghost btn-sm selbar-danger" disabled={!chosenMine.length} onClick={async () => { if (await confirmDeletePhotos(chosenMine.length)) { actions.deletePhotos(chosenMine.map((p) => p.id)); stop(); } }}><Icon name="trash" size={15} />Delete</button>
          </>}
        />
      )}
      {editor && <PhotoEditDialog ids={editor} onClose={() => setEditor(null)} onDone={stop} />}
      {mover && <MoveDialog ids={mover} onClose={() => setMover(null)} onDone={stop} />}
    </div>
  );
}