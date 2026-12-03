'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { useLibrary } from '../core/store';
import CirclePicker from './CirclePicker';
import { fmtDate, plural, todayISO } from '../core/utils';
import { takenDate } from '../core/photoDate';

/* "Add to…" dialog: file lobby photos into an existing event, a random day, or a brand-new event. */
export default function MoveDialog({ ids, onClose, onDone }) {
  const { events, albums, photoMap, circles, actions } = useLibrary();
  const [mode, setMode] = useState('day');
  const [albumId, setAlbumId] = useState(events[0]?.id || '');
  const [date, setDate] = useState(''); // empty = use the date the photos were taken
  const [circleSel, setCircleSel] = useState(() => new Set());
  const [title, setTitle] = useState('');
  const [dayName, setDayName] = useState(''); // optional name for the random day
  const [caption, setCaption] = useState(() => (ids.length === 1 ? photoMap.get(ids[0])?.caption || '' : ''));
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

  /* The photos already have dates (read from them when they were added). A day / new event starts from those, not from today. */
  const taken = ids.map((id) => takenDate(photoMap.get(id)?.takenAt)).filter(Boolean).sort();
  const common = (() => { const n = new Map(); for (const d of taken) n.set(d, (n.get(d) || 0) + 1); return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]; })();
  const autoDate = (mode === 'new' ? taken[0] : common) || todayISO();
  const when = date || autoDate;
  const movesDates = mode === 'day' && taken.some((d) => d !== when);
  const toggleCircle = (id) => setCircleSel((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const moving = ids.some((id) => photoMap.get(id)?.albumId); // already in an event or day: this is a move
  const thumbs = ids.slice(0, 5).map((id) => photoMap.get(id)).filter(Boolean);
  const existingDay = albums.find((a) => a.type === 'day' && a.date === when);
  const canSubmit = ids.length > 0 && (mode === 'lobby' || mode === 'event' ? !!albumId : mode === 'day' ? !!when : title.trim() && when);

  const submit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    const dest = mode === 'lobby' ? { kind: 'lobby' } : mode === 'event' ? { kind: 'event', albumId } : mode === 'day' ? { kind: 'day', date: when, title: dayName.trim() } : { kind: 'new', title: title.trim(), date: when };
    const res = actions.filePhotos(ids, dest, { circleIds: [...circleSel], ...(ids.length === 1 && mode !== 'lobby' ? { caption: caption.trim() } : {}) });
    onDone?.(res);
    requestClose();
  };

  const modes = [
    { id: 'day', label: 'Random day', icon: 'calendar' },
    { id: 'lobby', label: 'Lobby', icon: 'lobby' },
    { id: 'new', label: 'New event', icon: 'sparkle' },
    { id: 'event', label: 'Event', icon: 'folder' },
  ];

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="mv-title">
      <div className="lb-scrim" onClick={requestClose} />
      <div className="modal-card sm">
        <div className="modal-head">
          <h2 id="mv-title">{moving ? 'Move' : 'Add'} {plural(ids.length, 'photo')} to…</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <form className="modal-form" onSubmit={submit}>
          <div className="modal-body">
            <div className="mv-thumbs" aria-hidden="true">
              {thumbs.map((p) => <span key={p.id} className="mv-thumb"><PhotoImg photo={p} badge="sm" /></span>)}
              {ids.length > thumbs.length && <span className="mv-thumb mv-more">+{ids.length - thumbs.length}</span>}
            </div>

            <div className="seg mv-seg" role="radiogroup" aria-label="Destination">
              {modes.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>
                  <Icon name={m.icon} size={15} />{m.label}
                </button>
              ))}
            </div>

            <div className="mv-fields" key={mode}>
              {mode === 'event' && (
                events.length ? (
                  <label className="lbl">Which event?
                    <select className="field" value={albumId} onChange={(e) => setAlbumId(e.target.value)}>
                      {events.map((a) => <option key={a.id} value={a.id}>{a.title} · {fmtDate(a.date)}</option>)}
                    </select>
                  </label>
                ) : <p className="hint">No events yet. Pick “New event” to start one.</p>
              )}
              {mode === 'event' && (() => {
                const al = events.find((a) => a.id === albumId);
                const out = al ? taken.filter((d) => d < al.date || d > (al.endDate || al.date)).length : 0;
                return out ? <p className="hint">{plural(out, 'photo')} {out === 1 ? 'was' : 'were'} taken outside this event’s dates, so {out === 1 ? 'it' : 'they'} will show on {fmtDate(al.date)}{al.endDate ? ` – ${fmtDate(al.endDate)}` : ''} everywhere.</p> : null;
              })()}
              {mode === 'day' && (
                <>
                  <label className="lbl">Which day?<input className="field" type="date" value={when} onChange={(e) => setDate(e.target.value)} /></label>
                  <label className="lbl">Day name (optional)<input className="field" value={dayName} maxLength={200} onChange={(e) => setDayName(e.target.value)} placeholder={existingDay ? existingDay.title : 'e.g. Sunday at the lake'} /></label>
                  <p className="hint">{existingDay ? `Joins “${existingDay.title}” on ${fmtDate(when)}.` : `Starts a random day on ${fmtDate(when)}.`}{movesDates ? ` Photos taken on another day will show on ${fmtDate(when)} instead.` : ''}</p>
                </>
              )}
              {mode === 'lobby' && <p className="hint">They leave their event or day and wait in the lobby until you file them somewhere else.</p>}
              {mode === 'new' && (
                <div className="row2">
                  <label className="lbl">Event name<input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Goa trip" autoFocus /></label>
                  <label className="lbl">Date<input className="field" type="date" value={when} onChange={(e) => setDate(e.target.value)} /></label>
                </div>
              )}
            </div>
            {mode !== 'lobby' && ids.length === 1 && (
              <label className="lbl">Caption (optional)<input className="field" value={caption} maxLength={2000} onChange={(e) => setCaption(e.target.value)} placeholder="Say something about this photo" /></label>
            )}
            {mode !== 'lobby' && <CirclePicker circles={circles} on={circleSel} onToggle={toggleCircle}
              note={mode === 'new' ? 'The new event will show in these circles. Everything always shows in All.' : 'These photos will show in these circles too. Everything always shows in All.'} />}
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={requestClose}>Cancel</button>
            <button type="submit" className="btn btn-orange" disabled={!canSubmit}>{mode === 'lobby' ? 'Move to lobby' : `${moving ? 'Move' : 'Add'} ${plural(ids.length, 'photo')}`}</button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
