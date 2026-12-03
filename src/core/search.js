/* Search for photos: by event name, circle, date or person.
   Every word you type must match somewhere (event, circle, who added it, caption, file name or the date), so "paris 2023" or "aarav oct" both work.
   Dates can be typed as 2026-10-29, 29 Oct 2026, 29 October, Oct 2026, 29/10/2026 (day first), 10/2026, a year, a weekday or a month. */
import { MONTHS } from './utils';

const LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const pad = (n) => String(n).padStart(2, '0');

/* One lower-case line of text per photo. */
export function photoSearchText(p, { albumMap, photoCircles, circleName, ownerName }) {
  const al = p.albumId ? albumMap.get(p.albumId) : null;
  const day = String(p.takenAt || '').slice(0, 10);
  const parts = [al ? al.title : 'lobby', al ? (al.type === 'event' ? 'event' : 'random day') : '', p.caption, p.name, ownerName(p)];
  for (const id of photoCircles.get(p.id) || []) parts.push(circleName(id));
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const d = new Date(`${day}T00:00:00Z`);
    const mi = d.getUTCMonth();
    parts.push(day, `${d.getUTCDate()} ${MONTHS[mi]} ${d.getUTCFullYear()}`, `${d.getUTCDate()} ${LONG[mi]} ${d.getUTCFullYear()}`, LONG[mi], MONTHS[mi], DAYS[d.getUTCDay()], `${pad(d.getUTCDate())}/${pad(mi + 1)}/${d.getUTCFullYear()}`);
  }
  return parts.filter(Boolean).join(' | ').toLowerCase();
}

/* Turns what was typed into the words to look for. A typed date becomes the matching ISO piece (29/10/2026 -> 2026-10-29). */
export function searchTerms(query) {
  return String(query || '').toLowerCase().split(/\s+/).map((w) => w.trim()).filter(Boolean).map((w) => {
    let m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(w);
    if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    m = /^(\d{1,2})[/.\-](\d{4})$/.exec(w);
    if (m) return `${m[2]}-${pad(m[1])}`;
    return w;
  });
}

export const matchesAll = (text, terms) => terms.every((t) => text.includes(t));

/* The same for an event / random day (used for starred ones on the Favourites page). */
export function albumSearchText(a, circleNames = []) {
  const d = new Date(`${String(a.date).slice(0, 10)}T00:00:00Z`);
  const ok = !Number.isNaN(d.getTime());
  const parts = [a.title, a.type === 'event' ? 'event' : 'random day', a.description, ...circleNames, String(a.date).slice(0, 10)];
  if (ok) parts.push(`${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, `${d.getUTCDate()} ${LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`, LONG[d.getUTCMonth()], MONTHS[d.getUTCMonth()], `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`);
  return parts.filter(Boolean).join(' | ').toLowerCase();
}
