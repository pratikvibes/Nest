'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { fmtDur, hash } from '../core/utils';

const FALL = ['#2a2a2a', '#3d3d3d', '#525252', '#666666', '#7a7a7a', '#8f8f8f'];

/* Photos are <img>. A video becomes a real <video> only when shown full-size (the viewer); everywhere else, or with `still`, it is its poster frame.
   A video preview carries a small play + length badge in its corner (`badge`: 'md' default, 'sm' for small thumbnails, 'none' for tiny ones or big stills).
   The parent of a preview must be position: relative (all the tiles are). */
export default function PhotoImg({ photo, full = false, still = false, eager = false, className = '', alt, style, badge = 'md' }) {
  const [failed, setFailed] = useState(false);
  const isVideo = photo.kind === 'video';
  const src = full && !(isVideo && still) ? photo.src : photo.thumb || photo.src;
  useEffect(() => setFailed(false), [src]);
  // When a tile goes away (scrolled far off, or you left the page) an image that has not finished downloading is cancelled,
  // so it stops taking a slot in the browser's queue and the next page is not stuck behind it.
  const imgEl = useRef(null);
  const holdImg = (el) => { if (el) imgEl.current = el; };
  useEffect(() => () => { const el = imgEl.current; if (el && !el.complete) el.removeAttribute('src'); }, []);
  const tag = isVideo && !full && badge !== 'none'
    ? <span className={`vid-badge ${badge === 'sm' ? 'sm' : ''}`} aria-label={fmtDur(photo.duration) ? `Video, ${fmtDur(photo.duration)}` : 'Video'}><Icon name="play" size={badge === 'sm' ? 8 : 12} />{fmtDur(photo.duration)}</span>
    : null;
  if (failed && full && isVideo && !still) {
    // The browser can't play this one (often an iPhone HEVC clip). Say so and offer the file.
    return (
      <div className={`vid-fail ${className}`} style={style} role="alert">
        <p>This video can’t be played in the browser.</p>
        <a className="btn btn-primary btn-sm" href={photo.u !== undefined ? photo.src : `/api/media/${photo.id}?download=1`} download={photo.name || true}>Download it instead</a>
      </div>
    );
  }
  if (full && isVideo && !still) {
    return (
      <video src={photo.src} poster={photo.thumb || undefined} className={className} style={style} controls playsInline preload={photo.thumb ? 'none' : 'metadata'} controlsList="nodownload"
        aria-label={alt ?? (photo.caption || 'Video')} onError={() => setFailed(true)} />
    );
  }
  if (!full && isVideo && !photo.thumb) {
    // No stored preview: a plain tile with a play mark. (A real <video> element per tile would download part of every clip.)
    const a = FALL[hash(photo.id) % FALL.length];
    const b = FALL[(hash(photo.id) >> 3) % FALL.length];
    return (
      <>
        <div className={`ph-fallback vid-ph ${className}`} style={{ ...style, background: `linear-gradient(135deg, ${a}, ${b})` }} role="img" aria-label={alt ?? (photo.caption || 'Video')}>
          <Icon name="play" size={22} />
        </div>
        {tag}
      </>
    );
  }
  if (failed) {
    const a = FALL[hash(photo.id) % FALL.length];
    const b = FALL[(hash(photo.id) >> 3) % FALL.length];
    return (
      <>
        <div className={`ph-fallback ${className}`} style={{ ...style, background: `linear-gradient(135deg, ${a}, ${b})` }} role="img" aria-label={alt || photo.caption || 'Photo'} />
        {tag}
      </>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={holdImg} src={src} alt={alt ?? (photo.caption || 'Photo')} className={className} style={style}
        loading={eager ? 'eager' : 'lazy'} decoding="async" draggable="false" onError={() => setFailed(true)} />
      {tag}
      {photo.pending && <span className="ph-pending" role="status" aria-label="Saving your edit"><i /></span>}
    </>
  );
}