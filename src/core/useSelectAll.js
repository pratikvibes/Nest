'use client';
import { useEffect, useRef } from 'react';

/* Ctrl+A (Cmd+A on a Mac) selects every photo on the page and switches selection mode on; Esc leaves selection mode.
   It stays out of the way while you type in a field, or while a dialog, the photo viewer or the hold-menu is open.
   `onSelectAll()` = the page selects everything it may; `onEscape()` = the page stops selecting. */
export function useSelectAll({ enabled = true, selecting = false, onSelectAll, onEscape }) {
  const live = useRef({});
  live.current = { enabled, selecting, onSelectAll, onEscape };
  useEffect(() => {
    const onKey = (e) => {
      const c = live.current;
      if (!c.enabled || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return; // let the field do its own select-all
      if (document.querySelector('.modal, .lb, .qm-layer, .cfd')) return; // a dialog / the viewer / the hold-menu owns the keyboard
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        c.onSelectAll?.();
      } else if (e.key === 'Escape' && c.selecting && !document.querySelector('.selbar-more.open')) {
        c.onEscape?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
