'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { useLibrary } from '../core/store';
import { circleVars, splitCircles } from '../core/circleColors';

/* A circle's picture, or its colour dot (same look as the circle filter on every page). */
export function CircleAvatar({ c }) {
  if (c.icon) return <span className="cf-av has-img" style={circleVars(c)} aria-hidden="true"><img src={c.icon} alt="" draggable={false} /></span>;
  return <span className="cf-dot" style={circleVars(c)} aria-hidden="true" />;
}

/* "Show in circles": a dropdown that looks like the circle filter on every page (All pill, People, Other),
   but you can tick several circles. All is always on and cannot be turned off.
   `on`     circles it is in
   `mixed`  circles only some of the chosen photos are in (a click makes it all of them)
   `locked` circles it is in through its event or its owner, so they can't be removed here
   `note`   small hint under the dropdown; pass false to hide it */
export default function CirclePicker({ circles, on, mixed, locked, onToggle, label = 'Show in circles', note }) {
  const { photos, photoCircles } = useLibrary();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  /* how many photos each circle holds */
  const counts = useMemo(() => {
    const by = new Map();
    for (const p of photos) for (const id of photoCircles.get(p.id) || []) by.set(id, (by.get(id) || 0) + 1);
    return by;
  }, [photos, photoCircles]);
  const none = new Set();
  const m = mixed || none;
  const l = locked || none;
  const isOn = (c) => l.has(c.id) || on.has(c.id);
  const picked = circles.filter(isOn);
  const { people, other } = splitCircles(circles);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, [open]);

  const Chip = ({ c }) => {
    const locks = l.has(c.id);
    const sel = isOn(c);
    const mix = !sel && m.has(c.id);
    return (
      <button type="button" role="checkbox" aria-checked={mix ? 'mixed' : sel} disabled={locks}
        className={`cf-chip cpick-opt ${sel ? 'on' : ''} ${mix ? 'mixed' : ''}`}
        title={locks ? 'It is in this circle through its event' : undefined} onClick={() => onToggle(c.id)}>
        <CircleAvatar c={c} /><span className="cf-nm">{c.name}</span>
        {sel ? <span className="cpick-ck" aria-hidden="true"><Icon name="check" size={13} strokeWidth={3} /></span> : <b>{counts.get(c.id) || 0}</b>}
      </button>
    );
  };

  return (
    <div className="cpick dd cf" ref={ref}>
      <div className="cpick-head"><strong>{label}</strong></div>
      <button type="button" className={`dd-btn cf-btn cpick-btn ${open ? 'open' : ''}`} aria-haspopup="true" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
        {picked.length > 0
          ? <span className="cpick-stack">{picked.slice(0, 4).map((c) => <CircleAvatar key={c.id} c={c} />)}</span>
          : <span className="cf-dot all" aria-hidden="true" />}
        <strong>{picked.length === 0 ? 'All' : picked.length <= 2 ? picked.map((c) => c.name).join(', ') : `${picked.length} circles`}</strong>
        <Icon name="down" size={15} strokeWidth={2.4} className="dd-chev" />
      </button>
      {open && (
        <div className="cf-panel cpick-panel" role="group" aria-label={label}>
          <span className="cf-chip cf-all on cpick-all" role="checkbox" aria-checked="true" aria-disabled="true" title="Everything always shows in All. This can’t be turned off.">
            <Icon name="lock" size={13} strokeWidth={2.4} /><span className="cf-nm">All</span><b>{photos.length}</b>
          </span>
          {[['People', people], ['Other', other]].map(([name, list]) => list.length > 0 && (
            <section key={name} className="cf-sec" aria-label={name}>
              <h4 className="cf-grp">{name}<em>{list.length}</em></h4>
              <div className="cf-grid">{list.map((c) => <Chip key={c.id} c={c} />)}</div>
            </section>
          ))}
        </div>
      )}
      {note !== false && <p className="hint cpick-note">{note || 'Everything always shows in All. Pick other circles to show it there too.'}</p>}
    </div>
  );
}   