'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { lockScroll } from '../core/scrollLock';
import { registerConfirmHost } from '../core/confirm';

/* Draws the confirm boxes asked for with confirmDialog(). One at a time (the rest wait in line).
   PC: a card in the middle. Phone: a sheet that slides up from the bottom, big full-width buttons, safe-area aware.
   Esc / tap outside = Cancel. Tab stays inside. The photo viewer and the page's own shortcuts are paused while it is open. */
export default function ConfirmHost() {
  const [queue, setQueue] = useState([]);
  const [leaving, setLeaving] = useState(false);
  const cur = queue[0] || null;
  const curRef = useRef(null);
  const leavingRef = useRef(false);
  const cancelRef = useRef(null);
  const okRef = useRef(null);
  curRef.current = cur;

  useEffect(() => {
    const off = registerConfirmHost();
    const on = (e) => setQueue((q) => [...q, e.detail]);
    window.addEventListener('nest:confirm', on);
    return () => { window.removeEventListener('nest:confirm', on); off(); };
  }, []);

  const finish = useCallback((ok) => {
    const item = curRef.current;
    if (!item || leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    item.resolve(ok);
    setTimeout(() => { leavingRef.current = false; setLeaving(false); setQueue((q) => q.slice(1)); }, 170);
  }, []);

  useEffect(() => {
    if (!cur) return undefined;
    const unlock = lockScroll();
    const before = document.activeElement;
    (cur.danger ? cancelRef : okRef).current?.focus(); // a destructive question starts on Cancel
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(false); return; }
      if (e.key === 'Tab') {
        e.preventDefault();
        const els = [cancelRef.current, okRef.current].filter(Boolean);
        const i = els.indexOf(document.activeElement);
        els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
      }
      e.stopImmediatePropagation(); // arrows, Ctrl+A, Delete... must not reach the page or the photo viewer behind
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      unlock();
      try { if (before && before.isConnected) before.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    };
  }, [cur, finish]);

  if (!cur || typeof document === 'undefined') return null;
  return createPortal(
    <div className={`cfd ${leaving ? 'is-leaving' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="cfd-t" aria-describedby={cur.text ? 'cfd-d' : undefined}>
      <div className="cfd-scrim" onClick={() => finish(false)} />
      <div className={`cfd-card ${cur.danger ? 'is-danger' : ''}`}>
        <span className="cfd-ico" aria-hidden="true"><Icon name={cur.icon || (cur.danger ? 'trash' : 'info')} size={22} strokeWidth={2.1} /></span>
        <h2 id="cfd-t">{cur.title || 'Are you sure?'}</h2>
        {cur.text && <p id="cfd-d">{cur.text}</p>}
        <div className="cfd-actions">
          <button ref={cancelRef} type="button" className="btn btn-ghost cfd-cancel" onClick={() => finish(false)}>{cur.cancelLabel || 'Cancel'}</button>
          <button ref={okRef} type="button" className={`btn cfd-ok ${cur.danger ? 'is-danger' : 'btn-primary'}`} onClick={() => finish(true)}>{cur.confirmLabel || 'OK'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
