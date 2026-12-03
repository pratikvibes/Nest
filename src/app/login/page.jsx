'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import GuestUploadDialog from '../../components/GuestUploadDialog';
import { USERS } from '../../core/users';
import { LOCAL_PLACEHOLDER, isLocalMode } from '../../core/mode';

/* Secret sign-in: the page shows only the word NEST.
   Tap N three times to sign in (the bird flies right). The bird bursts out of the letter and flies away,
   then a thin cut runs down the middle of the big word, the two halves slowly part, and the name shows in the gap above the password field.
   Secret upload (no login): tap E three times → upload window for Pratik's lobby. */
const WORD = ['N', 'E', 'S', 'T'];
const WHO = { N: 'pratik' };
const UPLOAD = { E: 'pratik' };
const DIR = { N: 1 }; // N: bird flies off to the right
const TAPS = 3;
const NATIVE_HEADING = -28; // the bird in /nest-icon.svg faces up-right (degrees, CSS y-down)

const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const CUT = 0.52; // where the cut runs through the word, as a fraction of its height (same value as --cut in the CSS)
/* Flight time split, with three speeds: the hop out of the letter at a medium pace (0 to A, ~1.3 s), the pass over the word FAST (A to B, ~0.45 s),
   then the climb away SLOW (B to 1, ~1.7 s). With DUR = 3450 ms. */
const SEG = { A: 0.377, B: 0.507 };
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };

/* Builds the flight: the bird hops out of its letter, swoops down to the near end of the word, flies straight along the cut line
   to the far end (the cut follows it), then climbs away off the screen. `word` is the word's box. */
function planFlight(x0, y0, W, H, size, dir, word) {
  const yMid = word.top + word.height * CUT;
  const xs = dir > 0 ? word.left : word.right;   // where the pass starts
  const xe = dir > 0 ? word.right : word.left;   // where it ends
  const xo = dir > 0 ? W + size * 1.6 : -size * 1.6;
  const yo = -size * 1.6;
  const N = 160;
  const raw = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let x, y;
    if (t <= SEG.A) {            // hop up out of the letter, then swoop in level with the cut line
      const u = easeOut(t / SEG.A) * 0.2 + (t / SEG.A) * 0.8;
      x = bez(x0, x0 - dir * size * 0.5, xs - dir * H * 0.28, xs, u);
      y = bez(y0, y0 - H * 0.3, yMid - H * 0.02, yMid, u);
    } else if (t <= SEG.B) {     // the pass: straight and level, at an even speed
      const u = (t - SEG.A) / (SEG.B - SEG.A);
      x = lerp(xs, xe, u);
      y = yMid + Math.sin(u * Math.PI * 3) * 3;
    } else {                     // climb away
      const u = (t - SEG.B) / (1 - SEG.B);
      const e = 1 - Math.pow(1 - u, 3);   // leaves the word quickly, then slows right down
      x = lerp(xe, xo, e);
      y = lerp(yMid, yo, e) - Math.sin(u * Math.PI) * H * 0.05;
    }
    raw.push({ t, x, y });
  }
  // heading from neighbouring points, unwrapped so it never spins backwards, then smoothed
  const ang = [];
  let prev = 0;
  for (let i = 0; i <= N; i++) {
    const a = raw[Math.min(N, i + 1)];
    const b = raw[Math.max(0, i - 1)];
    let deg = (Math.atan2(a.y - b.y, dir * (a.x - b.x)) * 180) / Math.PI; // measured as if flying right; the bird is mirrored for left
    if (i > 0) { while (deg - prev > 180) deg -= 360; while (deg - prev < -180) deg += 360; }
    ang.push(deg); prev = deg;
  }
  const sm = ang.map((_, i) => {
    let s = 0, c = 0;
    for (let k = -5; k <= 5; k++) { const j = i + k; if (j >= 0 && j <= N) { s += ang[j]; c++; } }
    return s / c;
  });
  return raw.map((pt, i) => {
    const t = pt.t;
    const scale = t < 0.2 ? lerp(0.3, 1.1, easeOut(t / 0.2)) : lerp(1.1, 0.7, (t - 0.2) / 0.8);
    const opacity = t < 0.05 ? t / 0.05 : t > 0.93 ? Math.max(0, (1 - t) / 0.07) : 1;
    return { ...pt, rot: sm[i] - NATIVE_HEADING, scale, opacity };
  });
}


/* After the cut the bird slows right down and wanders around the page. It keeps going until sign-in (then it carries on over the site) or, if nobody signs in,
   after a while it flies out of the window for good (and onGone tells the page, which closes the login). */
const ROAM_MS = 15000; // how long it wanders before it leaves
/* Every bird that is out (hopping out of its letter or wandering) is kept here. At most MAX_BIRDS can be out at the same time. */
const MAX_BIRDS = 10;
const flock = new Set();
const stopAll = () => { [...flock].forEach((e) => e.stop(false)); };
function roam(layer, bird, flap, size, dir, from, v0, onGone, ent) {
  const st = { x: from.x, y: from.y, th: dir > 0 ? 0 : Math.PI, v: v0, tx: 0, ty: 0, nextPick: 0, rot: from.rot, flip: dir, dirT: dir, lf: 0 };
  const born = performance.now();
  let last = born, raf = 0, dead = false, leaving = false;
  const feather = (x, y) => {
    const f = document.createElement('span');
    f.className = 'fly-feather';
    const dx = (Math.random() - 0.5) * 70, dy = 50 + Math.random() * 80, r0 = Math.random() * 360;
    f.style.cssText = `left:${x}px;top:${y}px`;
    layer.appendChild(f);
    f.animate(
      [{ transform: `translate(-50%,-50%) rotate(${r0}deg) scale(${0.7 + Math.random() * 0.6})`, opacity: 0.6 },
       { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${r0 + (Math.random() - 0.5) * 220}deg) scale(0.8)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.3,.6,.4,1)' }
    ).onfinish = () => f.remove();
  };
  const pick = (now) => {
    const W = window.innerWidth, H = window.innerHeight;
    st.tx = 70 + Math.random() * Math.max(10, W - 140);
    st.ty = 70 + Math.random() * Math.max(10, H - 140);
    st.nextPick = now + 4000 + Math.random() * 5000;
  };
  // first target: back into the screen, away from the edge it just reached
  st.tx = window.innerWidth * (dir > 0 ? 0.55 : 0.45); st.ty = window.innerHeight * 0.35; st.nextPick = born + 3500;
  const stop = (fade) => {
    if (dead) return; dead = true; cancelAnimationFrame(raf); flock.delete(ent);
    if (fade) bird.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, fill: 'forwards' }).onfinish = () => bird.remove(); else bird.remove();
  };
  ent.stop = stop;
  const tick = (now) => {
    if (dead) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const want = Math.atan2(st.ty - st.y, st.tx - st.x);
    let d = want - st.th;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const m = (now - born < 1800 ? 3.2 : 2.2) * dt;
    st.th += Math.max(-m, Math.min(m, d));
    if (!leaving && now - born > ROAM_MS) { // time to go: head for the nearest side of the window and keep climbing
      leaving = true;
      const W = window.innerWidth;
      st.tx = st.x < W / 2 ? -size * 3 : W + size * 3;
      st.ty = st.y - Math.min(160, Math.max(40, st.y * 0.4));
    }
    if (!leaving && (Math.hypot(st.tx - st.x, st.ty - st.y) < 90 || now > st.nextPick)) pick(now);
    st.v = lerp(st.v, leaving ? 330 : 120 + Math.sin(now / 1400) * 12, Math.min(1, dt * (leaving ? 1.6 : 3.2))); // brake hard after the pass, then cruise slowly (speed up when leaving)
    st.x += Math.cos(st.th) * st.v * dt; st.y += Math.sin(st.th) * st.v * dt;
    const vx = Math.cos(st.th), vy = Math.sin(st.th);
    if (Math.abs(vx) > 0.2) st.dirT = vx >= 0 ? 1 : -1;
    st.flip += Math.max(-dt * 7, Math.min(dt * 7, st.dirT - st.flip));
    let deg = (Math.atan2(vy, st.dirT * vx) * 180) / Math.PI - NATIVE_HEADING;
    while (deg - st.rot > 180) deg -= 360;
    while (deg - st.rot < -180) deg += 360;
    st.rot += (deg - st.rot) * Math.min(1, dt * 8);
    const sc = lerp(from.scale ?? 0.93, 0.7, Math.min(1, (now - born) / 1500));
    bird.style.transform = `translate(${st.x - size / 2}px, ${st.y - size / 2 + Math.sin(now / 350) * 3}px) scale(${st.flip}, 1) rotate(${st.rot}deg) scale(${sc})`;
    if (now - st.lf > 650) { st.lf = now; feather(st.x, st.y); }
    if (leaving) { // fully out of the window: gone for good
      const W = window.innerWidth, H = window.innerHeight, m = size;
      if (st.x < -m || st.x > W + m || st.y < -m || st.y > H + m) { stop(false); onGone?.(); }
    }
  };
  raf = requestAnimationFrame(tick);
}

function fly(layer, origin, dir, word, onGone) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const size = Math.max(70, Math.min(170, origin.width * 1.05));
  const x0 = origin.left + origin.width / 2;
  const y0 = origin.top + origin.height / 2;
  const DUR = 3450; // medium out of the letter, fast across the word, slow away
  const pts = planFlight(x0, y0, W, H, size, dir, word);

  // ripple where the letter lets go of the bird
  const ring = document.createElement('span');
  ring.className = 'fly-ring';
  ring.style.cssText = `left:${x0}px;top:${y0}px;width:${size}px;height:${size}px`;
  layer.appendChild(ring);
  ring.animate([{ transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0.55 }, { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => ring.remove();

  // the bird: outer = path, inner = wing beat
  const bird = document.createElement('span');
  bird.className = 'fly-bird';
  bird.style.cssText = `width:${size}px;height:${size}px`;
  const flap = document.createElement('span');
  flap.className = 'fly-flap';
  bird.appendChild(flap);
  layer.appendChild(bird);
  // this bird counts as 'out' from now on (the same entry is handed to roam() when the hop is over)
  const ent = {
    stop: () => { bird.getAnimations().forEach((an) => an.cancel()); flap.getAnimations().forEach((an) => an.cancel()); bird.remove(); flock.delete(ent); },
  };
  flock.add(ent);

  // Phase 1 (hop out + the fast pass over the word) is a timed animation. Phase 2 (after the cut) is a slow, free roam that keeps going until sign-in.
  const DP = DUR * SEG.B;
  const passPts = pts.filter((p) => p.t <= SEG.B);
  const last = passPts[passPts.length - 1];
  const passSpeed = (Math.abs(word.right - word.left) / ((DUR * (SEG.B - SEG.A)) / 1000)) * 0.9;
  const frames = passPts.map((p) => ({ offset: p.t / SEG.B, opacity: p.opacity, transform: `translate(${p.x - size / 2}px, ${p.y - size / 2}px) scale(${dir}, 1) rotate(${p.rot}deg) scale(${p.scale})` }));
  // Start already posed at the letter (and invisible), so there is never a frame where the bird sits un-posed in the top-left corner (left:0 / top:0)
  // before the animation takes over; `fill: 'both'` keeps the first pose applied from the very first frame.
  bird.style.opacity = String(frames[0].opacity);
  bird.style.transform = frames[0].transform;
  bird.animate(
    frames,
    { duration: DP, easing: 'linear', fill: 'both' }
  ).onfinish = () => {
    // commit the final pose BEFORE cancelling the animation, otherwise the bird snaps to left:0/top:0 (top-left of the page) for a frame
    bird.style.opacity = String(last.opacity ?? 1);
    bird.style.transform = `translate(${last.x - size / 2}px, ${last.y - size / 2}px) scale(${dir}, 1) rotate(${last.rot}deg) scale(${last.scale})`;
    bird.getAnimations().forEach((an) => an.cancel());
    roam(layer, bird, flap, size, dir, last, passSpeed, onGone, ent);
  };

  // wing beat: fast flapping while taking off and looping, easing into a glide
  const fk = [];
  let phase = 0;
  const M = 160;
  for (let i = 0; i <= M; i++) {
    const t = (i / M) * SEG.B;
    const hz = t < 0.3 ? lerp(8, 6, t / 0.3) : 6;
    phase += (hz * (DP / 1000) * Math.PI * 2) / M;
    const s = 1 - 0.5 * Math.abs(Math.sin(phase));
    fk.push({ offset: i / M, transform: `rotate(45deg) scaleX(${s.toFixed(3)}) rotate(-45deg) translateY(${(Math.sin(phase) * -2).toFixed(2)}%)` });
  }
  flap.animate(fk, { duration: DP, easing: 'linear', fill: 'both' }).onfinish = () => {
    flap.getAnimations().forEach((an) => an.cancel());
    flap.animate(
      [{ transform: 'rotate(45deg) scaleX(1) rotate(-45deg)' }, { transform: 'rotate(45deg) scaleX(0.55) rotate(-45deg) translateY(-2%)' }],
      { duration: 320, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }
    );
  };

  // a few feathers drift off along the way
  for (let k = 0; k < 8; k++) {
    const t = 0.06 + k * 0.05;
    const pt = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))];
    setTimeout(() => {
      const f = document.createElement('span');
      f.className = 'fly-feather';
      const dx = (Math.random() - 0.5) * 70;
      const dy = 50 + Math.random() * 80;
      const r0 = Math.random() * 360;
      f.style.cssText = `left:${pt.x}px;top:${pt.y}px`;
      layer.appendChild(f);
      f.animate(
        [{ transform: `translate(-50%,-50%) rotate(${r0}deg) scale(${0.7 + Math.random() * 0.6})`, opacity: 0.6 },
         { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${r0 + (Math.random() - 0.5) * 220}deg) scale(0.8)`, opacity: 0 }],
        { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.3,.6,.4,1)' }
      ).onfinish = () => f.remove();
    }, t * DUR);
  }
  return DP;
}

export default function LoginPage() {
  const [user, setUser] = useState(null);       // null until N×3
  const [panel, setPanel] = useState(false);    // password field visible
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(0);
  const [away, setAway] = useState(-1);         // index of the letter the bird flew out of
  const [split, setSplit] = useState(false);     // the two halves of the word have parted
  const [name, setName] = useState('');          // the name shown in the gap (kept while the gap closes again)
  const [uploadFor, setUploadFor] = useState(null); // 'pratik' while the secret upload window is open
  const [local, setLocal] = useState(false);     // no env attached: browser-only local mode
  useEffect(() => setLocal(isLocalMode()), []);
  const [birdGone, setBirdGone] = useState(false); // the bird has flown out of the window: no birds left
  const [joined, setJoined] = useState(true);     // the two halves of the word are together and at rest
  const [closing, setClosing] = useState(false);   // the password box is sliding away
  const closingRef = useRef(false);
  const birdId = useRef(0);     // id of the newest bird: only that bird leaving closes the login

  const layer = useRef(null);
  const wordRef = useRef(null);
  const panelRef = useRef(null);
  const letterEls = useRef([]);   // top half of each letter
  const letterEls2 = useRef([]);  // bottom half of each letter
  const clicks = useRef({ letter: '', n: 0, t: 0 });
  const timers = useRef([]);
  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.current.push(id); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); stopAll(); }, []);

  const tap = (i) => {
    const letter = WORD[i];
    const el = letterEls.current[i];
    if (uploadFor) return;
    if (user && !closingRef.current) return; // the letters work again as soon as the login starts closing
    for (const e of [el, letterEls2.current[i]]) {
      e?.animate(
        [{ transform: 'none' }, { transform: 'translateY(4px) scale(1.04, 0.95)', offset: 0.3 }, { transform: 'translateY(-6px) scale(0.98, 1.04)', offset: 0.65 }, { transform: 'none' }],
        { duration: 340, easing: 'cubic-bezier(.3,.7,.3,1)' }
      );
    }
    const c = clicks.current;
    const now = Date.now();
    if (c.letter === letter && now - c.t < 1800) c.n += 1; else { c.letter = letter; c.n = 1; }
    c.t = now;
    if (c.n < TAPS) return;
    c.n = 0;
    if (UPLOAD[letter]) { setUploadFor(UPLOAD[letter]); return; } // E x3 / S x3: the secret uploader
    const who = WHO[letter];
    if (!who) return;
    if (closingRef.current) { // tapped again while the login was still closing: cancel the closing and start over
      timers.current.forEach(clearTimeout); timers.current = [];
      closingRef.current = false;
      setClosing(false); setPanel(false); setSplit(false); setShow(false);
    }
    setUser(who);
    setName(USERS[who].name);
    setError('');
    setPassword('');
    setAway(i);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // no animation wanted, or ten birds are already out: the login just opens, without a new bird
    if (reduced || !layer.current || !el || flock.size >= MAX_BIRDS) { setSplit(true); setPanel(true); setAway(-1); return; }
    const dir = DIR[letter] || 1;
    const word = wordRef.current.getBoundingClientRect();
    // a new bird comes out; the birds that are already out keep flying (up to MAX_BIRDS at the same time)
    const id = ++birdId.current;
    setBirdGone(false);
    const dur = fly(layer.current, el.getBoundingClientRect(), dir, word, () => { if (id === birdId.current) setBirdGone(true); }); // only the newest bird leaving closes the login
    const pass1 = dur * SEG.B;
    later(() => setSplit(true), pass1);               // the bird has crossed the whole word: top and bottom halves part
    later(() => setPanel(true), pass1 + 1300);        // then the password field
    later(() => setAway(-1), Math.min(dur, 2600));
    // (the bird stays out, slowly roaming the page, until it leaves by itself)
  };

  // the halves count as 'joined' again only after they have finished closing (the layer transition is 1.7 s)
  useEffect(() => {
    if (split) { setJoined(false); return undefined; }
    const id = setTimeout(() => setJoined(true), 1800);
    return () => clearTimeout(id);
  }, [split]);

  /* Closing, in order: the password box slides away, then the two halves of the word glide back together while the name fades, then the name is removed. */
  const reset = () => {
    if (busy || closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    clicks.current = { letter: '', n: 0, t: 0 };
    later(() => { setPanel(false); setClosing(false); setPassword(''); setError(''); setShow(false); setAway(-1); setSplit(false); }, 460);
    later(() => { setUser(null); setName(''); closingRef.current = false; }, 460 + 1850);
  };

  // no birds left: the login closes by itself (never while a password is typed or being checked; it closes as soon as the box is empty)
  useEffect(() => {
    if (birdGone && panel && !password && !busy) { setBirdGone(false); reset(); }
  });

  // Esc, or a click outside the password box (while it is empty), goes back to the plain word
  useEffect(() => {
    if (!panel) return;
    const onKey = (e) => { if (e.key === 'Escape') reset(); };
    const onDown = (e) => { if (!password && panelRef.current && !panelRef.current.contains(e.target)) reset(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  });

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !password || !user) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, password }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Could not sign in. Try again.'); setShake((s) => s + 1); setBusy(false); return; }
      try { if (flock.size > 0) sessionStorage.setItem('nest-bird-intro', '1'); } catch (e2) { /* private mode */ }
      const next = new URLSearchParams(window.location.search).get('next');
      const dest = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
      window.location.assign(dest);
    } catch (err) {
      setError('No connection. Try again.');
      setShake((s) => s + 1);
      setBusy(false);
    }
  };

  return (
    <div className="lg">
      <div className="lg-pattern" aria-hidden="true" />
      <div className="lg-fly" ref={layer} aria-hidden="true" />

      <h1 className="sr-only">Nest</h1>
      <div className="lg-stage">
        <div className={`lg-word ${split ? 'split' : ''} ${joined ? 'joined' : ''}`} ref={wordRef} aria-hidden="true">
          {['top', 'bot'].map((part) => (
            <span key={part} className={`lg-layer lg-${part}`}>
              {WORD.map((ch, i) => (
                <button key={ch} type="button" tabIndex={-1} className={`lg-letter ${away === i ? 'gone' : ''}`} style={{ '--i': i }}
                  ref={(el) => { (part === 'top' ? letterEls : letterEls2).current[i] = el; }} onClick={() => tap(i)}>{ch}</button>
              ))}
            </span>
          ))}
          {name && <span className="lg-name">{name}</span>}
        </div>

        {panel && user && (
          <form className={`lg-panel ${closing ? 'out' : ''}`} ref={panelRef} onSubmit={submit} noValidate>
            <input className="sr-only" type="text" name="username" value={user} readOnly autoComplete="username" tabIndex={-1} aria-hidden="true" />
            <div className={`lg-field ${shake ? 'shake' : ''}`} key={shake}>
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }}
                placeholder={local ? LOCAL_PLACEHOLDER : 'Password'} aria-label={`Password for ${USERS[user].name}`} autoComplete="current-password" autoFocus
                aria-invalid={Boolean(error)} aria-describedby={error ? 'lg-err' : undefined} />
              <button type="button" className="lg-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                <Icon name={show ? 'eyeoff' : 'eye'} size={18} />
              </button>
              <button type="submit" className="lg-go" disabled={busy || !password} aria-label="Sign in">
                {busy ? <span className="lg-spin" /> : <Icon name="arrow" size={19} strokeWidth={2.4} />}
              </button>
            </div>
            <p className="lg-err" id="lg-err" role="alert">{error}</p>
          </form>
        )}
      </div>

      {local && (
        <p className="lg-local" role="note">
          <b>Local mode</b> · no server is attached, so everything you add is saved only in this browser.
          <span>Tap the letter <b>N</b> three times, then type the password shown in the box.</span>
        </p>
      )}

      {uploadFor && <GuestUploadDialog who={uploadFor} onClose={() => { setUploadFor(null); clicks.current = { letter: '', n: 0, t: 0 }; }} />}
    </div>
  );
}