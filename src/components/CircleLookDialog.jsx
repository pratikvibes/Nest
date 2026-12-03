'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { IconDrop, ColorPicker, KindPicker, useCircleColor } from './CircleLook';
import IconFromPhotos from './IconFromPhotos';
import { useLibrary } from '../core/store';
import { lockScroll } from '../core/scrollLock';

/* Name, image, colour and group of a circle: nothing about events.
   Edit (`circle`): Save. New (`draft`): "Next" goes on to choosing events (the other dialog) and Back there returns here with everything kept.
   `onBack` (when opened from Edit circles) returns to that list. */
export default function CircleLookDialog({ circle, draft, onBack, onNext, onEvents, onClose }) {
  const { actions } = useLibrary();
  const src = circle || draft || {};
  const creating = !circle;
  const [name, setName] = useState(src.name || '');
  const [icon, setIcon] = useState(src.icon || '');
  const [kind, setKind] = useState(src.kind === 'person' ? 'person' : 'other');
  const st = useCircleColor(src);
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 180); };

  useEffect(() => {
    const unlock = lockScroll();
    return unlock;
  }, []);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line

  const can = name.trim().length > 0;
  const apply = () => actions.updateCircle(circle.id, { name: circle.builtin ? circle.name : name.trim(), tint: st.tint, icon, color: st.color, ...(circle.builtin ? {} : { kind }) });
  const save = () => { if (!can) return; apply(); close(); };
  const next = () => { if (can) onNext({ ...src, name: name.trim(), icon, tint: st.tint, color: st.color, kind, albumIds: src.albumIds || [] }); };
  const goEvents = () => { if (can) apply(); onEvents(); }; // keep what was typed when jumping to the events step
  const primary = creating ? next : save;

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="circ-look-title">
      <div className="lb-scrim" onClick={close} />
      <div className="modal-card sm cl-card">
        <div className="modal-head">
          <div className="cl-headl">
            {onBack && <button type="button" className="icon-btn" onClick={onBack} aria-label="Back" title="Back"><Icon name="left" /></button>}
            <h2 id="circ-look-title">{creating ? 'New circle' : 'Customise circle'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="modal-body">
          <IconDrop icon={icon} setIcon={setIcon} name={name} vars={st.vars} />
          {circle && <IconFromPhotos circle={circle} onPick={setIcon} />}
          <label className="lbl">Circle name
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && primary()}
              placeholder="Trips, Friends, Family…" maxLength={24} disabled={!!circle?.builtin} autoFocus />
          </label>
          {!circle?.builtin && <KindPicker value={kind} onChange={setKind} />}
          <ColorPicker st={st} hasIcon={!!icon} />
          {!creating && onEvents && (
            <button type="button" className="cl-events" onClick={goEvents}>
              <Icon name="layers" size={16} />
              <span><strong>Choose events &amp; days</strong><small>Decide what shows in this circle</small></span>
              <Icon name="right" size={16} />
            </button>
          )}
        </div>
        <div className="modal-foot spread">
          <span className="cl-live" style={st.vars} aria-hidden="true"><i />{name.trim() || 'Preview'}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={close}>Cancel</button>
            <button type="button" className="btn btn-orange" disabled={!can} onClick={primary}>
              {creating ? <>Next<Icon name="right" size={15} strokeWidth={2.4} /></> : 'Save'}
            </button>
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
