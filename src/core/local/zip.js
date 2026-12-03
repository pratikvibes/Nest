/* Zip download in local mode. Same result as the server's /api/zip (files are stored, not compressed, since photos and videos already are),
   but built in the browser. The files are never copied into memory: the zip is a Blob that points at the saved files. */
import { getBlob } from './blobs';
import { photoRecords } from './data';

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

async function crcOf(blob) {
  const reader = (blob.stream ? blob.stream() : new Response(blob).body).getReader();
  let c = 0xffffffff;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    for (let i = 0; i < value.length; i += 1) c = TABLE[(c ^ value[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosStamp(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso || ''));
  let y = 1980, mo = 1, d = 1, h = 0, mi = 0;
  if (m) { y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]); h = Number(m[4] || 12); mi = Number(m[5] || 0); }
  y = Math.min(2107, Math.max(1980, y));
  return { time: (h << 11) | (mi << 5), date: ((y - 1980) << 9) | (mo << 5) | d };
}

/* File and folder names that every system accepts (same rules as the server). */
export function cleanName(v, fallback = 'file', max = 120) {
  // eslint-disable-next-line no-control-regex
  let s = String(v ?? '').replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (s.length > max) { const dot = s.lastIndexOf('.'); const ext = dot > 0 && s.length - dot <= 8 ? s.slice(dot) : ''; s = s.slice(0, max - ext.length).trim() + ext; }
  return s || fallback;
}

const U32 = 0xffffffff;

export async function buildZip(entries) { // [{ path, mtime, blob }]
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const it of entries) {
    const size = it.blob.size;
    if (size >= U32) throw new Error('One file is bigger than 4 GB, which a browser-made zip cannot hold.');
    const crc = await crcOf(it.blob);
    const name = enc.encode(it.path);
    const { time, date } = dosStamp(it.mtime);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, name, it.blob);
    central.push({ name, time, date, crc, size, start: offset });
    offset += 30 + name.length + size;
    if (offset >= U32) throw new Error('This selection is bigger than 4 GB. Download it in smaller parts.');
  }
  if (central.length >= 0xffff) throw new Error('Too many files for one zip. Download them in smaller parts.');
  const cdStart = offset;
  for (const e of central) {
    const h = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x02014b50, true); h.setUint16(4, (3 << 8) | 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, 0, true);
    h.setUint16(12, e.time, true); h.setUint16(14, e.date, true); h.setUint32(16, e.crc, true); h.setUint32(20, e.size, true); h.setUint32(24, e.size, true);
    h.setUint16(28, e.name.length, true); h.setUint32(38, (0o100644 << 16) >>> 0, true); h.setUint32(42, e.start, true);
    parts.push(h.buffer, e.name);
    offset += 46 + e.name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length, true); end.setUint16(10, central.length, true);
  end.setUint32(12, offset - cdStart, true); end.setUint32(16, cdStart, true);
  parts.push(end.buffer);
  return new Blob(parts, { type: 'application/zip' });
}

/* items: [{ id, folder }] like the server route. Saves "<name>.zip" through a normal browser download. */
export async function localZip(name, items) {
  const byId = new Map(photoRecords().map((p) => [p.id, p]));
  const used = new Set();
  const unique = (p) => {
    let out = p; let n = 2;
    const dot = p.lastIndexOf('.');
    const base = dot > p.lastIndexOf('/') + 1 ? p.slice(0, dot) : p;
    const ext = base === p ? '' : p.slice(dot);
    while (used.has(out.toLowerCase())) { out = `${base} (${n})${ext}`; n += 1; }
    used.add(out.toLowerCase());
    return out;
  };
  const entries = [];
  const missing = [];
  for (const it of items) {
    const r = byId.get(it.id);
    if (!r) continue;
    const folder = String(it.folder || '').split('/').map((s) => cleanName(s, '', 80)).filter(Boolean).join('/');
    const path = `${folder ? `${folder}/` : ''}${cleanName(r.name, `${r.kind === 'video' ? 'video' : 'photo'}-${r.id}`)}`;
    const blob = await getBlob(r.tgMsgId).catch(() => null);
    if (!blob) { missing.push(path); continue; }
    entries.push({ path: unique(path), mtime: r.takenAt, blob });
  }
  if (missing.length) entries.push({ path: unique('_not-included.txt'), mtime: new Date().toISOString(), blob: new Blob([`These files could not be read from this browser's storage and are not in this zip:\r\n\r\n${missing.join('\r\n')}\r\n`]) });
  if (!entries.length) throw new Error('Nothing to download.');
  const zip = await buildZip(entries);
  const url = URL.createObjectURL(zip);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanName(name, 'Nest memories', 100)}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
