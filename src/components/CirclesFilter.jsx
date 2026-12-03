'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { circleVars, splitCircles } from '../core/circleColors';

/* Circle filter for All photos. A button that opens one panel: an "All" pill, then People and Other chips
   (picture or colour dot, name, how many photos), and a pencil to edit the circles.
   PC: a popover under the button.  Phone: a bottom sheet (wraps, never scrolls sideways). */
function Avatar({ c }) {
  if (c.icon) return <span className="cf-av has-img" style={circleVars(c)} aria-hidden="true"><img src={c.icon} alt="" draggable={false} /></span>;
  return <span className="cf-dot" style={circleVars(c)} aria-hidden="true" />;
}

function useSheet() {
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 700px)');
    const on = () => setSheet(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return sheet;
}

export default function CirclesFilter({ circles, value, onChange, countOf, total, onEdit, className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const sheet = useSheet();
  const cur = circles.find((c) => c.id === value) || null;
  const { people, other } = splitCircles(circles);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!sheet && !ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    if (sheet) document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, sheet]);

  const pick = (id) => { onChange(id); setOpen(false); };
  const Chip = ({ c }) => (
    <button type="button" role="option" aria-selected={value === c.id} className={`cf-chip ${value === c.id ? 'on' : ''}`} onClick={() => pick(c.id)}>
      <Avatar c={c} /><span className="cf-nm">{c.name}</span><b>{countOf(c)}</b>
    </button>
  );
  const panel = (
    <div className={`cf-panel ${sheet ? 'is-sheet' : ''}`} role="listbox" aria-label="Circles">
      {sheet && <span className="cf-grab" aria-hidden="true" />}
      <button type="button" role="option" aria-selected={value === 'all'} className={`cf-chip cf-all ${value === 'all' ? 'on' : ''}`} onClick={() => pick('all')}>
        <span className="cf-dot all" aria-hidden="true" /><span className="cf-nm">All</span><b>{total}</b>
      </button>
      {[['People', people], ['Other', other]].map(([label, list]) => list.length > 0 && (
        <section key={label} className="cf-sec" aria-label={label}>
          <h4 className="cf-grp">{label}<em>{list.length}</em></h4>
          <div className="cf-grid">{list.map((c) => <Chip key={c.id} c={c} />)}</div>
        </section>
      ))}
      <div className="cf-foot">
        <button type="button" className="cf-edit" onClick={() => { setOpen(false); onEdit(); }} aria-label="Edit circles" title="Edit circles"><Icon name="edit" size={16} /></button>
      </div>
    </div>
  );

  return (
    <div className={`dd cf ${className}`} ref={ref}>
      <button type="button" className={`dd-btn cf-btn ${open ? 'open' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-label="Circle" onClick={() => setOpen((o) => !o)}>
        {cur ? <Avatar c={cur} /> : <span className="cf-dot all" aria-hidden="true" />}
        <strong>{cur ? cur.name : 'All'}</strong>
        <Icon name="down" size={15} strokeWidth={2.4} className="dd-chev" />
      </button>
      {open && (sheet
        ? createPortal(<div className="cf-layer"><button type="button" className="cf-scrim" aria-label="Close" onClick={() => setOpen(false)} />{panel}</div>, document.body)
        : panel)}
    </div>
  );
}