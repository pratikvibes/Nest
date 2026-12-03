export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const TINTS = ['var(--orange)', 'var(--pink)', 'var(--sky)', 'var(--lime)', 'var(--sun)'];

const toDate = (iso) => new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso);

export function fmtDate(iso, withYear = true) {
  if (!iso) return '';
  const d = toDate(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ' ' + d.getUTCFullYear() : ''}`;
}
export function fmtRange(a, b) {
  if (!b || b === a) return fmtDate(a);
  const x = toDate(a), y = toDate(b);
  if (x.getUTCMonth() === y.getUTCMonth() && x.getUTCFullYear() === y.getUTCFullYear()) {
    return `${x.getUTCDate()}–${y.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
  }
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayKey = (iso) => String(iso || '').slice(0, 10);
/* "Sat, 22 Nov 2026" for a day key or a full timestamp */
export function fmtDay(iso) {
  if (!iso) return '';
  const d = toDate(dayKey(iso));
  return `${WEEKDAYS_SHORT[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/* Groups a list that is already sorted into runs of the same day: [{ day, list }] */
export function groupByDay(list) {
  const out = [];
  for (const p of list) {
    const k = dayKey(p.takenAt);
    const last = out[out.length - 1];
    if (last && last.day === k) last.list.push(p); else out.push({ day: k, list: [p] });
  }
  return out;
}
export const monthOf = (iso) => MONTHS[toDate(iso).getUTCMonth()];
export const yearOf = (iso) => toDate(iso).getUTCFullYear();
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seeded(seed) {
  let a = typeof seed === 'number' ? seed : hash(String(seed));
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function fmtDur(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
