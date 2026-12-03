'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/* How many items are in "Recently deleted" (photos + events + circles), for the small count on the sidebar trash icon and in the
   mobile profile menu. It refreshes on page change, when the tab gets focus, every minute, and instantly when something is
   deleted / restored / wiped (call pingBin()). */
const EVT = 'nest:bin-changed';
export const pingBin = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVT)); };

export function useBinCount() {
  const path = usePathname();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/trash?count=1', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      if (typeof d.count === 'number') setCount(d.count);
    } catch (e) { /* offline: keep the last number */ }
  }, []);

  useEffect(() => { refresh(); }, [refresh, path]);
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener(EVT, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(onVis, 60000);
    return () => { window.removeEventListener(EVT, refresh); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVis); clearInterval(t); };
  }, [refresh]);

  return count;
}

export const binLabel = (n) => (n > 99 ? '99+' : String(n));