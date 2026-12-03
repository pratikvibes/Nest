'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import CirclePicker from './CirclePicker';
import { useLibrary } from '../core/store';
import { useSession } from '../core/session';
import { ownerOf } from '../core/users';
import { fmtDate, plural } from '../core/utils';
import { takenDate, takenTime } from '../core/photoDate';

/* Edit the date and the circles of one photo, or of a whole group at once. */
export default function PhotoEditDialog({ ids, onClose, onDone }) {
  const { photoMap, photoCircles, circles, actions } = useLibrary();
  const me = useSession();
  const photos = useMemo(
    () => ids.map((id) => photoMap.get(id)).filter((p) => p && (me?.role === 'admin' || ownerOf(p) === me?.id)), // shared-with-you items are view-only
    [ids, photoMap, me]
  );
  const many = photos.length > 1;
  const [date, setDate] = useState(many ? '' : takenDate(photos[0]?.takenAt));
  const [time, setTime] = useState(many ? '' : takenTime(photos[0]?.takenAt));
  const [caption, setCaption] = useState(many ? '' : photos[0]?.caption || '');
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

  /* where every circle starts: on (all of them are in it), mixed (some are) or off */
  const start = useMemo(() => {
    const init = new Map();
    const locked = new Set();
    for (const c of circles) {
      const have = photos.filter((p) => photoCircles.get(p.id)?.has(c.id));
      init.set(c.id, have.length === 0 ? 'off' : have.length === photos.length ? 'on' : 'mixed');
      if (photos.length && photos.every((p) => photoCircles.get(p.id)?.has(c.id) && !(p.circleIds || []).includes(c.id))) locked.add(c.id);
    }
    return { init, locked };
  }, [circles, photos, photoCircles]);
  const [now, setNow] = useState(() => new Map(start.init));
  const toggle = (id) => setNow((cur) => { const n = new Map(cur); const v = n.get(id); n.set(id, v === 'on' ? 'off' : 'on'); return n; });

  const days = [...new Set(photos.map((p) => takenDate(p.takenAt)))].sort();
  const dateChanged = many ? Boolean(date) : date !== takenDate(photos[0]?.takenAt) || time !== takenTime(photos[0]?.takenAt);
  const valid = photos.length > 0 && (many || Boolean(date));

  const save = (e) => {
    e.preventDefault();
    if (!valid) return;
    const pids = photos.map((p) => p.id);
    if (dateChanged && date) actions.changePhotoDate(pids, many ? { date } : { date, time: time || '12:00' });
    if (!many && caption.trim() !== (photos[0].caption || '')) actions.updatePhoto(photos[0].id, { caption: caption.trim() });
    const add = [], remove = [];
    for (const c of circles) {
      const was = start.init.get(c.id), is = now.get(c.id);
      if (was === is) continue;
      (is === 'on' ? add : remove).push(c.id);
    }
    actions.setPhotoCircles(pids, add, remove);
    onDone?.();
    requestClose();
  };

  const thumbs = photos.slice(0, 5);
  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pe-title">
      <div className="lb-scrim" onClick={requestClose} />
      <div className="modal-card sm">
        <div className="modal-head">
          <h2 id="pe-title">{many ? `Edit ${plural(photos.length, 'photo')}` : 'Edit photo'}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <form className="modal-form" onSubmit={save}>
          <div className="modal-body">
            <div className="mv-thumbs" aria-hidden="true">
              {thumbs.map((p) => <span key={p.id} className="mv-thumb"><PhotoImg photo={p} badge="sm" /></span>)}
              {photos.length > thumbs.length && <span className="mv-thumb mv-more">+{photos.length - thumbs.length}</span>}
            </div>

            {photos.length === 0 ? <p className="hint">These are shared with you, so only the person who added them can edit them.</p> : (
              <>
                {!many && <label className="lbl">Caption<input className="field" value={caption} maxLength={2000} onChange={(e) => setCaption(e.target.value)} placeholder="Add a caption (optional)" /></label>}
                <div className="pe-date">
                  <span className="lbl-t"><Icon name="calendar" size={15} />Date taken</span>
                  {many ? (
                    <>
                      <p className="hint" style={{ marginTop: 4 }}>
                        {days.length === 1 ? `All on ${fmtDate(days[0])}.` : `Between ${fmtDate(days[0])} and ${fmtDate(days[days.length - 1])}.`} Pick a day to move them all there (each keeps its own time of day), or leave it empty to keep their dates.
                      </p>
                      <div className="row2"><label className="lbl">Set one day for all<input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label><span /></div>
                    </>
                  ) : (
                    <div className="row2">
                      <label className="lbl">Day<input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
                      <label className="lbl">Time<input className="field" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
                    </div>
                  )}
                </div>
                <CirclePicker circles={circles} on={new Set([...now].filter(([, v]) => v === 'on').map(([k]) => k))} mixed={new Set([...now].filter(([, v]) => v === 'mixed').map(([k]) => k))} locked={start.locked} onToggle={toggle}
                  note={many ? 'A dashed circle means only some of them are in it. Everything always shows in All.' : undefined} />
              </>
            )}
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={requestClose}>Cancel</button>
            <button type="submit" className="btn btn-orange" disabled={!valid}>Save</button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
