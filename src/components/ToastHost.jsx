'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';

const EXIT_MS = 320;
const MAX = 4;
let seq = 0;

function Glyph({ type }) {
  if (type === 'error') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 6.5v7M12 17.5h.01" />
      </svg>
    );
  }
  return <Icon name={type === 'success' ? 'check' : 'sparkle'} size={16} strokeWidth={2.6} />;
}

function Toast({ t, onClose }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(t.duration);
  const began = useRef(0);

  // Auto-dismiss timer. Hovering or focusing the toast pauses it and it resumes with the time that was left.
  useEffect(() => {
    if (!t.duration || t.leaving || paused) return undefined;
    began.current = Date.now();
    const id = setTimeout(() => onClose(t.id), Math.max(left.current, 0));
    return () => { clearTimeout(id); left.current -= Date.now() - began.current; };
  }, [paused, t.leaving, t.duration, t.id, onClose]);

  return (
    <div className={`toast-slot ${t.leaving ? 'is-leaving' : ''}`}>
      <div className="toast-clip">
        <div className={`toast ${t.type} ${t.leaving ? 'is-leaving' : ''}`} role={t.type === 'error' ? 'alert' : 'status'}
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
          <span className="toast-ico"><Glyph type={t.type} /></span>
          <div className="toast-body">
            {t.title && <strong className="toast-title">{t.title}</strong>}
            {t.text && <p className="toast-text">{t.text}</p>}
            {t.action && (
              <button type="button" className="toast-action" onClick={() => { t.action.onClick?.(); onClose(t.id); }}>{t.action.label}</button>
            )}
          </div>
          <button type="button" className="toast-x" onClick={() => onClose(t.id)} aria-label="Dismiss notification"><Icon name="close" size={15} strokeWidth={2.4} /></button>
          {t.duration > 0 && <span className="toast-bar" style={{ animationDuration: `${t.duration}ms`, animationPlayState: paused ? 'paused' : 'running' }} aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}

export default function ToastHost() {
  const [list, setList] = useState([]);

  const close = useCallback((id) => {
    setList((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), EXIT_MS);
  }, []);

  useEffect(() => {
    const onNotify = (e) => {
      const o = e.detail || {};
      if (!o.title && !o.text) return;
      const type = o.type === 'error' || o.type === 'success' ? o.type : 'info';
      const t = {
        id: ++seq, key: o.key || null, type, title: o.title || '', text: o.text || '', action: o.action || null,
        duration: o.duration ?? (type === 'error' ? 6500 : 4500), leaving: false,
      };
      setList((l) => [...l.filter((x) => !t.key || x.key !== t.key), t].slice(-MAX));
    };
    const onDismiss = (e) => {
      const key = e.detail;
      setList((l) => {
        const hit = l.filter((t) => t.key === key && !t.leaving);
        hit.forEach((t) => setTimeout(() => close(t.id), 0));
        return l;
      });
    };
    window.addEventListener('nest:toast', onNotify);
    window.addEventListener('nest:toast-dismiss', onDismiss);
    return () => { window.removeEventListener('nest:toast', onNotify); window.removeEventListener('nest:toast-dismiss', onDismiss); };
  }, [close]);

  return (
    <div className="toast-host" role="region" aria-label="Notifications" aria-live="polite">
      {list.map((t) => <Toast key={t.id} t={t} onClose={close} />)}
    </div>
  );
}
