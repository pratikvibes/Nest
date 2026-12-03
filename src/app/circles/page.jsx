'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '../../components/Icon';
import { PersonAvatar } from '../../components/FaceCrop';
import ReviewBox from '../../components/ReviewBox';
import CircleLookDialog from '../../components/CircleLookDialog';
import { useQuickMenu, QuickMenu } from '../../components/QuickMenu';
import { CirclesBody } from '../../components/skeletons/CirclesSkeleton';
import { CircleAvatar } from '../../components/CirclePicker';
import { useLibrary } from '../../core/store';
import { useFaces } from '../../core/faces';
import { useUI } from '../../core/ui';
import { isPerson, circleVars } from '../../core/circleColors';
import { notify } from '../../core/toast';
import { unlockIfIdle } from '../../core/scrollLock';
import { fmtDate, plural } from '../../core/utils';

const PAGE = 24; // bubbles shown at first in each list; "Show more" adds the next batch

const faceRect = (el) => (el.querySelector('.pc-facewrap') || el).getBoundingClientRect();
/* a square of `size` px centred on the element (a small chip lifts as a big round picture) */
const centredRect = (size) => (el) => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; return { left: x - size / 2, top: y - size / 2, width: size, height: size, right: x + size / 2, bottom: y + size / 2 }; };

function Bubble({ g, photoMap, onOpen, ask, sel, qm, onSelect, onDo, canMerge }) {
  const picked = !!sel?.set.has(g.id);
  const held = qm?.menu?.photo.id === g.id;
  /* the same actions as the ⋯ menu on the person's page; each one opens that page with the action ready */
  const bindMenu = qm ? qm.bind({
    custom: true, round: true, id: g.id, label: ask ? 'Person actions' : `${g.name} actions`,
    preview: <PersonAvatar className="qm-av" g={g} photoMap={photoMap} />,
    items: [
      { key: 'open', label: 'Open', icon: 'user', run: () => onOpen(g.id) },
      onSelect && ask && { key: 'select', label: 'Select', icon: 'check', run: () => onSelect(g.id) },
      !ask && !g.circle?.builtin && { key: 'rename', label: 'Rename', icon: 'edit', run: () => onDo(g.id, 'rename') },
      { key: 'cover', label: 'Change picture', icon: 'user', run: () => onDo(g.id, 'cover') },
      !ask && { key: 'look', label: 'Colour & image', icon: 'sparkle', run: () => onDo(g.id, 'look') },
      canMerge && { key: 'merge', label: 'Same as…', icon: 'layers', run: () => onDo(g.id, 'merge') },
      { key: 'hide', label: 'Hide', icon: 'eyeoff', run: () => qm.actions.hidePerson(g.id, true) },
    ].filter(Boolean),
  }, { disabled: !!sel, rectOf: faceRect }) : {};
  return (
    <button type="button" {...bindMenu} className={`pc-bubble ${ask ? 'ask' : ''} ${sel ? 'selecting' : ''} ${picked ? 'picked' : ''} ${held ? 'is-held' : ''}`} aria-pressed={sel ? picked : undefined} onClick={() => (sel ? sel.toggle(g.id) : onOpen(g.id))}>
      <span className="pc-facewrap">
        <PersonAvatar className="pc-face" g={g} photoMap={photoMap} />
        {sel && <span className="pc-pick" aria-hidden="true">{picked && <Icon name="check" size={14} strokeWidth={3} />}</span>}
      </span>
      <strong>{ask ? 'Who is this?' : g.name}</strong>
      <small>{plural(g.count, 'photo')}{g.suggest.length ? ` · ${g.suggest.length} new` : ''}</small>
    </button>
  );
}

/* A bubble list that starts short and grows with "Show more", so a big library never makes one endless page. */
function Bubbles({ list, ask, photoMap, onOpen, sel, qm, onSelect, onDo, canMerge }) {
  const [n, setN] = useState(PAGE);
  return (
    <>
      <div className="pc-grid">{list.slice(0, n).map((g) => <Bubble key={g.id} g={g} ask={ask} photoMap={photoMap} onOpen={onOpen} sel={sel} qm={qm} onSelect={onSelect} onDo={onDo} canMerge={canMerge} />)}</div>
      {list.length > n && <button type="button" className="btn btn-ghost btn-sm pc-more-btn" onClick={() => setN((x) => x + PAGE * 2)}>Show more ({list.length - n})</button>}
    </>
  );
}

/* Small "i" button: opens a little note on hover (PC) or tap (phone).
   Smart placement: it always stays inside the screen (shifted sideways when near an edge) and opens above the icon when there is no room below.
   Stays open when clicked; closes on a second tap, outside tap, Esc or scroll. */
function InfoTip({ label = 'More info', children }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const btn = useRef(null);
  const pop = useRef(null);
  const open = hover || pinned;

  useLayoutEffect(() => {
    if (!open || !btn.current) { setPos(null); return; }
    const r = btn.current.getBoundingClientRect();
    const vw = window.innerWidth; const vh = window.innerHeight;
    const m = 12;
    const w = Math.min(300, vw - m * 2);
    const left = Math.max(m, Math.min(r.left + r.width / 2 - w / 2, vw - w - m));
    const h = pop.current ? pop.current.offsetHeight : 150;
    const below = vh - r.bottom - 8 - m;
    const up = below < h && r.top - 8 - m > below;   // not enough room under the icon: open above it
    setPos({ left, width: w, ...(up ? { bottom: vh - r.top + 8 } : { top: r.bottom + 8 }), arrow: Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left)), up });
  }, [open, children]);

  useEffect(() => {
    if (!open) return undefined;
    const close = () => { setPinned(false); setHover(false); };
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, { capture: true }); window.removeEventListener('resize', close); };
  }, [open]);
  useEffect(() => {
    if (!pinned) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setPinned(false); };
    const onKey = (e) => { if (e.key === 'Escape') setPinned(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [pinned]);

  return (
    <span className="pc-info" ref={ref} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button ref={btn} type="button" className={`pc-info-btn ${open ? 'on' : ''}`} aria-label={label} aria-expanded={open} onClick={() => setPinned((v) => !v)}><Icon name="info" size={17} /></button>
      {open && (
        <span ref={pop} className={`pc-info-pop ${pos?.up ? 'up' : ''}`} role="note" style={pos ? { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, '--ar': `${pos.arrow}px` } : { visibility: 'hidden' }}>
          {children}
        </span>
      )}
    </span>
  );
}

/* While scanning: the picture being looked at, with a box round every face found in it. */
function LivePreview({ now, photoMap, found }) {
  const ph = now && photoMap.get(now.photoId);
  if (!ph) return null;
  return (
    <section className="pc-live" aria-label="Scanning now">
      <div className="pc-live-frame">
        <img src={ph.thumb || ph.src} alt="" draggable={false} />
        {now.boxes.map((b, i) => <i key={i} className="pc-live-box" style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }} />)}
      </div>
      <p><Icon name="refresh" size={14} className="pc-spin" /> Looking at {ph.takenAt ? fmtDate(String(ph.takenAt).slice(0, 10)) : 'a photo'}
        {now.boxes.length ? ` · ${plural(now.boxes.length, 'face')} found` : ''}</p>
      <small>{plural(found, 'person', 'people')} found so far. New people appear below as “Who is this?”.</small>
    </section>
  );
}

export default function CirclesPage() {
  const lib = useLibrary();
  const faces = useFaces();
  const { openViewer } = useUI();
  const router = useRouter();
  const openPerson = (pid) => router.push(`/circles/p/${encodeURIComponent(pid)}`);
  const doOnPerson = (pid, what) => router.push(`/circles/p/${encodeURIComponent(pid)}?do=${what}`);
  const openCircle = (id) => router.push(`/circles/c/${encodeURIComponent(id)}`);
  const [showHidden, setShowHidden] = useState(false);
  const [selecting, setSelecting] = useState(false);       // "Select" mode on the Who is this? lists
  const [picked, setPicked] = useState(() => new Set());
  const { actions } = faces;
  const qm = useQuickMenu();
  const [look, setLook] = useState(null); // circle whose "Colour & image" dialog is open
  const qmx = { get menu() { return qm.menu; }, bind: qm.bind, actions };

  // while this page is open, scanning runs at full speed (elsewhere it waits until the site is quiet)
  useEffect(() => { actions.setActive(true); return () => actions.setActive(false); }, [actions.setActive]); // eslint-disable-line react-hooks/exhaustive-deps

  // the page must always be able to scroll (a closed dialog can never leave it locked)
  useEffect(() => { unlockIfIdle(); }, []);
  // people whose circle has no picture yet get their best face
  useEffect(() => { if (faces.loaded && lib.ready) actions.fillIcons(); }, [faces.loaded, lib.ready, faces.named.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const askList = useMemo(() => [...faces.unnamed, ...faces.few], [faces.unnamed, faces.few]);
  const sel = selecting ? { set: picked, toggle: (id) => setPicked((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; }) } : null;
  const stopSelecting = () => { setSelecting(false); setPicked(new Set()); };
  const startSelecting = (id) => { setSelecting(true); setPicked(new Set(id ? [id] : [])); };
  const ignoreSelected = () => {
    const ids = askList.filter((g) => picked.has(g.id)).map((g) => g.id);
    if (!ids.length) return;
    actions.hidePeople(ids, true);
    notify(`${plural(ids.length, 'person', 'people')} ignored. Bring them back any time with “Show hidden faces”.`);
    stopSelecting();
  };
  useEffect(() => {
    if (!selecting) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') stopSelecting(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selecting && !askList.length) stopSelecting(); }, [askList.length, selecting]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = !lib.ready || !faces.loaded;
  const { photoMap, photoCircles, circles } = lib;

  /* circles that are not a group of faces (made by hand: trips, family…) with how many photos they hold */
  const linked = useMemo(() => new Set(faces.named.map((g) => g.circle?.id)), [faces.named]);
  const plain = useMemo(() => {
    const counts = new Map();
    for (const p of lib.photos) for (const id of photoCircles.get(p.id) || []) counts.set(id, (counts.get(id) || 0) + 1);
    return circles.filter((c) => !linked.has(c.id)).map((c) => ({ c, n: counts.get(c.id) || 0 }));
  }, [lib.photos, photoCircles, circles, linked]);

  const pct = faces.eligibleCount ? Math.round((faces.scannedCount / faces.eligibleCount) * 100) : 0;
  const { enabled, progress } = faces;

  return (
    <div className="all-photos pc-page">
      <header className="ap-head ap-hero">
        <div>
          <p className="eyebrow">People &amp; groups</p>
          <h1>Circles</h1>
        </div>
        {/* ---- scan: the button and progress stay in view; the explanation is behind the small info icon ---- */}
        <section className={`pc-scan ${enabled ? 'is-on' : 'is-off'}`} aria-live="polite">
          {!enabled ? (
            <>
              <div className="pc-scan-t"><Icon name="sparkle" size={20} />
                <div>
                  <strong>Find people automatically
                    <InfoTip label="How scanning works">
                      Your browser looks for faces in your {faces.eligibleCount} photos and videos, groups the same person together, then asks you who they are. Pictures never leave your site; only small face fingerprints are saved. The first run downloads about 12 MB once.
                    </InfoTip>
                  </strong>
                </div>
              </div>
              <button type="button" className="btn btn-orange" disabled={loading} onClick={actions.start}><span className="pc-long">Start scanning</span><span className="pc-short">Scan</span></button>
            </>
          ) : (
            <>
              <div className="pc-scan-t"><Icon name={progress.running ? 'refresh' : 'check'} size={20} className={progress.running ? 'pc-spin' : ''} />
                <div>
                  <strong>{progress.loadingModels ? 'Getting the face models ready…' : progress.running ? `Scanning… ${faces.scannedCount} of ${faces.eligibleCount} photos` : faces.scannedCount >= faces.eligibleCount ? 'All photos scanned' : `Scanned ${faces.scannedCount} of ${faces.eligibleCount} photos`}
                    <InfoTip label="How scanning works">
                      Your browser looks for faces in your {faces.eligibleCount} photos and videos, groups the same person together, then asks you who they are. Pictures never leave your site; only small face fingerprints are saved. The first run downloads about 12 MB once.
                      <br /><br />
                      {progress.running ? 'Keep this page open. You can pause any time.' : 'New photos and videos are scanned on their own, and you will be asked to confirm each match.'}
                    </InfoTip>
                  </strong>
                  {progress.error && <p className="pc-err">{progress.error}</p>}
                </div>
              </div>
              <div className="pc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={actions.pause}>{progress.running ? 'Pause' : 'Turn off'}</button>
            </>
          )}
          {progress.error && !enabled && <p className="pc-err">{progress.error}</p>}
        </section>
      </header>


      {enabled && progress.running && !progress.loadingModels && <LivePreview now={progress.now} photoMap={photoMap} found={faces.named.length + faces.unnamed.length + faces.few.length} />}

      {loading ? (
        <CirclesBody />
      ) : (
        <>
          {faces.reviews.length > 0 && (
            <section className="pc-sec" aria-label="New faces to confirm">
              <div className="pc-sec-h"><h2>Recent</h2><span>Is this the right person? Tick the wrong faces, then press Yes.</span></div>
              <div className="rv-list">
                {faces.reviews.map((r) => <ReviewBox key={r.person.id} review={r} photoMap={photoMap} actions={actions} openViewer={openViewer} />)}
              </div>
            </section>
          )}

          {faces.unnamed.length > 0 && (
            <section className="pc-sec" aria-label="People to name">
              <div className="pc-sec-h"><h2>Who is this?</h2><span>{plural(faces.unnamed.length, 'person', 'people')} found. {selecting ? 'Tick the ones to ignore.' : 'Tap one to name them.'}</span>
                {!selecting && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelecting(true)}><Icon name="check" size={15} strokeWidth={2.4} />Select</button>}</div>
              <Bubbles list={faces.unnamed} ask photoMap={photoMap} onOpen={openPerson} sel={sel} qm={qmx} onSelect={startSelecting} onDo={doOnPerson} canMerge={faces.named.length + faces.unnamed.length > 1} />
            </section>
          )}

          {faces.named.length > 0 && (
            <section className="pc-sec" aria-label="People">
              <div className="pc-sec-h"><h2>People</h2><span>{faces.named.length}</span></div>
              <Bubbles list={faces.named} photoMap={photoMap} onOpen={openPerson} qm={qmx} onDo={doOnPerson} canMerge={faces.named.length + faces.unnamed.length > 1} />
            </section>
          )}

          {plain.length > 0 && (
            <section className="pc-sec" aria-label="Other circles">
              <div className="pc-sec-h"><h2>Other circles</h2><span>Made by hand</span></div>
              <div className="pc-chips">
                {[...plain.filter((x) => isPerson(x.c)), ...plain.filter((x) => !isPerson(x.c))].map(({ c, n }) => (
                  <button key={c.id} type="button" className={`cf-chip ${qm.menu?.photo.id === c.id ? 'is-held' : ''}`} onClick={() => openCircle(c.id)}
                    {...qm.bind({
                      custom: true, round: true, id: c.id, label: `${c.name} actions`,
                      preview: c.icon ? <span className="qm-av"><img src={c.icon} alt="" draggable={false} /></span> : <span className="qm-av" style={circleVars(c)} />,
                      items: [
                        { key: 'open', label: 'Open', icon: 'folder', run: () => openCircle(c.id) },
                        { key: 'look', label: 'Colour & image', icon: 'sparkle', run: () => setLook(c) },
                      ].filter(Boolean),
                    }, { rectOf: centredRect(84) })}><CircleAvatar c={c} /><span className="cf-nm">{c.name}</span><b>{n}</b></button>
                ))}
              </div>
            </section>
          )}

          {faces.few.length > 0 && (
            <details className="pc-sec pc-more">
              <summary>Other faces <em>{faces.few.length}</em><small>Seen only once, so not grouped yet</small></summary>
              <Bubbles list={faces.few} ask photoMap={photoMap} onOpen={openPerson} sel={sel} qm={qmx} onSelect={startSelecting} onDo={doOnPerson} canMerge={faces.named.length + faces.unnamed.length > 1} />
            </details>
          )}

          {faces.hidden.length > 0 && (
            <section className="pc-sec">
              <button type="button" className="pc-link" onClick={() => setShowHidden((v) => !v)}>{showHidden ? 'Hide' : 'Show'} hidden faces ({faces.hidden.length})</button>
              {showHidden && (
                <div className="pc-grid">{faces.hidden.map((g) => (
                  <div key={g.id} className="pc-bubble">
                    <PersonAvatar className="pc-face" g={g} photoMap={photoMap} />
                    <strong>{g.named ? g.name : 'Hidden'}</strong>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => actions.hidePerson(g.id, false)}>Unhide</button>
                  </div>
                ))}</div>
              )}
            </section>
          )}

          {!faces.named.length && !faces.unnamed.length && !faces.few.length && !faces.reviews.length && (
            <p className="pc-empty">{enabled ? (progress.running ? 'Looking for faces… people will appear here as they are found.' : 'No faces found yet.') : 'Press “Start scanning” to find the people in your photos.'}</p>
          )}
        </>
      )}

      {qm.menu && <QuickMenu menu={qm.menu} onClose={qm.close} />}
      {look && <CircleLookDialog circle={look} onClose={() => setLook(null)} />}

      {selecting && (
        <div className="pc-selbar" role="toolbar" aria-label="Ignore several people">
          <span className="pc-selbar-n">{picked.size} selected</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(picked.size === askList.length ? new Set() : new Set(askList.map((g) => g.id)))}>{picked.size === askList.length ? 'Clear' : `Select all (${askList.length})`}</button>
          <button type="button" className="btn btn-orange btn-sm" disabled={!picked.size} onClick={ignoreSelected}><Icon name="eyeoff" size={15} />Ignore{picked.size ? ` (${picked.size})` : ''}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={stopSelecting}>Cancel</button>
        </div>
      )}

    </div>
  );
}