'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import PersonMenu from './PersonMenu';
import PhotoGrid from './PhotoGrid';
import CircleLookDialog from './CircleLookDialog';
import { CircleAvatar } from './CirclePicker';
import IconFromPhotos from './IconFromPhotos';
import PersonSkeleton from './skeletons/PersonSkeleton';
import SelBar from './SelBar';
import PhotoEditDialog from './PhotoEditDialog';
import MoveDialog from './MoveDialog';
import { CopyButton, DownloadButton, FavSelButton, ZipButton } from './PhotoActions';
import { NestIllustration } from './Illustrations';
import { FaceCrop, PersonAvatar } from './FaceCrop';
import { useLibrary } from '../core/store';
import { useFaces } from '../core/faces';
import { useUI } from '../core/ui';
import { useSession } from '../core/session';
import { ownerOf } from '../core/users';
import { notify } from '../core/toast';
import { confirmDeletePhotos, confirmDialog } from '../core/confirm';
import { useRangeSelect } from '../core/useRangeSelect';
import { useSelectAll } from '../core/useSelectAll';
import { circleVars, isPerson } from '../core/circleColors';
import { plural } from '../core/utils';

/* A person (a group of faces) or a plain circle, as a full page: the pictures shown whole (like an album, a little smaller),
   and everything you can do to fix it. `pid`: the person.  `circleId`: a circle with no face group (just shows its pictures). */
export default function PersonPage({ pid, circleId }) {
  const router = useRouter();
  const lib = useLibrary();
  const { photos: all, photoMap, photoCircles, circles, ready } = lib;
  const faces = useFaces();
  const { openViewer } = useUI();
  const group = pid ? faces.byPerson.get(pid) : null;
  const circle = group ? group.circle : circles.find((c) => c.id === circleId) || null;
  const named = Boolean(circle);
  const actions = faces.actions;

  const [name, setName] = useState(group && !group.circle ? group.name || '' : '');
  const [mode, setMode] = useState(''); // '' | 'merge' | 'cover' | 'look'
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState('');
  const me = useSession();
  const editable = (p) => me?.role === 'admin' || ownerOf(p) === me?.id; // shared-with-you items are view-only
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [editor, setEditor] = useState(null);
  const [mover, setMover] = useState(null);

  const shown = useMemo(() => {
    let list = [];
    if (circle) list = all.filter((p) => photoCircles.get(p.id)?.has(circle.id));
    else if (group) list = [...group.photoIds].map((id) => photoMap.get(id)).filter(Boolean);
    return list.sort((a, b) => String(b.takenAt).localeCompare(String(a.takenAt)));
  }, [all, photoCircles, photoMap, circle, group]);
  const faceByPhoto = useMemo(() => {
    const m = new Map();
    for (const f of group?.faces || []) m.set(f.p, f);
    return m;
  }, [group]);
  const others = useMemo(() => [...faces.named, ...faces.unnamed].filter((g) => g.id !== pid), [faces.named, faces.unnamed, pid]);
  const linkable = useMemo(() => circles.filter((c) => !(group && group.circle && c.id === group.circle.id)), [circles, group]);

  const ids = useMemo(() => shown.map((p) => p.id), [shown]);
  const range = useRangeSelect({ order: ids, sel, setSel }); // Shift-click selects everything between two photos
  const stop = () => { setSelecting(false); setSel(new Set()); range.forget(); };
  const chosen = useMemo(() => shown.filter((p) => sel.has(p.id)), [shown, sel]);
  const chosenMine = chosen.filter(editable);
  /* Ctrl+A: select every photo on this page */
  useSelectAll({ selecting, onEscape: stop, onSelectAll: () => { if (!shown.length) return; setSelecting(true); setSel(new Set(shown.map((p) => p.id))); } });

  /* opened from the hold / right-click menu on the Circles page (?do=rename | cover | look | merge): start that action straight away */
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !ready || (pid && !faces.loaded) || (!group && !circle)) return;
    asked.current = true;
    let what = '';
    try { what = new URLSearchParams(window.location.search).get('do') || ''; if (what) window.history.replaceState(null, '', window.location.pathname); } catch (e) { /* ignore */ }
    if (!group || !what) return;
    if (what === 'rename' && circle && !circle.builtin) { setDraft(circle.name); setRenaming(true); }
    else if (what === 'cover') setMode('cover');
    else if (what === 'look' && circle) setMode('look');
    else if (what === 'merge' && others.length) setMode('merge');
  }, [ready, faces.loaded, group, circle, pid, others.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || (pid && !faces.loaded)) return <PersonSkeleton />;
  if (!group && !circle) {
    return (
      <div className="empty-page">
        <NestIllustration className="empty-art" />
        <h1>We couldn’t find that person</h1>
        <p>They may have been merged, hidden or removed.</p>
        <Link href="/circles" className="btn btn-primary">Go to circles</Link>
      </div>
    );
  }

  const saveName = async () => {
    const t = name.trim();
    if (!t || busy || !group) return;
    setBusy(true);
    try {
      const same = circles.find((c) => c.name.trim().toLowerCase() === t.toLowerCase());
      if (same) await actions.linkPerson(group.id, same.id); // that circle already exists: the person joins it
      else await actions.namePerson(group.id, t);
    } finally { setBusy(false); }
  };
  const doMerge = async (target) => { if (!group || busy) return; setBusy(true); try { await actions.mergePeople(group.id, target.id); router.replace(`/circles/p/${encodeURIComponent(target.id)}`); } finally { setBusy(false); setMode(''); } };
  const doLink = async (c) => { if (!group || busy) return; setBusy(true); try { await actions.linkPerson(group.id, c.id); } finally { setBusy(false); } };
  const cover = group?.cover || null;

  /* Bulk remove. A person: the selected faces are "not this person". A plain circle: the selected photos leave the circle
     (photos that are in it only because their whole event is in it stay: take that event out of the circle instead). */
  const removeLabel = group ? 'Not this person' : 'Remove from circle';
  const removeSelected = async () => {
    if (!chosen.length) return;
    if (group) {
      const set = new Set(chosen.map((p) => p.id));
      const fids = group.faces.filter((f) => set.has(f.p)).map((f) => f.id);
      if (!fids.length) return;
      if (!(await confirmDialog({ title: `Mark ${plural(chosen.length, 'photo')} as not ${named ? circle.name : 'this person'}?`, text: 'They will leave this page. The photos stay in your library.', confirmLabel: 'Mark as not them', icon: 'user' }))) return;
      actions.rejectFaces(fids);
      stop();
      return;
    }
    const direct = chosenMine.filter((p) => (p.circleIds || []).includes(circle.id));
    const viaEvent = chosen.length - direct.length;
    if (!direct.length) {
      notify({ key: 'rm-circle', type: 'info', title: 'Nothing removed', text: viaEvent ? 'These photos are in this circle through their event (or are view-only). Take the event out of the circle instead.' : 'Nothing selected.' });
      return;
    }
    if (!(await confirmDialog({ title: `Remove ${plural(direct.length, 'photo')} from ${circle.name}?`, text: 'The photos stay in your library.', confirmLabel: 'Remove', danger: true, icon: 'close' }))) return;
    lib.actions.setPhotoCircles(direct.map((p) => p.id), [], [circle.id]);
    if (viaEvent > 0) notify({ key: 'rm-circle', type: 'info', title: 'Some stayed', text: `${plural(viaEvent, 'photo')} ${viaEvent === 1 ? 'is' : 'are'} in this circle through an event, so ${viaEvent === 1 ? 'it' : 'they'} stayed.` });
    stop();
  };

  return (
    <div className="album pp-page">
      <div className="album-top">
        <Link href="/circles" className="back"><Icon name="left" size={16} strokeWidth={2.4} />Circles</Link>
      </div>

      <header className="pp-head">
        {group ? <PersonAvatar className="pd-av pp-av" g={group} photoMap={photoMap} /> : <span className="pd-av pd-av-c pp-av" style={circleVars(circle)}>{circle.icon ? <img src={circle.icon} alt="" /> : <i />}</span>}
        <div className="pp-info">
          {renaming && named
            ? <input className="field pd-rename" autoFocus value={draft} maxLength={24} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { actions.renamePerson(group.id, draft); setRenaming(false); } if (e.key === 'Escape') { e.stopPropagation(); setRenaming(false); } }}
                onBlur={() => setRenaming(false)} aria-label="Name" />
            : <h1>{named ? circle.name : 'Who is this?'}</h1>}
          <p className="hint">{plural(shown.length, 'photo')}{group && named && group.suggest.length ? ` · ${group.suggest.length} to confirm` : ''}</p>
        </div>
        {group && <PersonMenu items={[
          { label: 'Rename', icon: 'edit', hidden: !named, disabled: circle?.builtin, onClick: () => { setDraft(circle.name); setRenaming(true); } },
          { label: 'Change picture', icon: 'user', onClick: () => setMode(mode === 'cover' ? '' : 'cover') },
          { label: 'Colour & image', icon: 'sparkle', hidden: !named, onClick: () => setMode('look') },
          { label: 'Same as…', icon: 'layers', hidden: !others.length, onClick: () => setMode(mode === 'merge' ? '' : 'merge') },
          { label: 'Hide', icon: 'eyeoff', onClick: () => { actions.hidePerson(group.id, true); router.push('/circles'); } },
        ]} />}
      </header>

      {group && !named && (
        <section className="pd-name pp-block">
          <label className="lbl">Name this person
            <input className="field" value={name} maxLength={24} placeholder="Type a name…" autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveName()} />
          </label>
          <button type="button" className="btn btn-orange" disabled={!name.trim() || busy} onClick={saveName}>{busy ? 'Saving…' : 'Make a circle'}</button>
          {linkable.length > 0 && (
            <div className="pd-link">
              <p className="hint">Or this is someone who already has a circle:</p>
              <div className="pd-chips">
                {[...linkable.filter(isPerson), ...linkable.filter((c) => !isPerson(c))].map((c) => (
                  <button key={c.id} type="button" className="cf-chip" disabled={busy} onClick={() => doLink(c)}><CircleAvatar c={c} /><span className="cf-nm">{c.name}</span></button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}


      {group && mode === 'cover' && named && !circle.builtin && (
        <section className="pd-panel pp-block">
          <IconFromPhotos circle={circle} defaultOpen onPick={(icon) => { lib.actions.updateCircle(circle.id, { icon }); setMode(''); }} />
        </section>
      )}

      {group && mode === 'cover' && !(named && !circle.builtin) && (
        <section className="pd-panel pp-block">
          <p className="hint">Pick the face to use as the picture{named ? ' of this circle' : ''}.</p>
          <div className="pd-faces">
            {group.faces.slice(0, 60).map((f) => (
              <button key={f.id} type="button" className={`pd-face ${cover?.id === f.id ? 'on' : ''}`} onClick={() => { actions.setCover(group.id, f.id); setMode(''); }} aria-label="Use this face">
                <FaceCrop photo={photoMap.get(f.p)} box={f.b} />
              </button>
            ))}
          </div>
        </section>
      )}

      {group && mode === 'merge' && (
        <section className="pd-panel pp-block">
          <p className="hint">{named ? `${circle.name} is the same person as…` : 'This is the same person as…'} Their faces and circles are joined into the one you pick.</p>
          <div className="pd-people">
            {others.map((g) => (
              <button key={g.id} type="button" className="pd-person" disabled={busy} onClick={() => doMerge(g)}>
                <PersonAvatar g={g} photoMap={photoMap} /><span>{g.named ? g.name : 'Unnamed'}</span><b>{g.count}</b>
              </button>
            ))}
          </div>
        </section>
      )}

      {group && group.suggest.length > 0 && named && (
        <section className="pd-panel pp-block">
          <p className="hint">Is this {circle.name}?</p>
          <div className="pd-sug">
            {group.suggest.slice(0, 12).map((f) => (
              <div key={f.id} className="pd-sug-i">
                <FaceCrop photo={photoMap.get(f.p)} box={f.b} />
                <span><button type="button" className="icon-btn tiny" onClick={() => actions.confirmFaces([f.id])} aria-label="Yes"><Icon name="check" size={14} strokeWidth={2.6} /></button>
                  <button type="button" className="icon-btn tiny" onClick={() => actions.rejectFaces([f.id])} aria-label="No"><Icon name="close" size={14} strokeWidth={2.6} /></button></span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="album-section-head">
        <h2>Photos</h2>
        <span style={{ color: 'var(--muted)', fontSize: 13 }}>{shown.length ? plural(shown.length, 'photo') : ''}</span>
        {shown.length > 0 && <button type="button" className={`btn btn-sm ${selecting ? 'btn-sun sel-done' : 'btn-ghost'}`} style={{ marginLeft: 'auto' }} onClick={() => (selecting ? stop() : setSelecting(true))}><Icon name={selecting ? 'close' : 'check'} size={15} strokeWidth={2.3} />{selecting ? 'Done' : 'Select'}</button>}
      </div>

      {shown.length ? (
        <PhotoGrid
          compact
          photos={shown}
          selecting={selecting}
          selected={sel}
          onToggle={(pid, shift) => range.pick(pid, shift)}
          onSelect={(ph) => { setSelecting(true); setSel(new Set([ph.id])); }}
          onEdit={(ph) => setEditor([ph.id])}
          onMove={(ph) => setMover([ph.id])}
          onOpen={(n) => openViewer(ids, n, { title: named ? circle.name : '' })}
          removeAction={{ label: 'Not this person', can: (p) => faceByPhoto.has(p.id), run: (p) => { const f = faceByPhoto.get(p.id); if (f) actions.rejectFaces([f.id]); } }}
        />
      ) : <p className="hint">No photos yet.</p>}

      {mode === 'look' && circle && <CircleLookDialog circle={circle} onClose={() => setMode('')} />}

      {selecting && (
        <SelBar
          count={sel.size}
          allOn={sel.size > 0}
          onToggleAll={() => setSel(sel.size ? new Set() : new Set(shown.map((p) => p.id)))}
          onClose={stop}
          primary={<>
            {(group || circle) && <button type="button" className="btn btn-primary btn-sm" disabled={!sel.size} onClick={removeSelected}><Icon name="close" size={15} strokeWidth={2.4} />{removeLabel}</button>}
            <button type="button" className="btn btn-ghost btn-sm" disabled={!chosenMine.length} onClick={() => setMover(chosenMine.map((p) => p.id))}><Icon name="folder" size={15} />Move to…</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!chosenMine.length} onClick={() => setEditor(chosenMine.map((p) => p.id))}><Icon name="calendar" size={15} />Date &amp; circles</button>
            <FavSelButton photos={chosen} />
          </>}
          more={<>
            <DownloadButton photos={chosen} />
            <ZipButton photos={chosen} name={named ? circle.name : 'Nest memories'} />
            {chosen.length === 1 && <CopyButton photo={chosen[0]} />}
            <button type="button" className="btn btn-ghost btn-sm selbar-danger" disabled={!chosenMine.length} onClick={async () => { if (await confirmDeletePhotos(chosenMine.length)) { lib.actions.deletePhotos(chosenMine.map((p) => p.id)); stop(); } }}><Icon name="trash" size={15} />Delete</button>
          </>}
        />
      )}
      {editor && <PhotoEditDialog ids={editor} onClose={() => setEditor(null)} onDone={stop} />}
      {mover && <MoveDialog ids={mover} onClose={() => setMover(null)} onDone={stop} />}
    </div>
  );
}``