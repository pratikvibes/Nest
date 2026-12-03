'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { circleVars } from '../core/circleColors';
import { splitCircles } from '../core/circleColors';
import { plural } from '../core/utils';

/* Popup that lists every circle: tap the pencil to change its name / image / colour, "Events" to choose what is in it, the bin to delete it. */
export default function ManageCircles({ circles, countOf, unit = 'post', onLook, onEvents, onZip, onNew, onDelete, onClose }) {
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 180); };
  const { people, other } = splitCircles(circles);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }); // eslint-disable-line

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="circ-man-title">
      <div className="lb-scrim" onClick={close} />
      <div className="modal-card sm cm-card">
        <div className="modal-head">
          <div>
            <h2 id="circ-man-title">Edit circles</h2>
            <p className="cm-sub">{plural(circles.length, 'circle')} · tap one to change its name, image or colour</p>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="modal-body">
          {[['People', 'people'], ['Other', 'other']].map(([label, key]) => {
            const list = key === 'people' ? people : other;
            return (
              <section key={key} className="cm-grp">
                <h3 className="cm-grp-h"><span>{label}</span><em>{list.length}</em></h3>
                <ul className="cm-list">
                  {list.map((c) => (
                    <li key={c.id} className="cm-row" style={circleVars(c)}>
                      <button type="button" className="cm-avabtn" onClick={() => onLook(c)} aria-label={`Customise ${c.name}`} title="Change name, image & colour">
                        <span className={`cm-ava ${c.icon ? 'has-img' : ''}`} aria-hidden="true">
                          {c.icon ? <img src={c.icon} alt="" draggable={false} /> : (c.name.trim().slice(0, 1).toUpperCase() || '•')}
                        </span>
                      </button>
                      <div className="cm-right">
                        <button type="button" className="cm-main" onClick={() => onLook(c)} aria-label={`Customise ${c.name}`} title="Change name, image & colour">
                          <span className="cm-info">
                            <strong>{c.name}</strong>
                            <small>{plural(countOf(c), unit)}</small>
                          </span>
                        </button>
                        <span className="cm-acts">
                          <button type="button" className="cm-btn" onClick={() => onLook(c)} aria-label={`Edit ${c.name}`} title="Edit name, image & colour"><Icon name="edit" size={15} /></button>
                          <button type="button" className="cm-btn" onClick={() => onEvents(c)} aria-label={`Choose events for ${c.name}`} title="Choose events & days"><Icon name="layers" size={15} /></button>
                          <button type="button" className="cm-btn" onClick={() => onZip(c)} aria-label={`Download ${c.name} as zip`} title="Download this circle as a zip"><Icon name="zip" size={15} /></button>
                          {!c.builtin && <button type="button" className="cm-btn del" onClick={() => onDelete(c)} aria-label={`Delete ${c.name}`} title="Delete circle"><Icon name="trash" size={15} /></button>}
                        </span>
                      </div>
                    </li>
                  ))}
                  {list.length === 0 && <li className="cm-empty">{key === 'people' ? 'No people yet. Set a circle’s group to People.' : 'No other circles yet.'}</li>}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="modal-foot spread">
          <span className="hint" style={{ margin: 0 }}>Deleting a circle never deletes photos.</span>
          <button type="button" className="btn btn-orange" onClick={onNew}><Icon name="plus" size={15} strokeWidth={2.6} />New circle</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
