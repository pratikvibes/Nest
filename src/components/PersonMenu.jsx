'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';

/* Three-dot menu for a person / circle. Opens under the button, shifts sideways when near an edge and flips above when there is no room below.
   items: [{ label, icon, onClick, disabled?, hidden? }] */
export default function PersonMenu({ items, label = 'More actions', className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const menu = useRef(null);
  const list = items.filter((i) => !i.hidden);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, [open]);

  useLayoutEffect(() => {
    const m = menu.current; if (!open || !m) return;
    const r = m.getBoundingClientRect(); const vw = document.documentElement.clientWidth; const vh = window.innerHeight; const pad = 10;
    let dx = 0;
    if (r.right > vw - pad) dx = vw - pad - r.right;
    if (r.left + dx < pad) dx = pad - r.left;
    if (dx) m.style.translate = `${dx}px 0`;
    const b = ref.current?.querySelector('.pm-btn')?.getBoundingClientRect();
    if (b && r.bottom > vh - pad && b.top > vh - b.bottom) { m.style.top = 'auto'; m.style.bottom = 'calc(100% + 8px)'; m.style.transformOrigin = 'bottom right'; }
  }, [open]);

  if (!list.length) return null;
  return (
    <div className={`dd pm ${className}`} ref={ref}>
      <button type="button" className={`icon-btn pm-btn ${open ? 'on' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        <Icon name="more" size={20} />
      </button>
      {open && (
        <ul ref={menu} className="dd-menu right pm-menu" role="menu" aria-label={label}>
          {list.map((i) => (
            <li key={i.label} role="presentation">
              <button type="button" role="menuitem" className="dd-opt" disabled={i.disabled} onClick={() => { setOpen(false); i.onClick(); }}>
                {i.icon && <Icon name={i.icon} size={16} />}<span className="dd-lbl">{i.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}