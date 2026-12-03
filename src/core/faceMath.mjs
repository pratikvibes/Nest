/* The maths behind "who is this": compact face fingerprints, distances, and which person a face belongs to.
   No browser or React in here, so it can be tested on its own (tests/faces.test.mjs). */

/* ---- tuning (face-api's own advice is ~0.6 for "same person"; we stay stricter so two people are not mixed up) ---- */
export const MATCH = 0.5;      // a new face joins a person when its closest few faces are this near
export const TIDY = 0.42;      // two unnamed groups this near each other (by their averages) are the same person
export const MIN_GROUP = 2;    // a group with fewer photos than this waits in "Other faces"

/* ---- fingerprints: 128 numbers squeezed to one byte each, as base64 (172 characters) ---- */
const SCALE = 250;
export function encodeEmb(vec) {
  const bytes = new Int8Array(128);
  for (let i = 0; i < 128; i += 1) bytes[i] = Math.max(-127, Math.min(127, Math.round(vec[i] * SCALE)));
  let s = '';
  for (let i = 0; i < 128; i += 1) s += String.fromCharCode(bytes[i] & 255);
  return btoa(s);
}
export function decodeEmb(b64) {
  const s = atob(b64);
  const out = new Float32Array(128);
  for (let i = 0; i < 128; i += 1) { const v = s.charCodeAt(i) & 255; out[i] = (v > 127 ? v - 256 : v) / SCALE; }
  return out;
}

export function dist(a, b) {
  let t = 0;
  for (let i = 0; i < 128; i += 1) { const d = a[i] - b[i]; t += d * d; }
  return Math.sqrt(t);
}

/* How close is a face to a person: the average of its (up to) 3 nearest faces of that person. */
export function nearScore(vec, members) {
  let a = Infinity; let b = Infinity; let c = Infinity; let n = 0;
  for (const m of members) {
    const d = dist(vec, m);
    n += 1;
    if (d < a) { c = b; b = a; a = d; } else if (d < b) { c = b; b = d; } else if (d < c) c = d;
  }
  if (!n) return Infinity;
  const k = Math.min(3, n);
  return (a + (k > 1 ? b : 0) + (k > 2 ? c : 0)) / k;
}

/* personId -> [vectors] for every face that currently belongs to someone */
export function membersOf(faces) {
  const by = new Map();
  for (const f of faces) {
    if (!f.pid || !f.v) continue;
    if (!by.has(f.pid)) by.set(f.pid, []);
    by.get(f.pid).push(f.v);
  }
  return by;
}

/* The best person for a fingerprint, or null. `skip` = people this face was already said NOT to be. */
export function bestPerson(vec, by, skip = []) {
  const no = new Set(skip);
  let best = null; let bestScore = MATCH;
  for (const [pid, list] of by) {
    if (no.has(pid)) continue;
    const s = nearScore(vec, list);
    if (s < bestScore) { best = pid; bestScore = s; }
  }
  return best;
}

export function centroid(list) {
  const out = new Float32Array(128);
  for (const v of list) for (let i = 0; i < 128; i += 1) out[i] += v[i];
  for (let i = 0; i < 128; i += 1) out[i] /= list.length || 1;
  return out;
}

/* Unnamed groups whose averages are very close are one person: returns [[fromId, intoId], ...] (the bigger group stays). */
export function tidyPairs(by, isNamed) {
  const ids = [...by.keys()].filter((id) => !isNamed(id));
  const cents = new Map(ids.map((id) => [id, centroid(by.get(id))]));
  const gone = new Set();
  const out = [];
  const order = [...ids].sort((x, y) => by.get(y).length - by.get(x).length);
  for (let i = 0; i < order.length; i += 1) {
    const big = order[i];
    if (gone.has(big)) continue;
    for (let j = i + 1; j < order.length; j += 1) {
      const small = order[j];
      if (gone.has(small)) continue;
      if (dist(cents.get(big), cents.get(small)) < TIDY) { out.push([small, big]); gone.add(small); }
    }
  }
  return out;
}

/* ---- where a face sits, for cropping a face out of its photo ---- */
/* box = [x, y, w, h] as fractions of the picture. Returns the square (in pixels) to cut out, with room around the face. */
export function cropRect(box, W, H, pad = 1.55) {
  const [x, y, w, h] = box;
  const cx = (x + w / 2) * W; const cy = (y + h / 2) * H;
  const side = Math.max(w * W, h * H) * pad;
  return { x: cx - side / 2, y: cy - side / 2, side };
}
