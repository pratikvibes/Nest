'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import { useLibrary } from '../core/store';
import { circleVars, splitCircles } from '../core/circleColors';
import { squareDataUrl } from '../core/faceEngine';
import { notify } from '../core/toast';

/* "Set as circle icon": pick any circle, the photo (centre square) becomes that circle's picture everywhere. Opened from the photo viewer, so it works from the lobby, All photos, albums, favourites... */
export default function CircleIconDialog({ photo, onClose }) {
  const { circles, actions } = useLibrary();
  const list = circles;
  const { people, other } = splitCircles(list);
  const [sel, setSel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(null);
  const requestClose = () => { if (closing) return; setClosing(true); setTimeout(onClose, 200); };
  closeRef.current = requestClose;

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const save = async () => {
    const c = list.find((x) => x.id === sel);
    if (!c || busy) return;
    setBusy(true); setErr('');
    try {
      const icon = await squareDataUrl(photo.thumb || photo.src);
      actions.updateCircle(c.id, { icon });
      notify({ key: 'circle-icon', type: 'success', title: `${c.name} icon updated` });
      requestClose();
    } catch (e) { setErr('Could not use that picture.'); setBusy(false); }
  };

  const Chip = ({ c }) => (
    <button type="button" role="radio" aria-checked={sel === c.id} className={`ci-tile ${sel === c.id ? 'on' : ''}`} onClick={() => setSel(c.id)}>
      <span className="ci-av" style={circleVars(c)}>
        {c.icon ? <img src={c.icon} alt="" draggable={false} /> : <b>{c.name.trim().slice(0, 1).toUpperCase() || '•'}</b>}
        {sel === c.id && <span className="ci-ck" aria-hidden="true"><Icon name="check" size={14} strokeWidth={3} /></span>}
      </span>
      <span className="ci-nm">{c.name}</span>
    </button>
  );

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ci-title" style={{ zIndex: 400 }}>
      <div className="lb-scrim" onClick={requestClose} />
      <div className="modal-card sm">
        <div className="modal-head">
          <h2 id="ci-title">Set as circle icon</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="modal-body">
          <div className="mv-thumbs" aria-hidden="true"><span className="mv-thumb"><PhotoImg photo={photo} badge="sm" /></span></div>
          {list.length === 0 ? <p className="hint">No circles yet. Create one first.</p> : (
            <div role="radiogroup" aria-label="Circle" style={{ display: 'grid', gap: 12 }}>
              {people.length > 0 && <div><p className="hint" style={{ margin: '0 0 6px' }}>People</p><div className="ci-grid">{people.map((c) => <Chip key={c.id} c={c} />)}</div></div>}
              {other.length > 0 && <div><p className="hint" style={{ margin: '0 0 6px' }}>Other</p><div className="ci-grid">{other.map((c) => <Chip key={c.id} c={c} />)}</div></div>}
            </div>
          )}
          {err && <small className="circ-icon-err">{err}</small>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={requestClose}>Cancel</button>
          <button type="button" className="btn btn-orange" disabled={!sel || busy} onClick={save}>{busy ? 'Saving…' : 'Set icon'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}