'use client';
import { useEffect, useRef } from 'react';
import { useLibrary } from '../core/store';
import { isLocalMode } from '../core/mode';
import { notify } from '../core/toast';

const FLAG = 'nest-local-seeded';

/* Local mode only: the first time the nest is opened empty, fill it with 540 sample pictures (drawn in the browser) so it does not look blank.
   Runs once per browser (erasing the nest does not bring them back). They can be removed in Settings › Local mode. */
export default function LocalSeeder() {
  const { ready, photos, albums, refresh } = useLibrary();
  const started = useRef(false);

  useEffect(() => {
    if (!ready || started.current || !isLocalMode()) return;
    let seeded = false;
    try { seeded = localStorage.getItem(FLAG) === '1'; } catch (e) { /* storage blocked */ }
    if (seeded) return;
    started.current = true;
    try { localStorage.setItem(FLAG, '1'); } catch (e) { /* ignore */ }
    if (photos.length || albums.length) return; // already has something of its own: leave it alone
    (async () => {
      const { runSeed, SEED_TOTAL } = await import('../core/local/seed');
      notify({ key: 'seed', type: 'info', title: 'Adding sample photos', text: `0 of ${SEED_TOTAL}. You can keep using Nest meanwhile.`, duration: 0 });
      try {
        await runSeed((done, total, last) => {
          refresh();
          if (!last) notify({ key: 'seed', type: 'info', title: 'Adding sample photos', text: `${done} of ${total}`, duration: 0 });
        });
        notify({ key: 'seed', type: 'success', title: `${SEED_TOTAL} sample photos added`, text: 'Remove them any time in Settings › Local mode.', duration: 9000 });
      } catch (e) {
        notify({ key: 'seed', type: 'error', title: 'Couldn’t add the sample photos', text: e.message || 'Not enough storage?', duration: 8000 });
      }
      refresh();
    })();
  }, [ready, photos.length, albums.length, refresh]);

  return null;
}
