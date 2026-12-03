'use client';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { useLibrary } from '../core/store';
import { fmtDate, plural } from '../core/utils';

export { CIRCLE_COLORS, circleVars } from '../core/circleColors';

/* "Choose events & days": only which events / random days are in the circle (name, image, colour and group live in CircleLookDialog).
   Editing an existing circle: `circle`.  Creating one: `draft` ({ name, icon, tint, color, kind, albumIds }) from the first step.
   There is always a Back button: `onBack(pickedIds)` returns to wherever the person came from. */
export default function CircleDialog({ circle, draft, onBack, onClose, onSaved }) {
  const { albums, byAlbum, actions } = useLibrary();
  const coverOf = (a) => { const l = byAlbum.get(a.id) || []; return l.find((p) => p.id === a.cover) || l[0] || null; };
  const [picked, setPicked] = useState(() => new Set((circle ? circle.albumIds : draft?.albumIds) || []));
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 180); };
  const back = () => onBack && onBack([...picked]);
  const who = (circle ? circle.name : draft?.name) || '';

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }); // eslint-disable-line

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return [...albums]
      .filter((a) => (filter === 'all' || (filter === 'event' ? a.type === 'event' : a.type === 'day')) && (!t || a.title.toLowerCase().includes(t)))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [albums, q, filter]);

  const toggle = (id) => setPicked((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const can = true; // a circle may be created (or saved) empty, with no events or days chosen

  const save = () => {
    if (!can) return;
    const ids = albums.filter((a) => picked.has(a.id)).map((a) => a.id);
    if (circle) { actions.updateCircle(circle.id, { albumIds: ids }); onSaved(circle.id); }
    else onSaved(actions.addCircle((draft?.name || '').trim(), ids, draft?.tint ?? 0, draft?.icon || '', draft?.color || '', draft?.kind || 'other'));
    close();
  };

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="circ-title">
      <div className="lb-scrim" onClick={close} />
      <div className="modal-card circ-card">
        <div className="modal-head">
          <div className="cl-headl">
            {onBack && <button type="button" className="icon-btn" onClick={back} aria-label="Back" title="Back"><Icon name="left" /></button>}
            <div>
              <h2 id="circ-title">Choose events &amp; days</h2>
              {who && <p className="cm-sub">for {who}</p>}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="modal-body">
          <div className="circ-tools" style={{ marginTop: 6 }}>
            <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events and days" />
            <div className="seg" role="group" aria-label="Show">
              {[['all', 'All'], ['event', 'Events'], ['day', 'Random']].map(([k, l]) => (
                <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>

          {picked.size > 0 && (
            <div className="circ-strip" aria-label="Chosen so far">
              {albums.filter((a) => picked.has(a.id)).slice(0, 12).map((a) => { const c = coverOf(a); return <span key={a.id} className="circ-mini" title={a.title}>{c ? <PhotoImg photo={c} badge="none" /> : null}</span>; })}
              {picked.size > 12 && <span className="circ-mini more">+{picked.size - 12}</span>}
            </div>
          )}
          <ul className="circ-list">
            {list.map((a) => (
              <li key={a.id}>
                <label className={`circ-row ${picked.has(a.id) ? 'on' : ''}`}>
                  <input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} />
                  <span className="circ-check"><Icon name="check" size={13} strokeWidth={3} /></span>
                  <span className="circ-thumb" aria-hidden="true">{coverOf(a) ? <PhotoImg photo={coverOf(a)} badge="none" /> : <Icon name="image" size={16} />}</span>
                  <span className="circ-text">
                    <span className="circ-title">{a.title}</span>
                    <span className="circ-sub">
                      <small>{fmtDate(a.date)}</small>
                      <span className={`tl-kind static ${a.type === 'event' ? 'ev' : 'dy'}`}>{a.type === 'event' ? 'Event' : 'Random'}</span>
                    </span>
                  </span>
                </label>
              </li>
            ))}
            {list.length === 0 && <li className="year-empty">Nothing matches.</li>}
          </ul>
        </div>
        <div className="modal-foot spread">
          <span className="hint" style={{ margin: 0 }}>{picked.size === 0 ? 'Nothing selected (optional)' : `${plural(picked.size, 'item')} selected`}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={close}>Cancel</button>
            <button type="button" className="btn btn-orange" disabled={!can} onClick={save}>{circle ? 'Save' : 'Create circle'}</button>
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}