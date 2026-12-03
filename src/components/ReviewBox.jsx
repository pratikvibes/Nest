'use client';
import { useMemo, useState } from 'react';
import Icon from './Icon';
import { FaceCrop, PersonAvatar } from './FaceCrop';
import { plural } from '../core/utils';

const BATCH = 60; // faces shown (and decided) at a time, so you only answer for what you can see

/* "Is this person X?" for a whole group at once.
   All the faces the app thinks are one person sit in one box. Tick the ones that are NOT them, then:
     Yes     -> everything not ticked is them (the ticked ones are marked "not them" in the same step)
     No      -> only the ticked ones are not them
     Ignore  -> only the ticked ones are strangers: hidden, and faces that look the same are ignored from now on
   "Select all" ticks everything, so No / Ignore work on the whole box in one tap. */
export default function ReviewBox({ review, photoMap, actions, openViewer }) {
  const { person, items } = review;
  const [marked, setMarked] = useState(() => new Set());
  const shown = useMemo(() => items.slice(0, BATCH), [items]);
  const ids = useMemo(() => new Set(shown.map((f) => f.id)), [shown]);
  const ticked = shown.filter((f) => marked.has(f.id));
  const rest = shown.filter((f) => !marked.has(f.id));
  const allOn = shown.length > 0 && ticked.length === shown.length;

  const toggle = (id) => setMarked((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const done = () => setMarked((m) => new Set([...m].filter((id) => !ids.has(id))));

  const yes = () => {
    if (rest.length) actions.confirmFaces(rest.map((f) => f.id));
    if (ticked.length) actions.rejectFaces(ticked.map((f) => f.id));
    done();
  };
  const no = () => { if (!ticked.length) return; actions.rejectFaces(ticked.map((f) => f.id)); done(); };
  const ignore = () => { if (!ticked.length) return; actions.ignoreFaces(ticked.map((f) => f.id)); done(); };

  return (
    <article className="rv-box" aria-label={`Is this ${person.name}?`}>
      <header className="rv-head">
        <PersonAvatar className="rv-av" g={person} photoMap={photoMap} />
        <div className="rv-q">
          <strong>Is this {person.name}?</strong>
          <small>{plural(items.length, 'new photo')}{items.length > shown.length ? ` · showing ${shown.length}` : ''}</small>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMarked(allOn ? new Set() : new Set(shown.map((f) => f.id)))}>{allOn ? 'Clear' : 'Select all'}</button>
      </header>

      <p className="rv-hint">Tap the faces that are <b>not</b> {person.name}. Then press Yes for all the rest.</p>

      <div className="rv-grid">
        {shown.map((f) => {
          const ph = photoMap.get(f.p);
          const on = marked.has(f.id);
          return (
            <div key={f.id} className={`rv-tile ${on ? 'on' : ''}`}>
              <button type="button" className="rv-pick" onClick={() => toggle(f.id)} aria-pressed={on} aria-label={on ? 'Not them (ticked)' : 'Tap if this is not them'}>
                <FaceCrop photo={ph} box={f.b} />
                <span className="rv-tick" aria-hidden="true"><Icon name={on ? 'close' : 'check'} size={13} strokeWidth={3} /></span>
              </button>
              {ph && <button type="button" className="rv-open" onClick={() => openViewer([ph.id], 0)} aria-label="Open photo"><Icon name="image" size={12} strokeWidth={2.4} /></button>}
            </div>
          );
        })}
      </div>

      <footer className="rv-foot">
        <button type="button" className="btn btn-orange btn-sm" disabled={!rest.length && !ticked.length} onClick={yes}>
          <Icon name="check" size={15} strokeWidth={2.6} />
          {ticked.length ? (rest.length ? `Yes to ${rest.length}, No to ${ticked.length}` : `No to ${ticked.length}`) : `Yes to all ${rest.length}`}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!ticked.length} onClick={no}><Icon name="close" size={15} strokeWidth={2.4} />No{ticked.length ? ` (${ticked.length})` : ''}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!ticked.length} onClick={ignore}><Icon name="eyeoff" size={15} />Ignore{ticked.length ? ` (${ticked.length})` : ''}</button>
      </footer>
    </article>
  );
}
