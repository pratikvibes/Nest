/* When was this photo or video really taken?
   Best guess first: the date inside the photo (EXIF) or video, then a date in the file name (IMG_20230415_…, WhatsApp, Pixel…),
   then the file's own date. The person can always change it afterwards.

   Dates are kept as "wall-clock" text: 2023-04-15T14:30:00.000Z where the clock reading is what the camera showed.
   (The "Z" is only there so every page reads it the same way, with getUTC* — no time-zone shifting.) */

const pad = (n) => String(n).padStart(2, '0');

export const makeTaken = (date, time) => `${date}T${(time || '12:00').slice(0, 5)}:00.000Z`;
export const takenDate = (t) => String(t || '').slice(0, 10);
export const takenTime = (t) => (t && String(t).length >= 16 ? String(t).slice(11, 16) : '12:00');

export const SOURCE_LABEL = {
  exif: 'From the photo',
  video: 'From the video',
  name: 'From the file name',
  file: 'From the file date',
  now: 'No date found, using today',
  manual: 'Set by you',
};

const validYMD = (y, m, d) => {
  if (y < 1990 || y > new Date().getUTCFullYear() + 1) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/* Browsers read the clock of the device. The server (Telegram import) calls setDateZone('Asia/Kolkata') so a video's UTC time is shown on the right wall clock. */
let ZONE = null;
export const setDateZone = (z) => { ZONE = z || null; };
export const localParts = (ms) => {
  if (ZONE) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  }
  const d = new Date(ms);
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

/* IMG_20230415_143012.jpg, PXL_20230415_143012345.jpg, 2023-04-15 14.30.12.png, IMG-20230415-WA0001.jpg … */
export function dateFromFilename(name) {
  const s = String(name || '');
  const m = /(?:^|\D)((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_ T.]?([01]\d|2[0-3])[-_.]?([0-5]\d)(?:[-_.]?[0-5]\d(?:\d{3})?)?)?(?!\d)/.exec(s);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (!validYMD(y, mo, d)) return null;
  return { date: `${y}-${pad(mo)}-${pad(d)}`, time: m[4] ? `${m[4]}:${m[5]}` : null };
}

/* ---------- EXIF (JPEG, HEIC, TIFF, PNG, WebP) ---------- */
function tiffDate(dv, base) {
  try {
    const b16 = dv.getUint16(base);
    const le = b16 === 0x4949;
    if (!le && b16 !== 0x4d4d) return null;
    const u16 = (o) => dv.getUint16(o, le);
    const u32 = (o) => dv.getUint32(o, le);
    if (u16(base + 2) !== 42) return null;
    const readIfd = (off) => {
      const out = {};
      if (off < 0 || off + 2 > dv.byteLength) return out;
      const n = Math.min(u16(off), 400);
      for (let i = 0; i < n; i++) {
        const e = off + 2 + i * 12;
        if (e + 12 > dv.byteLength) break;
        const count = u32(e + 4);
        out[u16(e)] = { raw: u32(e + 8), count, at: count <= 4 ? e + 8 : base + u32(e + 8) };
      }
      return out;
    };
    const ascii = (t) => {
      if (!t || t.count < 19 || t.at + t.count > dv.byteLength) return '';
      let s = '';
      for (let i = 0; i < t.count - 1; i++) s += String.fromCharCode(dv.getUint8(t.at + i));
      return s;
    };
    const ifd0 = readIfd(base + u32(base + 4));
    const sub = ifd0[0x8769] ? readIfd(base + ifd0[0x8769].raw) : {};
    // taken, digitized (both real); "file changed" is only the day a program last saved the photo, so it counts as weak
    const tries = [[ascii(sub[0x9003]), false], [ascii(sub[0x9004]), false], [ascii(ifd0[0x0132]), true]];
    for (const [s, weak] of tries) {
      const m = /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2})/.exec(s);
      if (m && validYMD(Number(m[1]), Number(m[2]), Number(m[3]))) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, weak };
    }
  } catch (e) { /* damaged EXIF: ignore */ }
  return null;
}

async function exifFrom(buf, allowBare) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const find = (sig, from = 0) => {
    outer: for (let i = from; i <= u8.length - sig.length; i++) {
      for (let j = 0; j < sig.length; j++) if (u8[i + j] !== sig[j]) continue outer;
      return i;
    }
    return -1;
  };
  const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
  let weakHit = null;
  const take = (h) => { if (!h) return null; if (!h.weak) return h; weakHit = weakHit || h; return null; };
  const marks = [[[...ascii('Exif'), 0, 0], 6], [ascii('eXIf'), 4], [ascii('EXIF'), 8]];
  for (const [sig, skip] of marks) {
    let at = -1, tries = 0;
    while (tries++ < 6 && (at = find(sig, at + 1)) >= 0) {
      let hit = take(tiffDate(dv, at + skip));
      if (!hit && skip === 8) hit = take(tiffDate(dv, at + skip + 6)); // WebP: the chunk may carry the "Exif\0\0" prefix
      if (hit) return hit;
    }
  }
  if (allowBare) { // HEIC / TIFF / RAW that keep the photo info without the "Exif" label: look for the TIFF header itself
    for (const sig of [[0x4d, 0x4d, 0, 0x2a], [0x49, 0x49, 0x2a, 0]]) {
      let at = -1, tries = 0;
      while (tries++ < 12 && (at = find(sig, at + 1)) >= 0) {
        const hit = take(tiffDate(dv, at));
        if (hit) return hit;
      }
    }
  }
  return weakHit;
}

async function exifDate(file) {
  const head = await file.slice(0, 2 * 1024 * 1024).arrayBuffer();
  let hit = await exifFrom(head, true);
  if ((!hit || hit.weak) && file.size > 3 * 1024 * 1024) { // some HEIC / camera files keep the info at the very end
    try {
      const tail = await exifFrom(await file.slice(file.size - 512 * 1024, file.size).arrayBuffer(), false);
      if (tail && (!hit || !tail.weak)) hit = tail;
    } catch (e) { /* ignore */ }
  }
  return hit;
}

/* ---------- MP4 / MOV creation time ---------- */
async function videoDate(file) {
  const fourcc = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  let pos = 0;
  for (let guard = 0; guard < 64 && pos + 8 <= file.size; guard++) {
    const dv = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
    if (dv.byteLength < 8) return null;
    let size = dv.getUint32(0);
    const type = fourcc(dv, 4);
    if (guard === 0 && !['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(type)) return null; // not an MP4 / MOV
    let head = 8;
    if (size === 1 && dv.byteLength >= 16) { size = dv.getUint32(8) * 4294967296 + dv.getUint32(12); head = 16; }
    else if (size === 0) size = file.size - pos;
    if (size < head) return null;
    if (type === 'moov') {
      if (size > 64 * 1024 * 1024) return null;
      const moovBuf = await file.slice(pos + head, pos + size).arrayBuffer();
      const m = new DataView(moovBuf);
      { // iPhone / QuickTime keep the exact local time, e.g. 2023-04-15T14:30:12+0530: the clock reading is what we want
        const txt = new TextDecoder('latin1').decode(new Uint8Array(moovBuf));
        const k = txt.indexOf('com.apple.quicktime.creationdate');
        if (k >= 0) {
          const a = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):\d{2}/.exec(txt.slice(k, k + 400));
          if (a && validYMD(Number(a[1]), Number(a[2]), Number(a[3]))) return { date: `${a[1]}-${a[2]}-${a[3]}`, time: `${a[4]}:${a[5]}` };
        }
      }
      let o = 0;
      while (o + 8 <= m.byteLength) {
        const s = m.getUint32(o);
        if (s < 8) break;
        if (fourcc(m, o + 4) === 'mvhd' && o + 20 <= m.byteLength) {
          const v = m.getUint8(o + 8);
          const secs = v === 1 && o + 24 <= m.byteLength ? m.getUint32(o + 12) * 4294967296 + m.getUint32(o + 16) : m.getUint32(o + 12);
          const unix = secs - 2082844800; // MP4 counts from 1904
          if (unix < 86400 * 365 || unix * 1000 > Date.now() + 86400000) return null; // empty or nonsense
          return localParts(unix * 1000);
        }
        o += s;
      }
      return null;
    }
    pos += size;
  }
  return null;
}

const isVideoFile = (f) => (f.type || '').startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|3gp)$/i.test(f.name || '');

/* Instant guess (no file reading): file name, then the file's own date. */
export function quickGuess(file) {
  const n = dateFromFilename(file.name);
  if (n) return { date: n.date, time: n.time || '12:00', source: 'name' };
  const ms = Number(file.lastModified) || Date.now();
  return { ...localParts(ms), source: Math.abs(Date.now() - ms) < 90000 ? 'now' : 'file' };
}

/* The real answer: reads the start of the file (and the "moov" box of a video). Never throws. */
export async function detectTakenAt(file) {
  try {
    const video = isVideoFile(file);
    const hit = video ? await videoDate(file) : /^image\/(gif|svg)/.test(file.type || '') ? null : await exifDate(file);
    if (hit && !hit.weak) return { date: hit.date, time: hit.time, source: video ? 'video' : 'exif' };
    const n = dateFromFilename(file.name); // a date in the name beats the day a program re-saved the photo
    if (n) return { date: n.date, time: n.time || (hit ? hit.time : '12:00'), source: 'name' };
    if (hit) return { date: hit.date, time: hit.time, source: 'exif' };
  } catch (e) { /* fall through to the guesses */ }
  return quickGuess(file);
}