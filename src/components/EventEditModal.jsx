'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from './Icon';
import CirclePicker from './CirclePicker';
import { useLibrary } from '../core/store';
import { useSession } from '../core/session';
import { USER_LIST, ownerOf } from '../core/users';
import { confirmDialog } from '../core/confirm';

/* Pop-up editor for an event (or random day when showKind). Animated in/out like the other dialogs. */
export default function EventEditModal({ album, count = 0, showKind = false, onClose, onDeleted }) {
  const { actions, circles, albumCircles } = useLibrary();
  const me = useSession();
  const owner = ownerOf(album);
  const other = USER_LIST.find((u) => u.id !== owner);
  const ownerUser = USER_LIST.find((u) => u.id === owner);
  const [draft, setDraft] = useState({ title: album.title, date: album.date, endDate: album.endDate || '', description: album.description || '', type: album.type });
  const [inCircles, setInCircles] = useState(() => new Set(albumCircles.get(album.id) || []));
  const toggleCircle = (id) => setInCircles((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(null);
  const requestClose = () => { if (closing) return; setClosing(true); setTimeout(onClose, 200); };
  closeRef.current = requestClose;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const valid = draft.title.trim() && draft.date;
  const isEvent = draft.type === 'event';

  const save = (e) => {
    e.preventDefault();
    if (!valid) return;
    const patch = { title: draft.title.trim(), date: draft.date, endDate: draft.endDate || null, description: draft.description.trim() };
    // Unchanged dates are not sent, so the date-clamping action only runs when a date was really edited.
    if (draft.date === album.date) delete patch.date;
    if ((draft.endDate || null) === (album.endDate || null)) delete patch.endDate;
    if (showKind) patch.type = draft.type;
    actions.updateAlbum(album.id, patch);
    actions.setAlbumCircles(album.id, [...inCircles]);
    requestClose();
  };
  const transfer = async () => {
    if (!other) return;
    const what = album.type === 'event' ? 'event' : 'day';
    if (!(await confirmDialog({ title: `Transfer “${album.title}” to ${other.name}?`, text: `The ${what} and ${count === 1 ? 'its 1 photo' : `its ${count} photos`} become ${other.name}’s${other.role !== 'admin' ? ', and he can edit or delete them' : ''}.`, confirmLabel: 'Transfer', icon: 'user' }))) return;
    actions.transferAlbum(album.id, other.id);
    requestClose();
  };
  const destroy = (keep) => { actions.deleteAlbum(album.id, keep); onDeleted?.(); };

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ee-title">
      <div className="lb-scrim" onClick={requestClose} />
      <div className="modal-card sm">
        <div className="modal-head">
          <h2 id="ee-title">{showKind ? 'Edit details' : 'Edit event'}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <form className="modal-form" onSubmit={save}>
          <div className="modal-body">
            <div className="edit-grid">
              <label className="lbl wide">Name<input className="field" value={draft.title} onChange={set('title')} autoFocus /></label>
              <label className="lbl">Starts<input className="field" type="date" value={draft.date} onChange={set('date')} /></label>
              <label className="lbl">Ends (optional)<input className="field" type="date" value={draft.endDate} onChange={set('endDate')} /></label>
              <label className="lbl wide">Description<input className="field" value={draft.description} onChange={set('description')} placeholder="A line about it" /></label>
              {showKind && (
                <div className="wide" style={{ marginTop: 14 }}>
                  <span className="lbl" style={{ margin: '0 0 6px' }}>Kind</span>
                  <div className="seg" role="radiogroup" aria-label="Album kind">
                    <button type="button" role="radio" aria-checked={isEvent} className={isEvent ? 'on' : ''} onClick={() => setDraft((d) => ({ ...d, type: 'event' }))}>Event</button>
                    <button type="button" role="radio" aria-checked={!isEvent} className={!isEvent ? 'on' : ''} onClick={() => setDraft((d) => ({ ...d, type: 'day' }))}>Random day</button>
                  </div>
                </div>
              )}
            </div>
            <CirclePicker circles={circles} on={inCircles} onToggle={toggleCircle}
              note={`Everything in this ${isEvent ? 'event' : 'day'} shows in these circles too. Everything always shows in All.`} />
            {me?.role === 'admin' && other && (
              <div className="edit-owner">
                <span>Owner: <strong>{ownerUser?.name}</strong></span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={transfer}><Icon name="user" size={15} />{other.role === 'admin' ? `Give back to ${other.name}` : `Transfer to ${other.name}`}</button>
              </div>
            )}
            {confirming && (
              <p className="edit-warn">Delete “{album.title}”? {count > 0 ? 'Choose whether its photos should wait in the lobby. Either way it can be restored from Recently deleted for 30 days.' : 'It moves to Recently deleted and can be restored for 30 days.'}</p>
            )}
          </div>
          <div className="modal-foot spread">
            {!confirming ? (
              <>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirming(true)}><Icon name="trash" size={15} />Delete</button>
                <span className="foot-right">
                  {!showKind && <Link href={`/albums/${album.id}`} className="btn btn-ghost btn-sm">Open</Link>}
                  <button type="button" className="btn btn-ghost" onClick={requestClose}>Cancel</button>
                  <button type="submit" className="btn btn-orange" disabled={!valid}>Save</button>
                </span>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>Go back</button>
                <span className="foot-right">
                  {count > 0 && <button type="button" className="btn btn-sky btn-sm" onClick={() => destroy(true)}>Delete, keep photos in lobby</button>}
                  <button type="button" className="btn btn-pink btn-sm" onClick={() => destroy(false)}>{count > 0 ? 'Delete with photos' : 'Delete'}</button>
                </span>
              </>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
