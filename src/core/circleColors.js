/* Circle colours: preset solids + gradients, and the CSS variables a circle uses.
   (Lives here so CircleDialog, CircleLookDialog and the timeline can all share it.) */

/* The first five are the original theme colours (existing circles keep theirs); the rest are new solids, then ready-made gradients. */
export const SOLIDS = ['var(--terra)', 'var(--sky)', 'var(--rose)', 'var(--ochre)', 'var(--sage)',
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#78716c'];
export const GRADS = [['#f97316', '#ec4899'], ['#06b6d4', '#3b82f6'], ['#10b981', '#3b82f6'], ['#8b5cf6', '#ec4899'],
  ['#f59e0b', '#ef4444'], ['#84cc16', '#14b8a6'], ['#6366f1', '#06b6d4'], ['#f43f5e', '#f59e0b']];
export const CIRCLE_COLORS = [...SOLIDS, ...GRADS.map((g) => g[0])]; // one solid per tint; gradients use their first colour as the solid

/* CSS variables for a circle: --c is its solid colour (rings, highlights), --g its fill (solid or gradient).
   A custom colour ("#a" or "#a,#b") wins over the preset `tint`. */
export function circleVars(c) {
  const col = c?.color;
  if (col) {
    const [a, b] = col.split(',');
    return { '--c': a, '--g': b ? `linear-gradient(135deg, ${a}, ${b})` : a, '--on': onColor(b ? [a, b] : [a]) };
  }
  const i = (c?.tint ?? 0) % CIRCLE_COLORS.length;
  const g = i >= SOLIDS.length ? GRADS[i - SOLIDS.length] : null;
  return {
    '--c': CIRCLE_COLORS[i],
    '--g': g ? `linear-gradient(135deg, ${g[0]}, ${g[1]})` : CIRCLE_COLORS[i],
    /* the first five are theme greys (near-black in light, near-white in dark), so their text flips with the theme */
    '--on': g ? onColor(g) : i < 5 ? 'var(--ink)' : onColor([CIRCLE_COLORS[i]]),
  };
}

/* Text colour that stays readable on a circle's fill in BOTH themes: dark text on light fills, white on the rest. */
function lum(hexColor) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hexColor || '').trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function onColor(list) {
  const l = list.reduce((s, x) => s + lum(x), 0) / list.length;
  return l > 0.42 ? '#111111' : '#ffffff';
}

/* Which part of the circles panel a circle sits in: "people" (anything marked Person) or "other". */
export const isPerson = (c) => !!c && (!!c.builtin || c.kind === 'person');
export const splitCircles = (list) => ({ people: list.filter(isPerson), other: list.filter((c) => !isPerson(c)) });

/* A pleasant random colour: h 0-360, s/l tuned so it is never muddy or neon-harsh. */
const hex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
};
export const randomHex = () => hex(Math.floor(Math.random() * 360), 62 + Math.floor(Math.random() * 20), 48 + Math.floor(Math.random() * 8));
/* { mode: 'preset', tint } | { mode: 'solid', a } | { mode: 'gradient', a, b } */
export function randomLook() {
  const r = Math.random();
  if (r < 0.34) return { mode: 'preset', tint: Math.floor(Math.random() * CIRCLE_COLORS.length) };
  if (r < 0.62) return { mode: 'solid', a: randomHex() };
  const h = Math.floor(Math.random() * 360);
  return { mode: 'gradient', a: hex(h, 72, 54), b: hex((h + 40 + Math.floor(Math.random() * 90)) % 360, 72, 54) };
}