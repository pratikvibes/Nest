/* The Nest flock transition.
   Sign in : a huge flock of birds sweeps over the whole screen from bottom-left to top-right (45 degrees) and a dark curtain follows it.
             When the screen is covered the home page loads, and a second flock carries the curtain away the same way, revealing the page.
   Sign out: the same, but from top-right to bottom-left.
   The page is reloaded in between, so a tiny flag in sessionStorage tells the next page to start covered and then reveal itself
   (an inline script in layout.jsx hides the first paint behind html[data-tx] until this code takes over). */

const FLAG = 'nest-tx';
const SQ = Math.SQRT1_2;
const CURTAIN = '#0b0b0b'; // must match html[data-tx]::after in 19-transition.css
const VEIL = '#2a2a2a';
const EASE = 'cubic-bezier(.55, .05, .25, 1)';
const rnd = (a, b) => a + Math.random() * (b - a);

export const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
};

function div(cls, parent, css) {
  const e = document.createElement('div');
  e.className = cls;
  if (css) e.style.cssText = css;
  if (parent) parent.appendChild(e);
  return e;
}

export function clearTransition() {
  document.querySelectorAll('.tx-root, .tx-birds').forEach((n) => n.remove());
}

/* mode: 'cover' (screen goes dark behind the flock) or 'reveal' (the curtain leaves behind the flock).
   dir : 'up' = bottom-left to top-right, 'down' = top-right to bottom-left. Returns a promise that resolves when it is over. */
function run(mode, dir, ms) {
  clearTransition();
  const W = window.innerWidth;
  const H = window.innerHeight;
  const L = (W + H) * SQ;                                  // length of the screen measured along a 45 degree line
  const F = Math.max(90, Math.min(230, Math.min(W, H) * 0.24)); // soft edge of the curtain
  const theta = dir === 'up' ? -45 : 135;                  // the frame's +x axis points the way the flock flies
  const frameCss = `transform:translate(${W / 2}px,${H / 2}px) rotate(${theta}deg)`;
  const cover = mode === 'cover';

  const root = div('tx-root');
  root.setAttribute('aria-hidden', 'true');
  const frame = div('tx-frame', root, frameCss);

  // two veils: a lighter one at the front, the dark curtain right behind it
  const sw = L + 2 * F + 60;
  const sh = L + 80;
  const mask = cover
    ? `linear-gradient(to right, #000 calc(100% - ${F}px), transparent)`
    : `linear-gradient(to left, #000 calc(100% - ${F}px), transparent)`;
  const slab = (color, op) => div('tx-slab', frame,
    `left:${cover ? -sw : 0}px;top:${-sh / 2}px;width:${sw}px;height:${sh}px;background:${color};opacity:${op};-webkit-mask-image:${mask};mask-image:${mask}`);
  const veil = slab(VEIL, 0.9);
  const main = slab(CURTAIN, 1);

  const s0 = cover ? -L / 2 : -L / 2 - F;
  const s1 = cover ? L / 2 + F : L / 2;
  const at = (x) => `translateX(${x}px)`;
  main.style.transform = veil.style.transform = at(s0);
  const slabAnim = (node, delay, dur) => node.animate([{ transform: at(s0) }, { transform: at(s1) }], { duration: dur, delay, easing: EASE, fill: 'both' });
  // the veil is always on the side of the curtain that meets the page
  slabAnim(veil, cover ? 0 : ms * 0.12, ms * 0.88);
  slabAnim(main, cover ? ms * 0.12 : 0, ms * 0.88);

  // the flock (white birds; "difference" blending makes them dark on the light page and light on the dark curtain)
  const bRoot = div('tx-birds');
  bRoot.setAttribute('aria-hidden', 'true');
  const bFrame = div('tx-frame', bRoot, frameCss);
  const count = Math.round(Math.max(46, Math.min(170, (W * H) / 8500)));
  const base = Math.max(20, Math.min(54, Math.min(W, H) * 0.05));
  const flip = dir === 'down' ? ' scaleY(-1)' : '';
  for (let i = 0; i < count; i++) {
    const size = base * (0.5 + 1.6 * Math.pow(Math.random(), 1.7));
    const depth = (size / base - 0.5) / 1.6;               // 0 far / small ... 1 near / big
    const m = size;
    const a0 = (cover ? -L / 2 : -L / 2 - F) - m - rnd(0, L * 0.5);
    const a1 = (cover ? L / 2 + F : L / 2) + m + rnd(0, L * 0.5);
    const b0 = rnd(-L / 2 - size * 0.3, L / 2 + size * 0.3);
    const wob = size * rnd(0.15, 0.55);
    const ph = rnd(0, Math.PI * 2);
    const ang = 28 + rnd(-7, 7);                           // the bird art faces 28 degrees above the x axis
    const delay = rnd(0, 0.08) * ms;
    const dur = Math.min(ms - delay, ms * (0.92 - 0.14 * depth));
    const kf = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      kf.push({ offset: t, transform: `translate(${(a0 + (a1 - a0) * t).toFixed(1)}px,${(b0 + wob * Math.sin(ph + t * Math.PI * 3)).toFixed(1)}px) rotate(${ang.toFixed(1)}deg)${flip}` });
    }
    const bird = div('tx-bird', bFrame, `left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;opacity:${(0.5 + 0.5 * depth).toFixed(2)};transform:${kf[0].transform}`);
    const wing = div('tx-wing', bird, `animation-duration:${rnd(0.2, 0.34).toFixed(2)}s;animation-delay:-${rnd(0, 0.3).toFixed(2)}s`);
    void wing;
    bird.animate(kf, { duration: dur, delay, easing: EASE, fill: 'both' });
  }

  document.body.appendChild(root);
  document.body.appendChild(bRoot);

  return new Promise((resolve) => {
    setTimeout(() => {
      if (!cover) clearTransition();
      resolve();
    }, ms + 60);
  });
}

const duration = (cover) => {
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  return cover ? (small ? 1050 : 1300) : (small ? 950 : 1200);
};

/* before leaving the page: the flock covers the screen. The returned promise resolves once everything is dark. */
export function coverScreen(dir) {
  if (reducedMotion()) return Promise.resolve();
  return run('cover', dir, duration(true));
}

/* tells the next page to start covered and then reveal itself, flying the same way */
export function armTransition(dir) {
  if (reducedMotion()) return;
  try { sessionStorage.setItem(FLAG, JSON.stringify({ d: dir, t: Date.now() })); } catch (e) { /* private mode: no reveal, the page just shows */ }
}

/* the new page: runs once after it has loaded (called from Shell) */
export function bootReveal() {
  const html = document.documentElement;
  let dir = null;
  try {
    const raw = sessionStorage.getItem(FLAG);
    if (raw) {
      sessionStorage.removeItem(FLAG);
      const o = JSON.parse(raw);
      if (Date.now() - o.t < 20000 && (o.d === 'up' || o.d === 'down')) dir = o.d;
    }
  } catch (e) { /* ignore */ }
  if (!dir || reducedMotion()) { html.removeAttribute('data-tx'); return; }
  const p = run('reveal', dir, duration(false));  // the curtain is in place before the gate is lifted
  html.removeAttribute('data-tx');
  return p;
}

/* coming back with the browser's Back button: never show a stuck curtain */
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', (e) => { if (e.persisted) { clearTransition(); document.documentElement.removeAttribute('data-tx'); } });
}