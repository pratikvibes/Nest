'use client';
import { useMemo, useState } from 'react';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { FaceCrop } from './FaceCrop';
import { useLibrary } from '../core/store';
import { useFaces } from '../core/faces';
import { cropFaceDataUrl, squareDataUrl } from '../core/faceEngine';

/* "Pick from this circle's photos" for the circle image: the person's faces come first (the default), then every photo in the circle. */
export default function IconFromPhotos({ circle, onPick, defaultOpen = false }) {
  const lib = useLibrary();
  const faces = useFaces();
  const [open, setOpen] = useState(defaultOpen);
  const group = useMemo(() => [...faces.byPerson.values()].find((g) => g.circle?.id === circle.id && g.faces.length) || null, [faces.byPerson, circle.id]);
  const [tab, setTab] = useState(group ? 'faces' : 'photos');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const photos = useMemo(() => lib.photos
    .filter((p) => lib.photoCircles.get(p.id)?.has(circle.id))
    .sort((a, b) => String(b.takenAt).localeCompare(String(a.takenAt)))
    .slice(0, 90), [lib.photos, lib.photoCircles, circle.id]);
  const faceList = useMemo(() => (group ? [...group.faces].sort((a, b) => b.b[2] * b.b[3] - a.b[2] * a.b[3]).slice(0, 60) : []), [group]);
  if (!photos.length && !faceList.length) return null;

  const useFace = async (f) => {
    const ph = lib.photoMap.get(f.p);
    if (!ph || busy) return;
    setBusy(f.id); setErr('');
    try { onPick(await cropFaceDataUrl(ph.thumb || ph.src, f.b)); } catch (e) { setErr('Could not use that picture.'); }
    setBusy('');
  };
  const usePhoto = async (p) => {
    if (busy) return;
    setBusy(p.id); setErr('');
    try { onPick(await squareDataUrl(p.thumb || p.src)); } catch (e) { setErr('Could not use that picture.'); }
    setBusy('');
  };

  return (
    <div className="ifp">
      <button type="button" className="ifp-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="image" size={16} /><span>Choose from this circle’s pictures</span><Icon name="down" size={15} className={open ? 'ifp-up' : ''} />
      </button>
      {open && (
        <div className="ifp-panel">
          {faceList.length > 0 && photos.length > 0 && (
            <div className="seg ifp-seg" role="group" aria-label="Pictures">
              <button type="button" className={tab === 'faces' ? 'on' : ''} onClick={() => setTab('faces')}><Icon name="user" size={14} />Faces</button>
              <button type="button" className={tab === 'photos' ? 'on' : ''} onClick={() => setTab('photos')}><Icon name="image" size={14} />Photos</button>
            </div>
          )}
          {(tab === 'faces' && faceList.length > 0) ? (
            <div className="ifp-grid ifp-faces">
              {faceList.map((f, i) => (
                <button key={f.id} type="button" className="ifp-it" disabled={!!busy} onClick={() => useFace(f)} aria-label={i === 0 ? 'Use the best face' : 'Use this face'}>
                  <FaceCrop photo={lib.photoMap.get(f.p)} box={f.b} />
                  {i === 0 && <em>Default</em>}
                </button>
              ))}
            </div>
          ) : (
            <div className="ifp-grid ifp-photos">
              {photos.map((p) => (
                <button key={p.id} type="button" className="ifp-it ifp-ph" disabled={!!busy} onClick={() => usePhoto(p)} aria-label="Use this photo"><PhotoImg photo={p} badge="sm" /></button>
              ))}
            </div>
          )}
          <p className="hint ifp-note">Tap one. It becomes the circle image everywhere, then press Save.</p>
          {err && <small className="circ-icon-err">{err}</small>}
        </div>
      )}
    </div>
  );
}
