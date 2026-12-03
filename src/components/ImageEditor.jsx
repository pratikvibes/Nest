'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

/* Photo editor for phones and computers: rotate (90° steps and a fine slider), free crop (drag any corner or edge, or pick a shape) and zoom (pinch, wheel or slider).
   `source` is a File / Blob, or a URL on this site. Save hands back a new File (the edited picture at its full resolution). */

const ASPECTS = [
  { id: 'free', label: 'Free', r: 0 },
  { id: 'orig', label: 'Original', r: 0 },
  { id: '1:1', label: 'Square', r: 1 },
  { id: '4:3', label: '4:3', r: 4 / 3 },
  { id: '3:4', label: '3:4', r: 3 / 4 },
  { id: '16:9', label: '16:9', r: 16 / 9 },
  { id: '9:16', label: '9:16', r: 9 / 16 },
];
const CURSORS = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };
const MAX_OUT = 4096; // longest side of the saved picture
const MAX_PREVIEW = 1800; // the working copy used while you drag
const PAD = 14;
const MIN = 48; // smallest crop side on screen
const rad = (d) => (d * Math.PI) / 180;
const COR = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export default function ImageEditor({ source, name = 'photo.jpg', onSave, onCancel }) {
  const [img, setImg] = useState(null); // { el, w, h }
  const [error, setError] = useState('');
  const [rot90, setRot90] = useState(0);
  const [fine, setFine] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // where the picture's centre sits, from the stage centre
  const [aspect, setAspect] = useState('free');
  const [crop, setCrop] = useState(null); // { x, y, w, h } on the stage
  const [cursor, setCursor] = useState('grab');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [saving, setSaving] = useState(false);
  const root = useRef(null);
  const stage = useRef(null);
  const cv = useRef(null);
  const work = useRef(null); // downscaled copy for smooth dragging
  const mime = useRef('image/jpeg');
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  /* load the picture */
  useEffect(() => {
    let dead = false;
    let url = '';
    (async () => {
      try {
        let blob = source;
        if (typeof source === 'string') {
          const r = await fetch(source, { credentials: 'same-origin' });
          if (!r.ok) throw new Error('load');
          blob = await r.blob();
        }
        mime.current = blob.type === 'image/png' ? 'image/png' : 'image/jpeg';
        url = URL.createObjectURL(blob);
        const el = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        if (dead) return;
        const w = el.naturalWidth, h = el.naturalHeight;
        const k = Math.min(1, MAX_PREVIEW / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
        work.current = c;
        setImg({ el, w, h });
      } catch (e) { if (!dead) setError('This picture can’t be opened for editing.'); }
    })();
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [source]);

  /* keep the stage size */
  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    root.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);
  const onKeyDown = (e) => { e.nativeEvent.stopPropagation(); if (e.key === 'Escape' && !saving) onCancel(); }; // keys belong to the editor, not the viewer behind it

  const theta = rad(rot90 * 90 + fine);

  /* the biggest frame of a shape that fits the stage, centred */
  const fitRect = useCallback((aid) => {
    if (!img || !box.w || !box.h) return null;
    const mw = Math.max(MIN, box.w - PAD * 2), mh = Math.max(MIN, box.h - PAD * 2);
    const odd = rot90 % 2 !== 0;
    const orig = odd ? img.h / img.w : img.w / img.h;
    const a = aid === 'free' || aid === 'orig' ? orig : ASPECTS.find((x) => x.id === aid).r;
    let cw = mw, ch = mw / a;
    if (ch > mh) { ch = mh; cw = mh * a; }
    return { x: (box.w - cw) / 2, y: (box.h - ch) / 2, w: cw, h: ch };
  }, [img, box, rot90]);

  /* a new picture, a new size of the window or a 90° turn starts again from the full frame */
  useEffect(() => {
    const f = fitRect(aspect);
    if (!f) return;
    setCrop(f);
    setPan({ x: 0, y: 0 });
  }, [img, box.w, box.h, rot90]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseAspect = (id) => {
    setAspect(id);
    if (id === 'free') return; // free keeps whatever frame you have
    const f = fitRect(id);
    if (f) { setCrop(f); setPan({ x: 0, y: 0 }); }
  };

  /* smallest scale at which the picture still covers a frame of this size (frame centred on the picture) */
  const coverScale = useCallback((w, h, th) => {
    if (!img) return 1;
    const c = Math.cos(th), s = Math.sin(th);
    let m = 0;
    for (const [sx, sy] of COR) {
      const x = (sx * w) / 2, y = (sy * h) / 2;
      const vx = x * c + y * s, vy = -x * s + y * c;
      m = Math.max(m, (2 * Math.abs(vx)) / img.w, (2 * Math.abs(vy)) / img.h);
    }
    return m || 1;
  }, [img]);

  const fit = useMemo(() => fitRect(aspect), [fitRect, aspect]);
  const base = fit ? coverScale(fit.w, fit.h, theta) : 1;
  const scale = crop ? Math.max(base * zoom, coverScale(crop.w, crop.h, theta)) : base * zoom;

  /* the frame's corners, measured from the stage centre */
  const cornersOf = useCallback((r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => [x - box.w / 2, y - box.h / 2]), [box]);

  /* does a frame sit fully inside the picture (and inside the stage)? */
  const fits = useCallback((r, s, p, th) => {
    if (!img) return false;
    if (r.x < PAD - 0.5 || r.y < PAD - 0.5 || r.x + r.w > box.w - PAD + 0.5 || r.y + r.h > box.h - PAD + 0.5) return false;
    const c = Math.cos(th), sn = Math.sin(th);
    for (const [cx, cy] of cornersOf(r)) {
      const dx = cx - p.x, dy = cy - p.y;
      const vx = dx * c + dy * sn, vy = -dx * sn + dy * c;
      if (Math.abs(vx) > (img.w * s) / 2 + 0.5 || Math.abs(vy) > (img.h * s) / 2 + 0.5) return false;
    }
    return true;
  }, [img, box, cornersOf]);

  /* keep the picture covering the frame */
  const clampPan = useCallback((p, s, th, r) => {
    if (!img || !r) return p;
    const c = Math.cos(th), sn = Math.sin(th);
    const cs = cornersOf(r);
    let x = p.x, y = p.y;
    for (let it = 0; it < 10; it++) {
      let moved = false;
      for (const [cx, cy] of cs) {
        const dx = cx - x, dy = cy - y;
        const vx = dx * c + dy * sn, vy = -dx * sn + dy * c;
        const ex = Math.abs(vx) - (img.w * s) / 2, ey = Math.abs(vy) - (img.h * s) / 2;
        if (ex > 0.01) { x += Math.sign(vx) * ex * c; y += Math.sign(vx) * ex * sn; moved = true; }
        if (ey > 0.01) { x += Math.sign(vy) * ey * -sn; y += Math.sign(vy) * ey * c; moved = true; }
      }
      if (!moved) break;
    }
    return { x, y };
  }, [img, cornersOf]);

  useEffect(() => { if (crop) setPan((p) => { const n = clampPan(p, scale, theta, crop); return Math.abs(n.x - p.x) < 0.01 && Math.abs(n.y - p.y) < 0.01 ? p : n; }); }, [scale, theta, crop, clampPan]);

  /* draw */
  useEffect(() => {
    const c = cv.current;
    if (!c || !img || !crop || !work.current) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(box.w * dpr); c.height = Math.round(box.h * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, box.w, box.h);
    const cx = box.w / 2, cy = box.h / 2;
    const k = img.w / work.current.width;
    g.save();
    g.translate(cx + pan.x, cy + pan.y);
    g.rotate(theta);
    g.scale(scale * k, scale * k);
    g.imageSmoothingQuality = 'high';
    g.drawImage(work.current, -work.current.width / 2, -work.current.height / 2);
    g.restore();
    const { x: fx, y: fy, w: fw, h: fh } = crop;
    const cs = root.current ? getComputedStyle(root.current) : null;
    g.save();
    g.globalAlpha = 0.72;
    g.fillStyle = (cs && cs.getPropertyValue('--surface-2').trim()) || '#f0f0f0';
    g.beginPath();
    g.rect(0, 0, box.w, box.h);
    g.rect(fx, fy, fw, fh);
    g.fill('evenodd');
    g.restore();
    g.save();
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 4;
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < 3; i++) {
      g.moveTo(fx + (fw * i) / 3, fy); g.lineTo(fx + (fw * i) / 3, fy + fh);
      g.moveTo(fx, fy + (fh * i) / 3); g.lineTo(fx + fw, fy + (fh * i) / 3);
    }
    g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.strokeRect(fx, fy, fw, fh);
    g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
    const L = Math.min(24, fw / 4, fh / 4);
    g.beginPath();
    for (const [px, py, dx, dy] of [[fx, fy, 1, 1], [fx + fw, fy, -1, 1], [fx, fy + fh, 1, -1], [fx + fw, fy + fh, -1, -1]]) {
      g.moveTo(px + dx * L, py); g.lineTo(px, py); g.lineTo(px, py + dy * L);
    }
    const E = Math.min(15, fw / 7, fh / 7); // the middle grips of each side
    g.moveTo(fx + fw / 2 - E, fy); g.lineTo(fx + fw / 2 + E, fy);
    g.moveTo(fx + fw / 2 - E, fy + fh); g.lineTo(fx + fw / 2 + E, fy + fh);
    g.moveTo(fx, fy + fh / 2 - E); g.lineTo(fx, fy + fh / 2 + E);
    g.moveTo(fx + fw, fy + fh / 2 - E); g.lineTo(fx + fw, fy + fh / 2 + E);
    g.stroke();
    g.restore();
  }, [img, crop, box, pan, scale, theta]);

  /* which handle (if any) is under the pointer */
  const hitHandle = (px, py, touch) => {
    if (!crop) return '';
    const T = Math.min(touch ? 26 : 12, crop.w / 3, crop.h / 3);
    const x0 = crop.x, x1 = crop.x + crop.w, y0 = crop.y, y1 = crop.y + crop.h;
    if (px < x0 - T || px > x1 + T || py < y0 - T || py > y1 + T) return '';
    const near = (a, b) => Math.abs(a - b) <= T;
    const v = near(py, y0) ? 'n' : near(py, y1) ? 's' : '';
    const h = near(px, x0) ? 'w' : near(px, x1) ? 'e' : '';
    return v + h;
  };

  /* new frame while a handle is dragged (a locked shape keeps its ratio) */
  const resized = (r0, h, dx, dy, lock) => {
    let L = r0.x, T = r0.y, R = r0.x + r0.w, B = r0.y + r0.h;
    const a = r0.w / r0.h;
    if (h.includes('w')) L += dx;
    if (h.includes('e')) R += dx;
    if (h.includes('n')) T += dy;
    if (h.includes('s')) B += dy;
    if (R - L < MIN) { if (h.includes('w')) L = R - MIN; else R = L + MIN; }
    if (B - T < MIN) { if (h.includes('n')) T = B - MIN; else B = T + MIN; }
    if (lock) {
      let w = R - L, hh = B - T;
      if (h.length === 2) {
        if (Math.abs(dx) >= Math.abs(dy) * a) hh = w / a; else w = hh * a;
        if (h.includes('w')) L = R - w; else R = L + w;
        if (h.includes('n')) T = B - hh; else B = T + hh;
      } else if (h === 'n' || h === 's') { w = hh * a; const m = (L + R) / 2; L = m - w / 2; R = m + w / 2; }
      else { hh = w / a; const m = (T + B) / 2; T = m - hh / 2; B = m + hh / 2; }
    }
    return { x: L, y: T, w: R - L, h: B - T };
  };

  /* drag handles to crop, drag inside to move the picture, pinch / wheel to zoom */
  const setZoomClamped = (z) => setZoom(Math.min(4, Math.max(1, z)));
  const dist = () => { const [a, b] = [...pointers.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const local = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { gesture.current = { d: dist(), z: zoom }; return; }
    const pt = local(e);
    const h = hitHandle(pt.x, pt.y, e.pointerType !== 'mouse');
    if (h) { gesture.current = { mode: 'crop', h, r0: crop, x: e.clientX, y: e.clientY, lock: aspect !== 'free' }; setCursor(CURSORS[h]); }
    else { gesture.current = { mode: 'pan', x: e.clientX, y: e.clientY, p: pan }; setCursor('grabbing'); }
  };
  const onMove = (e) => {
    const gs = gesture.current;
    if (!pointers.current.has(e.pointerId) || !gs) { // just hovering: show what a drag would do
      const pt = local(e);
      const h = hitHandle(pt.x, pt.y, false);
      setCursor(h ? CURSORS[h] : 'grab');
      return;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && gs.d) { setZoomClamped(gs.z * (dist() / gs.d)); return; }
    if (gs.mode === 'pan') setPan(clampPan({ x: gs.p.x + e.clientX - gs.x, y: gs.p.y + e.clientY - gs.y }, scale, theta, crop));
    else if (gs.mode === 'crop') {
      const dx = e.clientX - gs.x, dy = e.clientY - gs.y;
      const want = resized(gs.r0, gs.h, dx, dy, gs.lock);
      if (fits(want, scale, pan, theta)) { setCrop(want); return; }
      let lo = 0, hi = 1; // as far as it can go while still inside the picture
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (fits(resized(gs.r0, gs.h, dx * mid, dy * mid, gs.lock), scale, pan, theta)) lo = mid; else hi = mid;
      }
      const ok = resized(gs.r0, gs.h, dx * lo, dy * lo, gs.lock);
      if (fits(ok, scale, pan, theta)) setCrop(ok);
    }
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    const rest = [...pointers.current.values()][0];
    gesture.current = rest ? { mode: 'pan', x: rest.x, y: rest.y, p: pan } : null;
    if (!rest) { const pt = local(e); const h = hitHandle(pt.x, pt.y, false); setCursor(h ? CURSORS[h] : 'grab'); }
  };
  const wheelRef = useRef(null);
  wheelRef.current = (e) => { e.preventDefault(); setZoomClamped(zoom * Math.exp(-e.deltaY * 0.0015)); };
  useEffect(() => {
    const c = cv.current;
    if (!c) return undefined;
    const h = (e) => wheelRef.current(e);
    c.addEventListener('wheel', h, { passive: false });
    return () => c.removeEventListener('wheel', h);
  }, []);

  const turn = (d) => { setRot90((r) => (r + d + 4) % 4); };
  const reset = () => { setRot90(0); setFine(0); setZoom(1); setAspect('free'); const f = fitRect('free'); if (f) setCrop(f); setPan({ x: 0, y: 0 }); };
  const full = fitRect('orig');
  const cropMoved = Boolean(crop && full && (Math.abs(crop.x - full.x) > 1 || Math.abs(crop.y - full.y) > 1 || Math.abs(crop.w - full.w) > 1 || Math.abs(crop.h - full.h) > 1));
  const dirty = rot90 !== 0 || fine !== 0 || zoom > 1.001 || cropMoved || Math.abs(pan.x) + Math.abs(pan.y) > 0.5;

  const save = async () => {
    if (!img || !crop || saving || !dirty) return;
    setSaving(true);
    try {
      let k = 1 / scale; // one source pixel = one saved pixel
      const longest = Math.max(crop.w, crop.h) * k;
      if (longest > MAX_OUT) k *= MAX_OUT / longest;
      const w = Math.max(1, Math.round(crop.w * k)), h = Math.max(1, Math.round(crop.h * k));
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      const g = out.getContext('2d');
      g.imageSmoothingQuality = 'high';
      const offX = box.w / 2 + pan.x - (crop.x + crop.w / 2); // picture centre, from the frame centre
      const offY = box.h / 2 + pan.y - (crop.y + crop.h / 2);
      g.translate(w / 2 + offX * k, h / 2 + offY * k);
      g.rotate(theta);
      g.scale(scale * k, scale * k);
      g.drawImage(img.el, -img.w / 2, -img.h / 2);
      const type = mime.current;
      const blob = await new Promise((res) => out.toBlob(res, type, 0.92));
      if (!blob) throw new Error('encode');
      const base0 = String(name).replace(/\.[^.]+$/, '') || 'photo';
      const file = new File([blob], `${base0}.${type === 'image/png' ? 'png' : 'jpg'}`, { type, lastModified: Date.now() });
      await onSave(file, { w, h }); // may upload; the caller closes the editor when done
    } catch (e) {
      setError(e?.message || 'Could not save the edit. Try again.');
      setSaving(false);
    }
  };

  const ready = Boolean(img && crop);
  return createPortal(
    <div className="modal ie" role="dialog" aria-modal="true" aria-labelledby="ie-title" ref={root} tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="lb-scrim" onClick={() => !saving && onCancel()} />
      <div className="modal-card ie-card">
        <div className="modal-head">
          <h2 id="ie-title">Edit photo</h2>
          <button type="button" className="icon-btn" onClick={onCancel} disabled={saving} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="ie-body">
          <div className="ie-stage" ref={stage}>
            {!ready && !error && <p className="ie-msg">Opening…</p>}
            {error && <p className="ie-msg">{error}</p>}
            <canvas ref={cv} style={{ width: box.w, height: box.h, cursor, visibility: ready ? 'visible' : 'hidden' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
          </div>
          <div className="ie-panel">
            <div className="ie-group">
              <span className="lbl-t">Rotate</span>
              <div className="ie-row">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => turn(-1)} disabled={!ready}><Icon name="rotl" size={16} />Left</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => turn(1)} disabled={!ready}><Icon name="rotr" size={16} />Right</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={reset} disabled={!ready || !dirty}><Icon name="refresh" size={16} />Reset</button>
              </div>
            </div>
            <label className="ie-slide"><span className="lbl-t">Zoom</span>
              <input type="range" min="1" max="4" step="0.01" value={zoom} disabled={!ready} onChange={(e) => setZoomClamped(Number(e.target.value))} aria-label="Zoom" />
              <output>{Math.round(zoom * 100)}%</output>
            </label>
            <label className="ie-slide"><span className="lbl-t">Straighten</span>
              <input type="range" min="-45" max="45" step="0.5" value={fine} disabled={!ready} onChange={(e) => setFine(Number(e.target.value))} aria-label="Straighten" />
              <output>{fine > 0 ? '+' : ''}{fine}°</output>
            </label>
            <div className="ie-group">
              <span className="lbl-t">Crop shape</span>
              <div className="ie-aspects" role="radiogroup" aria-label="Crop shape">
                {ASPECTS.map((a) => (
                  <button key={a.id} type="button" role="radio" aria-checked={aspect === a.id} className={`dest-opt ie-chip ${aspect === a.id ? 'on' : ''}`} disabled={!ready} onClick={() => chooseAspect(a.id)}>
                    {a.id === 'free' && <Icon name="crop" size={15} />}{a.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="hint ie-hint">Drag the corners or edges to crop. Drag inside to move the photo. Pinch or scroll to zoom.</p>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>Cancel</button>
          <button type="button" className="btn btn-orange" onClick={save} disabled={!ready || !dirty || saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}