'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { FavHeart } from './FavButtons';
import Windowed, { chunk } from './Windowed';
import { useLibrary } from '../core/store';
import { useQuickMenu, QuickMenu } from './QuickMenu';

const PER_BLOCK = 12; // tiles per block inside one column; blocks far off screen are emptied (see Windowed)

/* How many columns fit (same breakpoints the old CSS columns used). */
const colsFor = (w, compact) => (compact ? (w >= 1600 ? 7 : w >= 1180 ? 6 : w >= 760 ? 4 : 3) : (w >= 1600 ? 5 : w >= 1180 ? 4 : w >= 760 ? 3 : 2));
function useCols(compact) {
  const [n, setN] = useState(() => colsFor(typeof window === 'undefined' ? 1000 : window.innerWidth, compact));
  useEffect(() => {
    const on = () => setN(colsFor(window.innerWidth, compact));
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [compact]);
  return n;
}

/* Gap-free masonry: each photo goes into the currently shortest column (its height follows its shape), so the columns end almost level
   and there are no holes between photos. Returns the photos of each column with their place in the whole list. */
function deal(photos, cols, compact) {
  const lanes = Array.from({ length: cols }, () => ({ h: 0, items: [] }));
  const gap = compact ? 0.05 : 0.07; // the space under a tile, as a share of the column width
  photos.forEach((p, i) => {
    let best = lanes[0];
    for (const l of lanes) if (l.h < best.h - 0.0001) best = l;
    best.items.push({ p, i });
    best.h += (p.h || 1) / (p.w || 1) + gap;
  });
  return lanes.map((l) => l.items);
}

export default function PhotoGrid({ photos, onOpen, selecting = false, selected, onToggle, onSelect, onEdit, onMove, compact = false, extra, removeAction }) {
  const { commentCount, favPhotoIds, actions } = useLibrary();
  const qm = useQuickMenu();
  const cols = useCols(compact);
  const lanes = useMemo(() => deal(photos, cols, compact), [photos, cols, compact]); // the whole list at once, so no block leaves a hole under it
  return (
    <>
      <div className={`masonry mflex ${compact ? 'masonry-sm' : ''}`} style={{ gap: compact ? 8 : 14 }}>
        {lanes.map((lane, li) => (
          <div className="mcol" key={li}>
            {chunk(lane, PER_BLOCK).map((part, bi) => (
              <Windowed key={bi} initial={bi === 0} estimate={part.length * (compact ? 150 : 300)}>
                {part.map(({ p, i }) => {
                  const n = commentCount.get('photo:' + p.id) || 0;
                  const on = selected?.has(p.id);
                  return (
                    <button key={p.id} type="button" className={`tile t${i % 5} ${on ? 'is-selected' : ''} ${qm.menu?.photo.id === p.id ? 'is-held' : ''}`}
                      {...qm.bind(p, { disabled: selecting })}
                      style={{ aspectRatio: `${p.w} / ${p.h}` }}
                      onClick={(e) => (selecting ? onToggle(p.id, e.shiftKey) : onOpen(i))}
                      aria-pressed={selecting ? !!on : undefined}
                      aria-label={selecting ? `Select photo ${p.caption || i + 1}` : `Open photo ${p.caption || i + 1}`}>
                      <PhotoImg photo={p} />
                      {extra?.(p)}
                      <FavHeart inline id={p.id} on={favPhotoIds.has(p.id)} toggle={actions.toggleFavPhoto} className="on-tile" />
                      {n > 0 && !selecting && <span className="tile-badge"><Icon name="chat" size={13} strokeWidth={2.6} />{n}</span>}
                      {selecting && <span className="tile-check">{on && <Icon name="check" size={16} strokeWidth={3.4} />}</span>}
                    </button>
                  );
                })}
              </Windowed>
            ))}
          </div>
        ))}
      </div>
      {qm.menu && <QuickMenu menu={qm.menu} onClose={qm.close} onSelect={onSelect} onEdit={onEdit} onMove={onMove} removeAction={removeAction} />}
    </>
  );
}