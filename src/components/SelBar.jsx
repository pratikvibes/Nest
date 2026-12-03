'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';

/* The selection panel shared by Lobby, All photos and albums.
   Desktop: the same vertical panel on the right (every action in one column).
   Phone / tablet: a compact card above the bottom bar: a header (close · "3 selected" · Select all),
   four main actions in one row + "More", and the rest in a wrapping sheet. No sideways scrolling. */
export default function SelBar({ count, allOn, onToggleAll, onClose, primary, more }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!count) setOpen(false); }, [count]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="selbar" role="region" aria-label="Selection actions">
      {open && <button type="button" className="selbar-scrim" aria-label="Close more actions" onClick={() => setOpen(false)} />}
      <div className="selbar-head">
        {onClose && <button type="button" className="selbar-x" onClick={onClose} aria-label="Cancel selection"><Icon name="close" size={18} strokeWidth={2.2} /></button>}
        <span className="selbar-count">{count} selected</span>
        <span className="selbar-hint">Shift-click for a range · Ctrl+A for all</span>
        <button type="button" className="btn btn-ghost btn-sm selbar-all" onClick={allOn && onClose ? onClose : onToggleAll} title={allOn && onClose ? 'Leave selection mode' : 'Select everything'}>{allOn && onClose ? 'Cancel' : 'Select all'}</button>
      </div>
      <div className="selbar-main">{primary}</div>
      <button type="button" className="btn btn-ghost btn-sm selbar-morebtn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="more" size={18} />More
      </button>
      <div className={`selbar-more ${open ? 'open' : ''}`} onClick={(e) => { if (e.target.closest('button')) setOpen(false); }}>{more}</div>
    </div>
  );
}
