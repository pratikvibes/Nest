'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import LobbySkeleton from '../../components/skeletons/LobbySkeleton';
import PhotoImg from '../../components/PhotoImg';
import MoveDialog from '../../components/MoveDialog';
import Windowed, { chunk } from '../../components/Windowed';
import PhotoEditDialog from '../../components/PhotoEditDialog';
import { CopyButton, DownloadButton, FavSelButton, ZipButton } from '../../components/PhotoActions';
import SelBar from '../../components/SelBar';
import { FavHeart } from '../../components/FavButtons';
import { useQuickMenu, QuickMenu } from '../../components/QuickMenu';
import { NestIllustration } from '../../components/Illustrations';
import { OwnerBadge } from '../../components/UserCircle';
import { useLibrary } from '../../core/store';
import { useUI } from '../../core/ui';
import { useSession } from '../../core/session';
import { useProfiles } from '../../core/profiles';
import { ownerOf } from '../../core/users';
import { useRangeSelect } from '../../core/useRangeSelect';
import { useSelectAll } from '../../core/useSelectAll';
import { confirmDeletePhotos, confirmDialog } from '../../core/confirm';
import { notify } from '../../core/toast';
import { isLocalMode } from '../../core/mode';
import { fmtDate, fmtDay, groupByDay, plural } from '../../core/utils';

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function LobbyPage() {
  const { ready } = useLibrary();
  return ready ? <LobbyContent /> : <LobbySkeleton />;
}

function LobbyContent() {
  const { lobby, photoMap, favPhotoIds, actions, ready, refresh } = useLibrary();
  const me = useSession();
  const { get } = useProfiles();
  const admin = me?.role === 'admin';
  const editable = (p) => admin || ownerOf(p) === me?.id; 
  const { openViewer, openUpload } = useUI();
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [mover, setMover] = useState(null); // array of photo ids being filed
  const [editor, setEditor] = useState(null); // array of photo ids whose date / circles are being edited
  const qm = useQuickMenu();
  const seen = useRef(null);
  const [syncing, setSyncing] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false); // phone: the Telegram commands drop down from a small button
  const cmdRef = useRef(null);
  useEffect(() => {
    if (!cmdOpen) return undefined;
    const away = (e) => { if (cmdRef.current && !cmdRef.current.contains(e.target)) setCmdOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [cmdOpen]);

  // Freshly added photos land in the lobby: tell the person, with a quick way to file them.
  useEffect(() => {
    if (!ready) return;
    const known = seen.current;
    seen.current = new Set(lobby.map((p) => p.id));
    if (!known) return; // first load: nothing is "new"
    const added = lobby.filter((p) => !known.has(p.id) && editable(p));
    if (!added.length) return;
    notify({
      key: 'lobby-new', type: 'success', title: 'Just added',
      text: `${plural(added.length, 'item')} waiting in the lobby.`,
      duration: 9000, action: { label: 'File these', onClick: () => setMover(added.slice(0, 60).map((p) => p.id)) },
    });
  }, [lobby, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pull in anything posted straight into the Telegram channel, then reload the library.
  const syncTelegram = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Could not check Telegram.');
      await refresh();
      if (d.warning) notify({ key: 'telegram-warn', type: 'error', title: 'Telegram import problem', text: d.warning, duration: 9000 });
      if (d.added) notify({ key: 'telegram', type: 'success', title: 'Telegram synced', text: `${plural(d.added, 'new item')} from Telegram.` });
      else notify({ key: 'telegram', type: 'info', title: 'Telegram', text: 'Nothing new in Telegram.' });
    } catch (e) { notify({ key: 'telegram', type: 'error', title: 'Telegram', text: e.message || 'Could not check Telegram.' }); }
    setSyncing(false);
  };

  const ids = useMemo(() => lobby.map((p) => p.id), [lobby]);
  const selectable = useMemo(() => lobby.filter(editable), [lobby, admin, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const allOn = selectable.length > 0 && sel.size === selectable.length;
  const range = useRangeSelect({ order: ids, sel, setSel, canPick: (id) => { const ph = photoMap.get(id); return Boolean(ph && editable(ph)); } }); // Shift-click selects everything between two photos
  const toggleAll = () => setSel(allOn ? new Set() : new Set(selectable.map((p) => p.id)));
  const stop = () => { setSelecting(false); setSel(new Set()); range.forget(); };
  useSelectAll({ selecting, onEscape: stop, onSelectAll: () => { if (!selectable.length) return; setSelecting(true); setSel(new Set(selectable.map((p) => p.id))); } }); // Ctrl+A
  const del = async () => { if (sel.size && await confirmDeletePhotos(sel.size)) { actions.deletePhotos([...sel]); stop(); } };

  const toggleDay = (list) => {
    const mine = list.filter(editable);
    const every = mine.length > 0 && mine.every((p) => sel.has(p.id));
    setSel((s) => { const n = new Set(s); mine.forEach((p) => (every ? n.delete(p.id) : n.add(p.id))); return n; });
  };

  const days = useMemo(() => groupByDay(lobby), [lobby]);
  const indexOf = useMemo(() => new Map(lobby.map((p, i) => [p.id, i])), [lobby]);

  return (
    <div className="lobby">
      <header className="lobby-head">
        <div>
          <p className="eyebrow">Waiting room</p>
          <h1>Lobby</h1>
          {!admin && <p>Photos that don’t belong to an event yet. They wait here until you give them a home.</p>}
          <div className="lobby-actions">
            <button type="button" className="btn btn-primary" onClick={() => openUpload({ dest: 'lobby' })}><Icon name="plus" size={17} strokeWidth={2.3} />Add to lobby</button>
            <button type="button" className={`btn ${selecting ? 'btn-sun' : 'btn-ghost'}`} disabled={!selectable.length} onClick={() => (selecting ? stop() : setSelecting(true))}>
              <Icon name={selecting ? 'close' : 'check'} size={17} strokeWidth={2.3} />{selecting ? 'Done selecting' : 'Select'}
            </button>
            {admin && !isLocalMode() && (
              <button type="button" className="btn btn-ghost" onClick={syncTelegram} disabled={syncing} aria-live="polite">
                <Icon name="refresh" size={17} strokeWidth={2.3} />{syncing ? 'Checking…' : 'Check Telegram'}
              </button>
            )}
            {selecting && (
              <button type="button" className="btn btn-ghost" onClick={toggleAll}>
                <Icon name="check" size={17} strokeWidth={2.3} />{allOn ? 'Clear selection' : 'Select all'}
              </button>
            )}
          </div>
        </div>
        {admin && !isLocalMode() && (
          <div className={`tg-note-wrap ${cmdOpen ? 'open' : ''}`} ref={cmdRef}>
            <button type="button" className="tg-note-btn" onClick={() => setCmdOpen((o) => !o)} aria-expanded={cmdOpen} aria-controls="tg-commands">
              <Icon name="chat" size={15} />Channel<Icon name="down" size={14} />
            </button>
            <aside id="tg-commands" className="tg-note" aria-label="Telegram channel info">
              <b>Telegram channel</b>
              <p>Photos and videos you post straight into the channel land in your lobby.</p>
            </aside>
          </div>
        )}
      </header>

      {lobby.length === 0 ? (
        <div className="empty-inline"><NestIllustration className="empty-art sm" /><p>The lobby is empty. Everything has a home.</p></div>
      ) : (
        <>
          <div className="lobby-toolbar">
            <h2>{plural(lobby.length, 'item')} waiting<small>Latest taken {fmtDate(lobby[0].takenAt)}</small></h2>
          </div>
          <div className="lobby-days">
            {days.map(({ day, list }) => {
              const mine = list.filter(editable);
              const every = mine.length > 0 && mine.every((p) => sel.has(p.id));
              return (
                <section key={day} className="lobby-day" aria-label={fmtDay(day)}>
                  <div className="lobby-day-head">
                    <h3>{fmtDay(day)}</h3>
                    <span className="lobby-day-count">{list.length}</span>
                    {selecting && mine.length > 0 && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleDay(list)}>{every ? 'Clear day' : 'Select day'}</button>
                    )}
                  </div>
                  {chunk(list, 60).map((part, ci) => (
                  <Windowed key={ci} estimate={Math.ceil(part.length / 3) * 130}>
                  <div className="lobby-grid">
                    {part.map((p) => {
                      const i = indexOf.get(p.id);
                      const on = sel.has(p.id);
                      return (
                        <div key={p.id} className={`lobby-tile ${on ? 'is-selected' : ''}`}>
                          <button type="button" className={`lobby-hit ${qm.menu?.photo.id === p.id ? 'is-held' : ''}`} {...qm.bind(p, { disabled: selecting })}
                            onClick={(e) => (selecting ? (editable(p) && range.pick(p.id, e.shiftKey)) : openViewer(ids, i, { title: 'Lobby' }))}
                            aria-pressed={selecting ? on : undefined}
                            aria-label={selecting ? `Select photo ${i + 1}` : `Open photo ${i + 1}`}>
                            <PhotoImg photo={p} />
                            <span className="lobby-tile-date">{fmtDate(p.takenAt, false)}</span>
                            {selecting && editable(p) && <span className="tile-check">{on && <Icon name="check" size={16} strokeWidth={3.2} />}</span>}
                          </button>
                          <OwnerBadge item={p} compact className="lobby-owner" />
                          {!selecting && <FavHeart id={p.id} on={favPhotoIds.has(p.id)} toggle={actions.toggleFavPhoto} className="on-lobby" size={15} />}
                          {!admin && !editable(p) && <span className="lobby-chip" title="You can look at this one, but only its owner can change it">View only</span>}
                          {!selecting && editable(p) && (
                            <button type="button" className={`lobby-add move`} onClick={() => setMover([p.id])} aria-label={`Add photo ${i + 1} to an event or random day`} title="Add to an event or random day">
                              <Icon name="folder" size={15} />
                            </button>
                          )}
                          {!selecting && editable(p) && (
                            <button type="button" className={`lobby-add edit`} onClick={() => setEditor([p.id])} aria-label={`Change date or circles of photo ${i + 1}`} title="Date taken and circles">
                              <Icon name="calendar" size={15} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </Windowed>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}

      {selecting && (
        <SelBar
          count={sel.size}
          allOn={allOn}
          onToggleAll={toggleAll}
          onClose={stop}
          primary={<>
            <button type="button" className="btn btn-primary btn-sm" disabled={!sel.size} onClick={() => setMover([...sel])}><Icon name="folder" size={15} />Add to…</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!sel.size} onClick={() => setEditor([...sel])}><Icon name="calendar" size={15} />Date &amp; circles</button>
            <FavSelButton photos={lobby.filter((p) => sel.has(p.id))} />
            <DownloadButton photos={lobby.filter((p) => sel.has(p.id))} />
          </>}
          more={<>
            <ZipButton photos={lobby.filter((p) => sel.has(p.id))} name="Lobby" />
            {sel.size === 1 && <CopyButton photo={lobby.find((p) => sel.has(p.id))} />}
            <button type="button" className="btn btn-ghost btn-sm selbar-danger" disabled={!sel.size} onClick={del}><Icon name="trash" size={15} />Delete</button>
          </>}
        />
      )}

      {qm.menu && <QuickMenu menu={qm.menu} onClose={qm.close} canEdit={editable} onSelect={(ph) => { setSelecting(true); setSel(new Set([ph.id])); }} onEdit={(ph) => setEditor([ph.id])} onMove={(ph) => setMover([ph.id])} />}
      {editor && <PhotoEditDialog ids={editor} onClose={() => setEditor(null)} onDone={() => { if (selecting) stop(); }} />}

      {mover && (
        <MoveDialog ids={mover} onClose={() => setMover(null)} onDone={() => { stop(); }} />
      )}
    </div>
  );
}