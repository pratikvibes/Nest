'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import ImageEditor from './ImageEditor';
import { USERS } from '../core/users';
import { plural } from '../core/utils';
import { MAX_BYTES, isImage, isVideo, limitNote, uploadMany } from '../core/media';
import { SOURCE_LABEL, detectTakenAt, makeTaken, quickGuess } from '../core/photoDate';

/* The secret uploader on the login page (E x3). No account, no password:
   pick / drag & drop / paste (Ctrl+V) photos and videos, the date taken is read from each file automatically, and everything is
   sent straight to the Lobby. */
export default function GuestUploadDialog({ who, onClose }) {
  const name = USERS[who]?.name || '';
  const input = useRef(null);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(0);
  const [editId, setEditId] = useState(null); // the picture open in the editor
  const [fst, setFst] = useState([]); // per file: wait | live | done | fail
  const [fpct, setFpct] = useState([]); // per file: 0-100
  const [over, setOver] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(0);

  const requestClose = () => { if (closing || busy) return; setClosing(true); setTimeout(onClose, 200); };
  const closeRef = useRef(null);
  closeRef.current = requestClose;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), []); // eslint-disable-line

  const addFiles = (list) => {
    if (busy || done) return;
    const all = [...list].filter((f) => isImage(f) || isVideo(f));
    if (!all.length) { setError('Only photos and videos can be added.'); return; }
    const ok = all.filter((f) => f.size <= MAX_BYTES);
    setError(ok.length < all.length ? limitNote() : '');
    if (!ok.length) return;
    // each file starts with a quick guess (file name / file date), then is read for the real date taken (photo info, video info)
    const entries = ok.map((file, i) => {
      const guess = quickGuess(file);
      return { id: Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 6), file, url: URL.createObjectURL(file), ...guess, auto: guess, detecting: true, edited: false, caption: '' };
    });
    setFiles((cur) => [...cur, ...entries].slice(0, 60));
    for (const en of entries) {
      detectTakenAt(en.file).then((r) => setFiles((cur) => cur.map((f) => (f.id !== en.id ? f : { ...f, detecting: false, auto: r, ...(f.edited ? {} : r) }))));
    }
  };
  const addRef = useRef(null);
  addRef.current = addFiles;

  // Ctrl/Cmd + V anywhere while the dialog is open: copied images, screenshots or files
  useEffect(() => {
    const onPaste = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && !(e.clipboardData?.files?.length)) return;
      const pics = [...(e.clipboardData?.items || [])].filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
      if (!pics.length) return;
      e.preventDefault();
      addRef.current(pics);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const applyEdit = (id, file) => { // the edited picture replaces the chosen file, so it is the one that gets uploaded
    setFiles((cur) => cur.map((f) => { if (f.id !== id) return f; URL.revokeObjectURL(f.url); return { ...f, file, url: URL.createObjectURL(file), pictureEdited: true }; }));
    setEditId(null);
  };
  const remove = (id) => setFiles((cur) => cur.filter((f) => { if (f.id === id) URL.revokeObjectURL(f.url); return f.id !== id; }));
  const setWhen = (id, patch) => setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, ...patch, edited: true, source: 'manual' } : f)));
  const resetWhen = (id) => setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, date: f.auto.date, time: f.auto.time, source: f.auto.source, edited: false } : f)));

  const detecting = files.some((f) => f.detecting);
  const canSubmit = files.length > 0 && !busy && !detecting && !done && files.every((f) => f.date);

  const submit = async () => {
    setError('');
    setBusy(files.length);
    setFst(files.map(() => 'wait'));
    setFpct(files.map(() => 0));
    const res = await uploadMany(files.map((f) => f.file), {
      as: who,
      onState: (i, st) => setFst((c) => c.map((x, k) => (k === i ? st : x))),
      onPct: (i, p) => setFpct((c) => (c[i] === p ? c : c.map((x, k) => (k === i ? p : x)))),
    });
    const out = [];
    let lastErr = '';
    res.forEach((r, i) => {
      if (r.ok) out.push({ ...r.value, takenAt: makeTaken(files[i].date, files[i].time), caption: files[i].caption.trim() });
      else lastErr = r.error;
    });
    if (!out.length) { setBusy(0); setFst([]); setFpct([]); setError(lastErr || 'None of those files could be uploaded. Try again.'); return; }
    try {
      const res = await fetch('/api/guest-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: who, items: out }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save them. Try again.');
      setBusy(0);
      setFst([]);
      setFpct([]);
      setDone(data.count || out.length);
      setTimeout(() => { setClosing(true); setTimeout(onClose, 200); }, 2200);
    } catch (e) {
      setBusy(0);
      setFst([]);
      setFpct([]);
      setError(e.message || 'Could not save them. Try again.');
    }
  };

  const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const totalSize = files.reduce((a, f) => a + f.file.size, 0);
  const stateOf = (i) => (busy ? fst[i] || 'wait' : '');
  const finished = fst.filter((x) => x === 'done' || x === 'fail').length;
  const overall = busy && files.length ? Math.min(100, Math.round(files.reduce((a, _, i) => a + (fst[i] === 'done' || fst[i] === 'fail' ? 100 : fpct[i] || 0), 0) / files.length)) : 0;

  return (
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="gup-title"
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
      <div className="lb-scrim" onClick={requestClose} />
      <div className={`modal-card up-card up-guest ${over ? 'drag-over' : ''}`}>
        <div className="modal-head">
          <div>
            <h2 id="gup-title">Add to {name}’s lobby</h2>
            <p className="up-sub">{files.length ? `${plural(files.length, 'file')} · ${mb(totalSize)}` : 'They go straight to the lobby, with the date they were taken.'}</p>
          </div>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close" disabled={Boolean(busy)}><Icon name="close" /></button>
        </div>

        <div className="modal-body up-body up-solo">
          {done > 0 ? (
            <div className="gup-done" role="status">
              <span className="gup-done-tick"><Icon name="check" size={30} strokeWidth={3} /></span>
              <strong>{plural(done, 'file')} sent</strong>
              <span>Waiting in {name}’s lobby.</span>
            </div>
          ) : (
            <section className="up-main" aria-label="Files">
              <div className={`drop ${over ? 'over' : ''} ${files.length ? 'compact' : ''}`}>
                <Icon name="upload" size={files.length ? 24 : 30} />
                <p>
                  <strong className="drop-pc">Drag &amp; drop photos or videos here</strong>
                  <strong className="drop-m">Add photos or videos</strong>
                  <span className="drop-pc">, paste with <kbd>Ctrl</kbd> + <kbd>V</kbd>, or</span>
                </p>
                <button type="button" className="btn btn-sky btn-sm" onClick={() => input.current?.click()} disabled={Boolean(busy)}>{files.length ? 'Add more' : 'Pick from device'}</button>
                <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              </div>

              {error && <p className="gup-err" role="alert">{error}</p>}

              {files.length > 0 && (
                <>
                  <p className="hint up-hint">{detecting ? 'Reading the dates from your photos…' : 'The date taken was found from each photo or video. Change any of them if it is wrong.'}</p>
                  <ul className="up-files" aria-label="Selected photos and videos">
                    {files.map((f, i) => (
                      <li key={f.id} className={`up-file ${stateOf(i) ? `is-${stateOf(i)}` : ''}`}>
                        <span className="up-thumb">
                          {isVideo(f.file)
                            ? <video src={`${f.url}#t=0.1`} muted playsInline preload="metadata" />
                            : /* eslint-disable-next-line @next/next/no-img-element */ <img src={f.url} alt="" />}
                        {!isVideo(f.file) && <button type="button" className="up-edit" disabled={Boolean(busy)} onClick={() => setEditId(f.id)} aria-label={`Edit ${f.file.name}`}><Icon name="crop" size={14} strokeWidth={2.4} /></button>}
                        </span>
                        <span className="up-info">
                          <span className="up-name" title={f.file.name}>{f.file.name}</span>
                          <span className={`up-src ${f.source === 'exif' || f.source === 'video' || f.source === 'name' ? 'is-found' : ''}`}>
                            {stateOf(i) === 'done' ? 'Done' : stateOf(i) === 'fail' ? 'Failed' : stateOf(i) === 'live' ? `Uploading ${fpct[i] || 0}%` : stateOf(i) === 'wait' ? 'Waiting' : f.detecting ? 'Looking for the date…' : `${f.pictureEdited ? 'Edited · ' : ''}${SOURCE_LABEL[f.source]}`}
                            {!busy && f.edited && <button type="button" onClick={() => resetWhen(f.id)}>Undo</button>}
                          </span>
                        </span>
                        <span className="up-when">
                          <input className="field" type="date" value={f.date} disabled={Boolean(busy)} onChange={(e) => setWhen(f.id, { date: e.target.value })} aria-label={`Date for ${f.file.name}`} />
                          <input className="field" type="time" value={f.time} disabled={Boolean(busy)} onChange={(e) => setWhen(f.id, { time: e.target.value || '12:00' })} aria-label={`Time for ${f.file.name}`} />
                        </span>
                        <button type="button" className="up-rm" disabled={Boolean(busy)} onClick={() => remove(f.id)} aria-label={`Remove ${f.file.name}`}><Icon name="close" size={13} strokeWidth={3} /></button>
                        {stateOf(i) === 'live' && <span className="up-fbar" style={{ width: `${fpct[i] || 0}%` }} aria-hidden="true" />}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>

        {!done && (
          <div className="modal-foot up-foot">
            {busy > 0 && (
              <div className="up-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall} aria-label="Upload progress">
                <span style={{ width: `${overall}%` }} />
              </div>
            )}
            <button type="button" className="btn btn-ghost" onClick={requestClose} disabled={Boolean(busy)}>Cancel</button>
            <button type="button" className="btn btn-orange" disabled={!canSubmit} onClick={submit}>
              {busy ? `Uploading ${Math.min(files.length, finished + 1)} of ${files.length} · ${overall}%` : files.length ? `Send ${files.length} ${files.length === 1 ? 'file' : 'files'} to ${name}` : 'Send'}
            </button>
          </div>
        )}
      </div>
      {editId && (() => { const f = files.find((x) => x.id === editId); return f ? <ImageEditor source={f.file} name={f.file.name} onCancel={() => setEditId(null)} onSave={(file) => applyEdit(f.id, file)} /> : null; })()}
    </div>
  );
}