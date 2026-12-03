'use client';
import { useState } from 'react';
import { cropRect } from '../core/faceMath.mjs';

/* One face cut out of its photo (the photo's own preview, moved and zoomed with CSS: nothing extra is stored). */
export function FaceCrop({ photo, box, className = '' }) {
  const [dim, setDim] = useState(null);
  if (!photo || !box) return <span className={`fc ${className}`} aria-hidden="true" />;
  const W = dim?.w || photo.w || 1; const H = dim?.h || photo.h || 1;
  const r = cropRect(box, W, H);
  return (
    <span className={`fc ${className}`} aria-hidden="true">
      <img src={photo.thumb || photo.src} alt="" draggable={false} loading="lazy"
        onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (w && h && (w !== W || h !== H)) setDim({ w, h }); }}
        style={{ width: `${(W / r.side) * 100}%`, left: `${(-r.x / r.side) * 100}%`, top: `${(-r.y / r.side) * 100}%` }} />
    </span>
  );
}

/* A person's picture: the circle's own image when it has one (so the Circles page, the Timeline and every other page agree),
   otherwise the best face. */
export function PersonAvatar({ g, photoMap, className = '' }) {
  if (g?.circle?.icon) {
    return <span className={`fc has-icon ${className}`} aria-hidden="true"><img src={g.circle.icon} alt="" draggable={false} /></span>;
  }
  return <FaceCrop className={className} photo={photoMap.get(g?.cover?.p)} box={g?.cover?.b} />;
}
