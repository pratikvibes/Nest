'use client';
import { useEffect, useRef, useState } from 'react';

/* Automatic windowing. Children are only built while the block is on screen (plus a generous margin above and below).
   When it scrolls far away it is emptied again and keeps its measured height, so the scrollbar and scroll position stay put.
   That keeps the page light however many photos there are. Before a block has ever been shown, `estimate` (px) holds its place. */
export default function Windowed({ children, estimate = 320, margin = 1100, initial = false, className = '', style }) {
  const ref = useRef(null);
  const height = useRef(0);
  const [on, setOn] = useState(initial);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setOn(true); return undefined; }
    const io = new IntersectionObserver((entries) => { for (const e of entries) setOn(e.isIntersecting); }, { rootMargin: `${margin}px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !on || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { const h = el.getBoundingClientRect().height; if (h > 0) height.current = h; });
    ro.observe(el);
    return () => ro.disconnect();
  }, [on]);

  return (
    <div ref={ref} className={`win ${className}`} style={{ ...style, minHeight: on ? undefined : height.current || estimate }}>
      {on ? children : null}
    </div>
  );
}

/* Split a list into blocks of `size`. */
export const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};
