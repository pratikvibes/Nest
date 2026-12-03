'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { CIRCLE_COLORS, circleVars, randomLook } from '../core/circleColors';
import { resizeImage } from '../core/profiles';

const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

/* Colour state for a circle: a preset (`tint`), or a custom solid / two-colour gradient. `random()` rolls any of them. */
export function useCircleColor(circle) {
  const init = (circle?.color || '').split(',');
  const [tint, setTint] = useState(circle?.tint ?? 0);
  const [customOn, setCustomOn] = useState(!!circle?.color);
  const [ca, setCa] = useState(init[0] || '#6366f1');
  const [cb, setCb] = useState(init[1] || '#ec4899');
  const [cgrad, setCgrad] = useState(init.length > 1);
  const [spin, setSpin] = useState(0);
  const color = customOn ? (cgrad ? `${ca},${cb}` : ca) : '';
  const vars = circleVars({ tint, color });
  const random = () => {
    const l = randomLook();
    setSpin((n) => n + 1);
    if (l.mode === 'preset') { setTint(l.tint); setCustomOn(false); return; }
    setCustomOn(true); setCa(l.a);
    if (l.mode === 'gradient') { setCb(l.b); setCgrad(true); } else setCgrad(false);
  };
  return { tint, setTint, customOn, setCustomOn, ca, setCa, cb, setCb, cgrad, setCgrad, color, vars, random, spin };
}

export function ColorPicker({ st, hasIcon }) {
  return (
    <div className="lbl cl-colors">
      <span className="cl-colors-head">
        <span>Colour {hasIcon ? <small className="circ-ring-note">· used as the image’s border</small> : null}</span>
        <button type="button" className="cl-random" onClick={st.random} title="Pick a random colour">
          <Icon name="refresh" size={14} strokeWidth={2.3} className="cl-dice" key={st.spin} />Random
        </button>
      </span>
      <div className="circ-colors">
        {CIRCLE_COLORS.map((c, i) => (
          <button key={i} type="button" className={!st.customOn && st.tint === i ? 'on' : ''} style={circleVars({ tint: i })} onClick={() => { st.setTint(i); st.setCustomOn(false); }} aria-label={`Colour ${i + 1}`} aria-pressed={!st.customOn && st.tint === i} />
        ))}
        <button type="button" className={`circ-custom ${st.customOn ? 'on' : ''}`} style={st.customOn ? circleVars({ color: st.color }) : undefined} onClick={() => st.setCustomOn(true)} aria-label="Custom colour or gradient" aria-pressed={st.customOn} title="Custom colour / gradient"><Icon name="plus" size={13} strokeWidth={3} /></button>
      </div>
      {st.customOn && (
        <div className="circ-custom-panel">
          <input type="color" value={st.ca} onChange={(e) => st.setCa(e.target.value)} aria-label="First colour" />
          {st.cgrad && <input type="color" value={st.cb} onChange={(e) => st.setCb(e.target.value)} aria-label="Second colour" />}
          <label className="circ-grad-toggle"><input type="checkbox" checked={st.cgrad} onChange={(e) => st.setCgrad(e.target.checked)} /> Gradient</label>
          <span className="circ-custom-prev" style={{ background: st.vars['--g'] }} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

/* Circle image: click to choose, drag & drop onto the dialog, or paste with Ctrl/Cmd + V.
   While this is mounted it takes image drops and pastes itself (in the capture phase), so the page-wide "Add memories" handler stays out of the way. */
export function IconDrop({ icon, setIcon, name, vars }) {
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const depth = useRef(0);

  const take = async (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) { setErr('Please use an image file (JPG, PNG, WebP…).'); return; }
    setBusy(true);
    try { setIcon(await resizeImage(file, 160)); setErr(''); }
    catch (e) { setErr('Could not read that image. Try a JPG or PNG.'); }
    setBusy(false);
  };

  useEffect(() => {
    const onEnter = (e) => { if (!hasFiles(e)) return; e.stopPropagation(); depth.current += 1; setOver(true); };
    const onLeave = (e) => { if (!hasFiles(e)) return; e.stopPropagation(); depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const onOver = (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); e.stopPropagation();
      depth.current = 0; setOver(false);
      take([...e.dataTransfer.files].find((f) => f.type.startsWith('image/')) || e.dataTransfer.files[0]);
    };
    const onPaste = (e) => {
      const it = [...(e.clipboardData?.items || [])].find((x) => x.kind === 'file' && x.type.startsWith('image/'));
      if (!it) return; // plain text pastes (the name field) are left alone
      e.preventDefault(); e.stopPropagation();
      take(it.getAsFile());
    };
    const o = { capture: true };
    window.addEventListener('dragenter', onEnter, o);
    window.addEventListener('dragleave', onLeave, o);
    window.addEventListener('dragover', onOver, o);
    window.addEventListener('drop', onDrop, o);
    window.addEventListener('paste', onPaste, o);
    return () => {
      window.removeEventListener('dragenter', onEnter, o);
      window.removeEventListener('dragleave', onLeave, o);
      window.removeEventListener('dragover', onOver, o);
      window.removeEventListener('drop', onDrop, o);
      window.removeEventListener('paste', onPaste, o);
    };
  }); // eslint-disable-line

  const pick = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; take(f); };
  return (
    <div className={`ild ${over ? 'over' : ''} ${busy ? 'busy' : ''}`}>
      <div className="ild-zone" role="button" tabIndex={0} aria-label="Circle image: click, drop or paste an image"
        onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}>
        <span className={`ild-prev ${icon ? 'has-img' : ''}`} style={vars} aria-hidden="true">
          {icon ? <img src={icon} alt="" draggable={false} /> : (name.trim().slice(0, 1).toUpperCase() || <Icon name="image" size={26} />)}
        </span>
        <span className="ild-text">
          <strong>{over ? 'Drop it here' : icon ? 'Change image' : 'Add an image'}</strong>
          <small>Click, drag &amp; drop, or paste with <kbd>Ctrl</kbd> + <kbd>V</kbd></small>
        </span>
        <Icon name="upload" size={18} className="ild-up" />
        <input ref={input} type="file" accept="image/*" onChange={pick} hidden />
      </div>
      {icon && <button type="button" className="btn btn-ghost btn-sm ild-rm" onClick={() => setIcon('')}>Remove image</button>}
      {err && <small className="circ-icon-err">{err}</small>}
    </div>
  );
}

/* Which part of the circles panel the circle lives in. */
export function KindPicker({ value, onChange }) {
  return (
    <div className="lbl cl-kind">Group
      <div className="seg cl-kind-seg" role="group" aria-label="Group">
        <button type="button" className={value === 'person' ? 'on' : ''} onClick={() => onChange('person')}><Icon name="user" size={14} />People</button>
        <button type="button" className={value !== 'person' ? 'on' : ''} onClick={() => onChange('other')}><Icon name="layers" size={14} />Other</button>
      </div>
    </div>
  );
}