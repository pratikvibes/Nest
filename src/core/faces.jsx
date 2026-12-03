'use client';
/* People in photos: loads the saved faces, scans new pictures in the browser, groups faces into people, and holds every action
   (name someone, link to / merge with a circle, confirm or reject a suggestion, fix a mistake).
   A photo only gets a person's circle after the person confirms it: naming a group confirms all its faces at once,
   and any face found later in a named person is a "suggestion" until someone says yes. */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useLibrary } from './store';
import { useSession } from './session';
import { uid } from './utils';
import { notify } from './toast';
import { bestPerson, decodeEmb, membersOf, nearScore, tidyPairs, MIN_GROUP } from './faceMath.mjs';
import { cropFaceDataUrl, detectFaces } from './faceEngine';

const Ctx = createContext(null);
export const useFaces = () => useContext(Ctx);

const IGN_MATCH = 0.4;   // a new face this close to a face you ignored is ignored too (strangers in the background)
const IDLE_MS = 8000;   // in the background (not on the Circles page) wait for this much quiet before scanning
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chunks = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

export function FacesProvider({ children }) {
  const lib = useLibrary();
  const me = useSession();
  const userId = me?.id || '';

  const S = useRef({ people: [], faces: [], scanned: new Set(), loaded: false });
  const [, bump] = useReducer((x) => x + 1, 0);
  const commit = useCallback((fn) => { S.current = fn(S.current); bump(); }, []);

  const libRef = useRef(lib);
  libRef.current = lib;

  const [enabled, setEnabled] = useState(false);
  const enabledRef = useRef(false);
  const onPageRef = useRef(false);        // the Circles page is open: scan without waiting for quiet
  const [progress, setProgress] = useState({ running: false, loadingModels: false, error: '', last: 0 });
  const failed = useRef(new Set());       // pictures that could not be read this visit
  const running = useRef(false);
  const engineReady = useRef(false);
  const [tick, setTick] = useState(0);
  const lastMove = useRef(Date.now());
  const iconTried = useRef(new Set());

  /* ---------- saving (batched, in order) ---------- */
  const queue = useRef([]);
  const timer = useRef(null);
  const chain = useRef(Promise.resolve());
  const flush = useCallback(() => {
    clearTimeout(timer.current); timer.current = null;
    const ops = queue.current.splice(0, queue.current.length);
    if (!ops.length) return;
    for (const part of chunks(ops, 80)) {
      chain.current = chain.current.then(async () => {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const r = await fetch('/api/faces', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops: part }) });
            if (r.ok) return;
          } catch (e) { /* try again */ }
          await sleep(1500 * (attempt + 1));
        }
        notify('Some people changes could not be saved. They will reload from the server next time.');
      });
    }
  }, []);
  const send = useCallback((op, now = false) => {
    queue.current.push(op);
    if (now || queue.current.length >= 40) flush();
    else if (!timer.current) timer.current = setTimeout(flush, 1500);
  }, [flush]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [flush]);

  /* ---------- loading ---------- */
  useEffect(() => {
    if (!userId) return undefined;
    let dead = false;
    try { const on = localStorage.getItem(`nest-faces-${userId}`) === '1'; enabledRef.current = on; setEnabled(on); } catch (e) { /* storage blocked */ }
    (async () => {
      try {
        const r = await fetch('/api/faces', { cache: 'no-store' });
        if (!r.ok) throw new Error('load');
        const d = await r.json();
        if (dead) return;
        commit(() => ({
          people: d.people || [],
          faces: (d.faces || []).map((f) => ({ ...f, v: decodeEmb(f.e) })),
          scanned: new Set(d.scanned || []),
          loaded: true,
        }));
      } catch (e) {
        if (!dead) setProgress((p) => ({ ...p, error: 'Could not load people.' }));
      }
    })();
    return () => { dead = true; };
  }, [userId, commit]);

  /* ---------- who is named? (a person is named while their circle still exists) ---------- */
  const circleOf = useCallback((person) => (person?.circleId ? libRef.current.circles.find((c) => c.id === person.circleId) || null : null), []);

  /* ---------- the scan ---------- */
  const eligible = useCallback(() => {
    const L = libRef.current;
    const s = S.current;
    return L.photos.filter((p) => (p.kind === 'video' ? !!p.thumb : true) && !s.scanned.has(p.id) && !failed.current.has(p.id))
      .sort((a, b) => String(b.takenAt).localeCompare(String(a.takenAt)));
  }, []);

  /* Put one new face with a person (or a new unnamed one). `taken` = people already used by other faces of the same picture. */
  const placeFace = useCallback((vec, taken, newPeople) => {
    const s = S.current;
    const by = membersOf(s.faces.filter((f) => f.s !== 'suggest')); // unconfirmed suggestions never pull other faces in
    const pid = bestPerson(vec, by, taken);
    if (pid) {
      const person = s.people.find((p) => p.id === pid) || newPeople.find((p) => p.id === pid);
      return { pid, status: circleOf(person) ? 'suggest' : 'auto' };
    }
    const ign = s.faces.filter((f) => f.s === 'ign' && f.v).map((f) => f.v);
    if (ign.length && nearScore(vec, ign) < IGN_MATCH) return { pid: null, status: 'ign' };
    const id = uid('pp-');
    const np = { id, name: '', circleId: null, cover: null, hidden: false };
    newPeople.push(np);
    return { pid: id, status: 'auto', fresh: np };
  }, [circleOf]);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setProgress((p) => ({ ...p, running: true, error: '' }));
    let scannedNow = 0;
    try {
      while (enabledRef.current) {
        const todo = eligible();
        if (!todo.length) break;
        if (!onPageRef.current) { // in the background, only when nobody is using the site
          const quiet = Date.now() - lastMove.current;
          if (quiet < IDLE_MS) { await sleep(IDLE_MS - quiet + 200); continue; }
        }
        const p = todo[0];
        let dets;
        setProgress((x) => ({ ...x, now: { photoId: p.id, boxes: [] } }));
        try {
          if (!engineReady.current) setProgress((x) => ({ ...x, loadingModels: true }));
          dets = await detectFaces(p.thumb || p.src);
          if (!engineReady.current) { engineReady.current = true; setProgress((x) => ({ ...x, loadingModels: false })); }
        } catch (e) {
          if (!engineReady.current) { // the models themselves could not start: stop and say so
            enabledRef.current = false; setEnabled(false);
            try { localStorage.setItem(`nest-faces-${userId}`, '0'); } catch (_) { /* ignore */ }
            setProgress((x) => ({ ...x, loadingModels: false, error: 'Face scanning could not start in this browser.' }));
            break;
          }
          failed.current.add(p.id); // this picture can't be read; skip it for now
          continue;
        }
        setProgress((x) => ({ ...x, now: { photoId: p.id, boxes: dets.map((d) => d.b) } }));
        const taken = [];
        const newPeople = [];
        const made = [];
        for (const d of dets) {
          const v = decodeEmb(d.e);
          const { pid, status, fresh } = placeFace(v, taken, newPeople);
          if (pid) taken.push(pid);
          const f = { id: uid('fc-'), p: p.id, b: d.b.map((n) => Math.round(n * 10000) / 10000), e: d.e, v, pid, s: status };
          made.push(f);
          // later faces in this same picture see this one
          S.current = { ...S.current, faces: [...S.current.faces, f], people: fresh ? [...S.current.people, fresh] : S.current.people };
          if (fresh) send({ type: 'addPerson', person: fresh });
        }
        const scanned = new Set(S.current.scanned); scanned.add(p.id);
        S.current = { ...S.current, scanned };
        send({ type: 'saveScans', scans: [{ photoId: p.id, faces: made.map((f) => ({ id: f.id, b: f.b, e: f.e, pid: f.pid, s: f.s })) }] });
        scannedNow += 1;
        bump();
        setProgress((x) => ({ ...x, last: Date.now() }));
        await sleep(onPageRef.current ? 40 : 400);
      }
      if (scannedNow > 0) { // when a scan finishes, groups that are clearly the same person are joined
        const s = S.current;
        const by = membersOf(s.faces.filter((f) => f.s !== 'suggest'));
        const named = (id) => Boolean(circleOf(s.people.find((x) => x.id === id)));
        const pairs = tidyPairs(by, named);
        if (pairs.length) mergeLocal(pairs);
      }
    } finally {
      flush();
      running.current = false;
      setProgress((x) => ({ ...x, running: false, loadingModels: false, now: null }));
    }
  }, [eligible, placeFace, send, flush, circleOf, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* join groups: [[fromId, intoId], ...] (only unnamed ones are ever joined automatically) */
  const mergeLocal = (pairs) => {
    const move = new Map(pairs);
    const updates = [];
    const faces = S.current.faces.map((f) => {
      if (!move.has(f.pid)) return f;
      updates.push({ id: f.id, pid: move.get(f.pid), s: f.s, r: f.r });
      return { ...f, pid: move.get(f.pid) };
    });
    S.current = { ...S.current, faces, people: S.current.people.filter((x) => !move.has(x.id)) };
    if (updates.length) send({ type: 'setFaces', updates });
    send({ type: 'deletePeople', ids: [...move.keys()] });
    bump();
  };

  // start / continue whenever there is something to scan
  useEffect(() => {
    if (!enabled || !S.current.loaded || !lib.ready) return;
    if (!running.current) run();
  }, [enabled, lib.ready, lib.photos, tick, run, S.current.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const note = () => { lastMove.current = Date.now(); };
    const evs = ['scroll', 'wheel', 'pointerdown', 'pointermove', 'keydown', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, note, { passive: true, capture: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, note, { capture: true }));
  }, []);

  const setOn = useCallback((on) => {
    enabledRef.current = on; setEnabled(on);
    try { localStorage.setItem(`nest-faces-${userId}`, on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (on) { failed.current = new Set(); setTick((t) => t + 1); }
  }, [userId]);

  /* ---------- helpers for actions ---------- */
  const photoOf = (id) => libRef.current.photoMap?.get(id);
  const tagPhotos = (photoIds, circleId, remove = false) => {
    const ids = [...new Set(photoIds)];
    for (const part of chunks(ids, 400)) libRef.current.actions.setPhotoCircles(part, remove ? [] : [circleId], remove ? [circleId] : []);
  };
  const setFaceFields = (updates) => { // updates: [{ id, pid, s, r }]
    const by = new Map(updates.map((u) => [u.id, u]));
    S.current = { ...S.current, faces: S.current.faces.map((f) => (by.has(f.id) ? { ...f, ...by.get(f.id) } : f)) };
    send({ type: 'setFaces', updates: updates.map((u) => ({ id: u.id, pid: u.pid, s: u.s, r: u.r || [] })) });
    bump();
  };
  const setPerson = (id, patch) => {
    S.current = { ...S.current, people: S.current.people.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
    send({ type: 'updatePerson', id, patch });
    bump();
  };
  const facesOf = (pid) => S.current.faces.filter((f) => f.pid === pid);
  const bestFace = (list) => list.reduce((a, f) => (!a || f.b[2] * f.b[3] > a.b[2] * a.b[3] ? f : a), null);
  const iconFor = async (face) => {
    const ph = face && photoOf(face.p);
    if (!ph) return '';
    try { return await cropFaceDataUrl(ph.thumb || ph.src, face.b); } catch (e) { return ''; }
  };

  /* Everything that belongs to the circle `circleId` through this person is now confirmed and tagged. */
  const confirmAuto = (pid, circleId) => {
    const autos = facesOf(pid).filter((f) => f.s === 'auto');
    if (autos.length) setFaceFields(autos.map((f) => ({ id: f.id, pid, s: 'ok', r: f.r })));
    const ok = facesOf(pid).filter((f) => f.s === 'ok').map((f) => f.p);
    if (ok.length) tagPhotos(ok, circleId);
  };

  const actions = useMemo(() => ({
    start: () => setOn(true),
    pause: () => setOn(false),
    setActive: (on) => { onPageRef.current = on; if (on) setTick((t) => t + 1); },
    rescan: () => { failed.current = new Set(); setTick((t) => t + 1); },

    /* "Who is this?" → a new circle with their face as its picture */
    async namePerson(pid, name, cover) {
      const clean = String(name || '').trim().slice(0, 24);
      const person = S.current.people.find((x) => x.id === pid);
      if (!clean || !person) return null;
      const cf = (cover && S.current.faces.find((f) => f.id === cover)) || bestFace(facesOf(pid));
      const icon = await iconFor(cf);
      const L = libRef.current;
      const circleId = L.actions.addCircle(clean, [], L.circles.length % 23, icon, '', 'person');
      setPerson(pid, { name: clean, circleId, cover: cf?.id || null });
      confirmAuto(pid, circleId);
      return circleId;
    },

    /* the group IS an existing circle (made by hand, or the built-in one): its pictures are tagged with it */
    async linkPerson(pid, circleId) {
      const L = libRef.current;
      const circle = L.circles.find((c) => c.id === circleId);
      const person = S.current.people.find((x) => x.id === pid);
      if (!circle || !person) return;
      const other = S.current.people.find((x) => x.id !== pid && x.circleId === circleId && circleOf(x));
      if (other) { await actions.mergePeople(pid, other.id); return; } // that circle already has a person: they are one
      const cf = bestFace(facesOf(pid));
      setPerson(pid, { name: circle.name, circleId, cover: cf?.id || null });
      if (!circle.icon && !circle.builtin) { const icon = await iconFor(cf); if (icon) L.actions.updateCircle(circleId, { icon }); }
      if (circle.kind !== 'person' && !circle.builtin) L.actions.updateCircle(circleId, { kind: 'person' });
      confirmAuto(pid, circleId);
    },

    /* two bubbles are the same person: everything of `from` goes to `into` (and so do their circles) */
    async mergePeople(from, into) {
      if (from === into) return;
      const L = libRef.current;
      const A = S.current.people.find((x) => x.id === from);
      const B = S.current.people.find((x) => x.id === into);
      if (!A || !B) return;
      const cA = circleOf(A); const cB = circleOf(B);
      let target = cB;
      const updates = facesOf(from).map((f) => ({ id: f.id, pid: into, s: f.s, r: (f.r || []).filter((x) => x !== into) }));
      if (updates.length) setFaceFields(updates);
      if (cA && cB && cA.id !== cB.id) { // two circles become one: B keeps everything of A
        const tagged = L.photos.filter((p) => (p.circleIds || []).includes(cA.id)).map((p) => p.id);
        if (tagged.length) for (const part of chunks(tagged, 400)) L.actions.setPhotoCircles(part, [cB.id], [cA.id]);
        const albums = [...new Set([...(cB.albumIds || []), ...(cA.albumIds || [])])];
        if (albums.length !== (cB.albumIds || []).length) L.actions.updateCircle(cB.id, { albumIds: albums });
        if (!cA.builtin) L.actions.deleteCircle(cA.id, true);
      } else if (cA && !cB) { // B had no circle yet: it takes over A's name and circle
        target = cA;
        setPerson(into, { name: A.name, circleId: cA.id });
      }
      if (!B.cover && A.cover) setPerson(into, { cover: A.cover });
      S.current = { ...S.current, people: S.current.people.filter((x) => x.id !== from) };
      send({ type: 'deletePeople', ids: [from] });
      if (target) confirmAuto(into, target.id);
      bump();
    },

    /* "Is this person X?" → yes */
    confirmFaces(ids) {
      const set = new Set(ids);
      const faces = S.current.faces.filter((f) => set.has(f.id) && f.s === 'suggest');
      if (!faces.length) return;
      setFaceFields(faces.map((f) => ({ id: f.id, pid: f.pid, s: 'ok', r: f.r })));
      const byPerson = new Map();
      for (const f of faces) { if (!byPerson.has(f.pid)) byPerson.set(f.pid, []); byPerson.get(f.pid).push(f.p); }
      for (const [pid, photos] of byPerson) {
        const c = circleOf(S.current.people.find((x) => x.id === pid));
        if (c) tagPhotos(photos, c.id);
      }
      bump();
    },

    /* "No" / "not them": the face leaves this person for someone else (or becomes a new "Who is this?") */
    rejectFaces(ids) {
      const set = new Set(ids);
      const list = S.current.faces.filter((f) => set.has(f.id));
      const newPeople = [];
      const untag = new Map(); // circleId -> photo ids
      const updates = [];
      // work on a copy so each face sees the ones moved before it
      let faces = S.current.faces;
      for (const f of list) {
        const rej = [...new Set([...(f.r || []), f.pid].filter(Boolean))];
        const by = membersOf(faces.filter((x) => x.id !== f.id && x.s !== 'suggest'));
        const same = faces.filter((x) => x.p === f.p && x.id !== f.id).map((x) => x.pid).filter(Boolean);
        const pid = bestPerson(f.v, by, [...rej, ...same]);
        let next = { id: f.id, pid, s: 'auto', r: rej };
        if (pid) { next.s = circleOf(S.current.people.find((x) => x.id === pid) || newPeople.find((x) => x.id === pid)) ? 'suggest' : 'auto'; }
        else { const np = { id: uid('pp-'), name: '', circleId: null, cover: null, hidden: false }; newPeople.push(np); next = { ...next, pid: np.id }; }
        // a confirmed face that leaves its person also leaves their circle for that picture (unless another confirmed face of theirs is still in it)
        const old = S.current.people.find((x) => x.id === f.pid);
        const oc = circleOf(old);
        if (oc && f.s === 'ok' && !faces.some((x) => x.id !== f.id && x.p === f.p && x.pid === f.pid && x.s === 'ok')) {
          if (!untag.has(oc.id)) untag.set(oc.id, []);
          untag.get(oc.id).push(f.p);
        }
        updates.push(next);
        faces = faces.map((x) => (x.id === f.id ? { ...x, ...next } : x));
      }
      for (const np of newPeople) send({ type: 'addPerson', person: np });
      S.current = { ...S.current, people: [...S.current.people, ...newPeople] };
      setFaceFields(updates);
      for (const [cid, photos] of untag) tagPhotos(photos, cid, true);
      bump();
    },

    renamePerson(pid, name) {
      const clean = String(name || '').trim().slice(0, 24);
      const person = S.current.people.find((x) => x.id === pid);
      if (!clean || !person) return;
      setPerson(pid, { name: clean });
      const c = circleOf(person);
      if (c && !c.builtin) libRef.current.actions.updateCircle(c.id, { name: clean });
    },

    async setCover(pid, faceId) {
      const person = S.current.people.find((x) => x.id === pid);
      const face = S.current.faces.find((f) => f.id === faceId);
      if (!person || !face) return;
      setPerson(pid, { cover: faceId });
      const c = circleOf(person);
      if (c) { const icon = await iconFor(face); if (icon) libRef.current.actions.updateCircle(c.id, { icon }); }
    },

    /* "Ignore": these faces are strangers / not worth grouping. They leave every person (and the person's circle for that picture),
       and faces that look the same are ignored automatically from now on. */
    ignoreFaces(ids) {
      const set = new Set(ids);
      const list = S.current.faces.filter((f) => set.has(f.id) && f.s !== 'ign');
      if (!list.length) return;
      const untag = new Map();
      for (const f of list) {
        const oc = circleOf(S.current.people.find((x) => x.id === f.pid));
        if (oc && f.s === 'ok' && !S.current.faces.some((x) => !set.has(x.id) && x.p === f.p && x.pid === f.pid && x.s === 'ok')) {
          if (!untag.has(oc.id)) untag.set(oc.id, []);
          untag.get(oc.id).push(f.p);
        }
      }
      setFaceFields(list.map((f) => ({ id: f.id, pid: null, s: 'ign', r: f.r })));
      for (const [cid, photos] of untag) tagPhotos(photos, cid, true);
    },

    /* named people whose circle has no picture yet get their best face as the picture (once) */
    async fillIcons() {
      const L = libRef.current;
      for (const person of S.current.people) {
        const c = circleOf(person);
        if (!c || c.icon || c.builtin || iconTried.current.has(c.id)) continue;
        iconTried.current.add(c.id);
        const faces = S.current.faces.filter((f) => f.pid === person.id && f.s !== 'suggest' && f.s !== 'ign');
        const cf = faces.find((f) => f.id === person.cover) || bestFace(faces);
        const icon = await iconFor(cf);
        if (icon) L.actions.updateCircle(c.id, { icon });
      }
    },

    hidePerson(pid, hidden = true) { setPerson(pid, { hidden }); },

    /* many people at once ("Ignore selected"): they leave the page, and faces that look the same go into them and stay hidden.
       Everything can be brought back with "Show hidden faces". */
    hidePeople(pids, hidden = true) {
      const set = new Set(pids);
      if (!set.size) return;
      S.current = { ...S.current, people: S.current.people.map((x) => (set.has(x.id) ? { ...x, hidden } : x)) };
      for (const id of set) send({ type: 'updatePerson', id, patch: { hidden } });
      bump();
    },
  }), [setOn, circleOf]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- what the page shows ---------- */
  const value = useMemo(() => {
    const s = S.current;
    const circles = lib.circles;
    const byId = new Map(circles.map((c) => [c.id, c]));
    const groups = new Map();
    for (const p of s.people) groups.set(p.id, { ...p, circle: p.circleId ? byId.get(p.circleId) || null : null, faces: [], photoIds: new Set(), suggest: [] });
    for (const f of s.faces) {
      const g = groups.get(f.pid);
      if (!g) continue;
      if (f.s === 'suggest') g.suggest.push(f);
      else { g.faces.push(f); g.photoIds.add(f.p); }
    }
    const list = [...groups.values()].filter((g) => g.faces.length || g.suggest.length).map((g) => {
      const cover = g.faces.find((f) => f.id === g.cover) || bestFace(g.faces) || g.suggest[0] || null;
      const named = Boolean(g.circle);
      return { ...g, named, name: g.circle ? g.circle.name : g.name, cover, count: g.photoIds.size };
    });
    const people = list.filter((g) => !g.hidden && g.faces.length >= 1);
    const named = people.filter((g) => g.named).sort((a, b) => b.count - a.count);
    const unnamed = people.filter((g) => !g.named && g.count >= MIN_GROUP).sort((a, b) => b.count - a.count);
    const few = people.filter((g) => !g.named && g.count < MIN_GROUP);
    const hidden = list.filter((g) => g.hidden);
    const suggestions = [];
    for (const g of list) if (g.named) for (const f of g.suggest) suggestions.push({ face: f, person: g });
    suggestions.sort((a, b) => String(photoOfDate(lib, b.face.p)).localeCompare(String(photoOfDate(lib, a.face.p))));
    const reviews = list.filter((g) => g.named && g.suggest.length)
      .map((g) => ({ person: g, items: [...g.suggest].sort((a, b) => String(photoOfDate(lib, b.p)).localeCompare(String(photoOfDate(lib, a.p)))) }))
      .sort((a, b) => b.items.length - a.items.length);
    const eligibleCount = lib.photos.filter((p) => (p.kind === 'video' ? !!p.thumb : true)).length;
    const scannedCount = lib.photos.filter((p) => (p.kind === 'video' ? !!p.thumb : true) && s.scanned.has(p.id)).length;
    return { loaded: s.loaded, enabled, progress, named, unnamed, few, hidden, suggestions, reviews, byPerson: groups, eligibleCount, scannedCount, faceCount: s.faces.length, actions };
  }, [lib, enabled, progress, actions, tick, S.current]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function photoOfDate(lib, id) { return lib.photoMap?.get(id)?.takenAt || ''; }