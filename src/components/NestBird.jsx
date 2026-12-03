'use client';
import { useEffect, useRef } from 'react';

/* The Nest bird (original look). Click the bird logo in the left panel: it bursts out of the panel and wanders around the whole site (it keeps flying when you change page).
   Click the "Nest" word and it loops back and lands in its place, with the same wing-beat / feather flight as the login page.
   Roaming moves: loop-the-loop, barrel roll, dive + pull-up, glide, hover, zig-zag, chase the cursor. It always stays inside the window. */
const S = 64;               // bird size while flying (px)
const NATIVE = -28;         // /nest-icon.svg faces up-right (degrees, CSS y-down)
const KEY = 'nest-bird';
const INTRO = 'nest-bird-intro'; // set by the login page: the bird follows you in, roams for a while, then is gone
const STAY = 25000;
const MARGIN = 44;          // the bird centre never goes closer than this to a window edge
const EDGE = 120;           // when flying outwards inside this zone it turns back
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isOut = () => document.documentElement.dataset.bird === 'out';

/* called from the logo / the "Nest" word */
export function releaseBird(e) {
  e.preventDefault();
  if (isOut() || reduced()) return;
  window.dispatchEvent(new CustomEvent('nest-bird:out', { detail: e.currentTarget.getBoundingClientRect() }));
}
export function callBirdHome(e) {
  if (!isOut()) return; // bird is home: "Nest" is a normal link to the home page
  e.preventDefault();
  window.dispatchEvent(new Event('nest-bird:home'));
}

/* the way back: a loop-the-loop in the middle, then a soft landing exactly on the logo (path kept inside the window) */
function planReturn(x0, y0, x1, y1, W, H, s0, s1) {
  const dir = x1 >= x0 ? 1 : -1;
  const R = Math.min(W, H) * 0.1;
  const N = 140;
  const raw = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = easeInOut(t);
    let x = lerp(x0, x1, p);
    let y = lerp(y0, y1, p) - Math.sin(p * Math.PI) * H * 0.07;
    const u = clamp((t - 0.12) / 0.4, 0, 1);
    if (u > 0 && u < 1) { const a = u * Math.PI * 2; x += dir * R * Math.sin(a); y -= R * (1 - Math.cos(a)); }
    raw.push({ t, x: clamp(x, 24, W - 24), y: clamp(y, 24, H - 24) });
  }
  const ang = [];
  let prev = 0;
  for (let i = 0; i <= N; i++) {
    const a = raw[Math.min(N, i + 1)], b = raw[Math.max(0, i - 1)];
    let deg = (Math.atan2(a.y - b.y, dir * (a.x - b.x)) * 180) / Math.PI;
    if (i > 0) { while (deg - prev > 180) deg -= 360; while (deg - prev < -180) deg += 360; }
    ang.push(deg); prev = deg;
  }
  const sm = ang.map((_, i) => { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { const j = i + k; if (j >= 0 && j <= N) { s += ang[j]; c++; } } return s / c; });
  return raw.map((pt, i) => {
    const t = pt.t;
    const land = easeInOut(clamp((t - 0.82) / 0.18, 0, 1));
    return { ...pt, rot: lerp(sm[i] - NATIVE, 0, land), sx: lerp(dir, 1, land), scale: lerp(s0, s1, easeInOut(clamp((t - 0.35) / 0.65, 0, 1))) };
  });
}

export default function NestBird() {
  const layer = useRef(null);

  useEffect(() => {
    const L = layer.current;
    if (!L) return undefined;
    let raf = 0, bird = null, last = 0;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); };
    const s = {
      mode: 'idle', x: 0, y: 0, th: 0, v: 0, vT: 140, turn: 2.2, tx: 0, ty: 0, born: 0, from: 1, takeoff: false, scale: 1, lf: 0, nextPick: 0,
      until: 0, loopLeft: 0, loopDir: -1, dirT: 1, flip: 1, rot: null, entered: false,
      man: null, nextMan: 0, lastMan: '', spinLeft: 0, roll: 0, zs: 1, zt: 0, mx: -1, my: -1, mt: 0,
    };
    const mark = (v) => { if (v) document.documentElement.dataset.bird = 'out'; else delete document.documentElement.dataset.bird; };
    const store = (v) => { try { if (v) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ } };

    const makeBird = () => {
      const b = document.createElement('span');
      b.className = 'fly-bird';
      b.style.cssText = `width:${S}px;height:${S}px;opacity:1`; // .fly-bird is opacity:0 in the login CSS, so it must be shown explicitly
      const f = document.createElement('span');
      f.className = 'fly-flap';
      b.appendChild(f);
      L.appendChild(b);
      b._fa = f.animate(
        [{ transform: 'rotate(45deg) scaleX(1) rotate(-45deg)' }, { transform: 'rotate(45deg) scaleX(0.55) rotate(-45deg) translateY(-2%)' }],
        { duration: 250, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }
      );
      return b;
    };
    const ring = (x, y, size) => {
      const r = document.createElement('span');
      r.className = 'fly-ring';
      r.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
      L.appendChild(r);
      r.animate([{ transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0.55 }, { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => r.remove();
    };
    const feather = (x, y) => {
      const f = document.createElement('span');
      f.className = 'fly-feather';
      const dx = (Math.random() - 0.5) * 70, dy = 50 + Math.random() * 80, r0 = Math.random() * 360;
      f.style.cssText = `left:${x}px;top:${y}px`;
      L.appendChild(f);
      f.animate(
        [{ transform: `translate(-50%,-50%) rotate(${r0}deg) scale(${0.7 + Math.random() * 0.6})`, opacity: 0.6 },
         { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${r0 + (Math.random() - 0.5) * 220}deg) scale(0.8)`, opacity: 0 }],
        { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.3,.6,.4,1)' }
      ).onfinish = () => f.remove();
    };

    const pick = (now) => {
      const W = window.innerWidth, H = window.innerHeight;
      s.tx = MARGIN + 30 + Math.random() * Math.max(10, W - 2 * (MARGIN + 30));
      s.ty = MARGIN + 30 + Math.random() * Math.max(10, H - 2 * (MARGIN + 30));
      s.nextPick = now + 4000 + Math.random() * 5000;
    };

    /* a new "trick": picked at random, only the ones that fit the room the bird has */
    const startMan = (now, W, H) => {
      const pool = ['roll', 'glide', 'hover', 'zig'];
      if (s.x > 160 && s.x < W - 160 && s.y > 160 && s.y < H - 160) pool.push('loop');
      if (s.y < H * 0.5 && H > 420) pool.push('dive');
      if (s.mx >= 0 && now - s.mt < 4000) pool.push('curious');
      const opts = pool.filter((t) => t !== s.lastMan);
      const type = opts[(Math.random() * opts.length) | 0];
      s.lastMan = type;
      const right = Math.cos(s.th) >= 0;
      s.man = { type, at: now, until: now + 2400 };
      if (type === 'loop') { s.loopLeft = Math.PI * 2; s.loopDir = right ? -1 : 1; s.dirT = right ? 1 : -1; }
      if (type === 'roll') s.spinLeft = Math.PI * 2;
      if (type === 'dive') { s.man.until = now + 2300; ring(s.x, s.y, 36); }
      if (type === 'glide') s.man.until = now + 2600;
      if (type === 'hover') s.man.until = now + 1800;
      if (type === 'zig') { s.man.until = now + 2600; s.zt = 0; s.zs = Math.random() < 0.5 ? 1 : -1; }
      if (type === 'curious') s.man.until = now + 3400;
    };
    const endMan = (now) => { s.man = null; s.spinLeft = 0; s.roll = 0; s.nextMan = now + 2200 + Math.random() * 3500; };

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = window.innerWidth, H = window.innerHeight;
      if (!s.entered && s.x > MARGIN - 10 && s.x < W - MARGIN + 10 && s.y > MARGIN - 10 && s.y < H - MARGIN + 10) s.entered = true;

      /* defaults, then the current trick overrides them */
      s.vT = 140 + Math.sin(now / 1400) * 12; s.turn = 2.2;
      let rate = 1, dive = false;
      const m = s.man;
      if (s.entered && m) {
        const el = now - m.at;
        if (m.type === 'dive') {
          dive = true;
          if (el < 1000) { s.tx = clamp(s.x + s.dirT * 150, MARGIN, W - MARGIN); s.ty = H - 150; s.vT = 300; s.turn = 3.6; rate = 0.3; }
          else { s.tx = clamp(s.x + s.dirT * 200, MARGIN, W - MARGIN); s.ty = H * 0.25; s.vT = 230; s.turn = 3.4; rate = 1.8; }
        } else if (m.type === 'glide') { s.vT = 115; s.turn = 1.2; rate = 0.15; }
        else if (m.type === 'hover') { s.vT = 22; s.turn = 1.4; rate = 2.6; }
        else if (m.type === 'curious') {
          s.tx = clamp(s.mx, MARGIN, W - MARGIN); s.ty = clamp(s.my, MARGIN, H - MARGIN);
          s.vT = clamp(Math.hypot(s.tx - s.x, s.ty - s.y) * 1.2 + 40, 40, 220); rate = 1.3;
        } else if (m.type === 'zig') {
          s.vT = 220; s.turn = 6; rate = 1.4; s.zt += dt;
          if (s.zt > 0.45) { s.zt = 0; s.zs = -s.zs; }
          const a = s.th + s.zs * 1.1;
          s.tx = clamp(s.x + Math.cos(a) * 200, MARGIN, W - MARGIN); s.ty = clamp(s.y + Math.sin(a) * 200, MARGIN, H - MARGIN);
        }
        if (m.type === 'loop') rate = 1.5;
        if (m.type === 'loop' ? s.loopLeft <= 0 : m.type === 'roll' ? s.spinLeft <= 0 : now > m.until) endMan(now);
      } else if (s.entered && now > s.nextMan && s.loopLeft <= 0) startMan(now, W, H);

      /* never leave the window: heading outwards near an edge -> turn back towards the middle */
      if (s.entered && s.loopLeft <= 0) {
        const cx = Math.cos(s.th), cy = Math.sin(s.th);
        if ((s.x < EDGE && cx < 0) || (s.x > W - EDGE && cx > 0) || (s.y < EDGE && cy < 0) || (s.y > H - EDGE && cy > 0)) {
          s.tx = W / 2; s.ty = H / 2; s.turn = Math.max(s.turn, 3.8);
        }
      }

      if (s.loopLeft > 0) { // one proper loop-the-loop (turn direction is fixed for the whole loop)
        const w = 2.6 * dt;
        s.th += s.loopDir * w;
        s.loopLeft -= w;
        rate = 1.5;
      } else {
        const want = Math.atan2(s.ty - s.y, s.tx - s.x);
        let d = want - s.th;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const mx = s.turn * dt;
        s.th += clamp(d, -mx, mx);
        if (!s.man && (Math.hypot(s.tx - s.x, s.ty - s.y) < 90 || now > s.nextPick)) pick(now);
      }
      s.v = lerp(s.v, s.vT, Math.min(1, dt * (dive ? 3 : 1.5)));
      s.x += Math.cos(s.th) * s.v * dt;
      s.y += Math.sin(s.th) * s.v * dt;

      /* hard guard: bounce off the window edges (only once the bird has flown in) */
      if (s.entered) {
        if (s.x < MARGIN) { s.x = MARGIN; if (Math.cos(s.th) < 0) s.th = Math.PI - s.th; }
        else if (s.x > W - MARGIN) { s.x = W - MARGIN; if (Math.cos(s.th) > 0) s.th = Math.PI - s.th; }
        if (s.y < MARGIN) { s.y = MARGIN; if (Math.sin(s.th) < 0) s.th = -s.th; }
        else if (s.y > H - MARGIN) { s.y = H - MARGIN; if (Math.sin(s.th) > 0) s.th = -s.th; }
      }

      const vx = Math.cos(s.th), vy = Math.sin(s.th);
      if (s.loopLeft <= 0 && Math.abs(vx) > 0.2) s.dirT = vx >= 0 ? 1 : -1; // small dead-zone near straight up / down: no flicker
      s.flip += clamp(s.dirT - s.flip, -dt * 7, dt * 7);                   // the bird turns around smoothly instead of snapping
      let deg = (Math.atan2(vy, s.dirT * vx) * 180) / Math.PI - NATIVE;
      if (s.rot === null) s.rot = deg;
      while (deg - s.rot > 180) deg -= 360;
      while (deg - s.rot < -180) deg += 360;
      s.rot += (deg - s.rot) * Math.min(1, dt * 12);

      let sq = 1; // barrel roll: the bird flips over its own flight axis
      if (s.spinLeft > 0) { const w = 7 * dt; s.roll += w; s.spinLeft -= w; sq = Math.cos(s.roll); if (Math.abs(sq) < 0.07) sq = sq < 0 ? -0.07 : 0.07; }

      if (s.until && now > s.until) { s.until = 0; goHome(5200, true); return; } // login bird: time is up, fly home and land (slowly)
      s.scale = s.takeoff ? lerp(s.from, 1, easeOut(Math.min(1, (now - s.born) / 900))) : 1;
      const bob = Math.sin(now / 350) * 3;
      bird.style.transform = `translate(${s.x - S / 2}px, ${s.y - S / 2 + bob}px) scale(${s.flip}, 1) rotate(${s.rot}deg) rotate(${NATIVE}deg) scale(1, ${sq}) rotate(${-NATIVE}deg) scale(${s.scale})`;
      if (bird._fa) bird._fa.updatePlaybackRate(rate);
      if (now - s.lf > (dive ? 120 : 650)) { s.lf = now; feather(s.x, s.y); }
    };

    const lose = () => { // the bird has had its fun: it fades out and is gone (the logo comes back)
      cancelAnimationFrame(raf);
      s.mode = 'gone';
      const b = bird;
      mark(false); store(false);
      b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1400, fill: 'forwards' }).onfinish = () => { b.remove(); if (bird === b) bird = null; s.mode = 'idle'; };
    };

    const start = (cx, cy, logoPx, takeoff, limited) => {
      bird = makeBird();
      const now = performance.now();
      s.mode = 'roam'; s.x = cx; s.y = cy; s.v = 70; s.born = now; s.takeoff = takeoff; s.from = Math.max(0.3, logoPx / S);
      s.th = takeoff ? -Math.PI / 3 : (cx < window.innerWidth / 2 ? 0 : Math.PI);
      s.lf = now; s.nextMan = now + 3500; s.loopLeft = 0; s.spinLeft = 0; s.roll = 0; s.man = null; s.lastMan = ''; s.entered = false;
      s.rot = null; s.dirT = Math.cos(s.th) >= 0 ? 1 : -1; s.flip = s.dirT;
      pick(now);
      last = now;
      s.until = limited ? now + STAY : 0;
      mark(true); if (!limited) store(true);
      if (takeoff) { ring(cx, cy, logoPx * 1.6); for (let k = 0; k < 6; k++) later(() => feather(cx, cy), k * 90); }
      raf = requestAnimationFrame(tick);
    };

    const onOut = (e) => {
      if (s.mode !== 'idle' || reduced()) return;
      const r = e.detail;
      start(r.left + r.width / 2, r.top + r.height / 2, r.width, true);
    };

    const goHome = (DUR, auto) => {
      if (s.mode !== 'roam' || !bird) return;
      const W = window.innerWidth, H = window.innerHeight;
      const logo = [...document.querySelectorAll('.logo')].find((el) => el.getBoundingClientRect().width > 0);
      if (auto && !logo) { lose(); return; } // no visible logo to land on (e.g. panel hidden): just fade out
      cancelAnimationFrame(raf);
      s.mode = 'home';
      const r = logo ? logo.getBoundingClientRect() : { left: 40, top: 40, width: 36, height: 36 };
      const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
      const pts = planReturn(s.x, s.y, tx, ty, W, H, s.scale, r.width / S);
      const b = bird;
      b._fa?.updatePlaybackRate(1.6);
      b.animate(
        pts.map((p) => ({ offset: p.t, transform: `translate(${p.x - S / 2}px, ${p.y - S / 2}px) scale(${p.sx}, 1) rotate(${p.rot}deg) scale(${p.scale})` })),
        { duration: DUR, easing: 'linear', fill: 'forwards' }
      ).onfinish = () => {
        b.remove(); bird = null; s.mode = 'idle';
        mark(false); store(false);
        ring(tx, ty, r.width * 1.8);
        for (let k = 0; k < 5; k++) feather(tx, ty);
        logo?.animate([{ transform: 'scale(0.7) rotate(-10deg)' }, { transform: 'scale(1.18) rotate(6deg)', offset: 0.55 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,.7,.3,1)' });
      };
      for (let k = 0; k < 10; k++) {
        const t = 0.05 + k * 0.08;
        const pt = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))];
        later(() => feather(pt.x, pt.y), t * DUR);
      }
    };

    const onHome = () => goHome(2600, false);

    const onMove = (e) => { s.mx = e.clientX; s.my = e.clientY; s.mt = performance.now(); };

    window.addEventListener('nest-bird:out', onOut);
    window.addEventListener('nest-bird:home', onHome);
    window.addEventListener('pointermove', onMove, { passive: true });

    // the bird was out before a reload: it flies back in from the screen edge
    let wasOut = false;
    try { wasOut = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* ignore */ }
    let intro = false;
    try { intro = sessionStorage.getItem(INTRO) === '1'; sessionStorage.removeItem(INTRO); } catch (e) { /* ignore */ }
    if (!reduced()) {
      if (intro) start(-40, 80 + Math.random() * Math.max(10, window.innerHeight - 160), 36, false, true);
      else if (wasOut) start(-40, 80 + Math.random() * Math.max(10, window.innerHeight - 160), 36, false);
    }

    return () => {
      window.removeEventListener('nest-bird:out', onOut);
      window.removeEventListener('nest-bird:home', onHome);
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      L.replaceChildren();
      delete document.documentElement.dataset.bird;
    };
  }, []);

  return <div className="lg-fly nest-bird-layer" ref={layer} aria-hidden="true" />;
}