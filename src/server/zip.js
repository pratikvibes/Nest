/* A small streaming ZIP writer: no compression ("store"; photos and videos are already compressed), no temp files, no extra packages.
   Bytes go out as they come in, so a whole event never has to fit in memory. Archives bigger than 4 GB (or with 65k+ files) use ZIP64. */
import zlib from 'zlib';

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(buf, prev = 0) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf, prev) >>> 0; // native, Node 20.15+
  let c = (prev ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i += 1) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const U32 = 0xffffffff;
const U16 = 0xffff;

/* Clock reading of the photo ("2023-04-15T14:30:00.000Z") -> MS-DOS time and date. */
function dosStamp(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso || ''));
  let y = 1980, mo = 1, d = 1, h = 0, mi = 0;
  if (m) { y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]); h = Number(m[4] || 12); mi = Number(m[5] || 0); }
  y = Math.min(2107, Math.max(1980, y));
  return { time: (h << 11) | (mi << 5), date: ((y - 1980) << 9) | (mo << 5) | d };
}

/* File and folder names that every system accepts. */
export function cleanName(v, fallback = 'file', max = 120) {
  let s = String(v ?? '').replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (s.length > max) { const dot = s.lastIndexOf('.'); const ext = dot > 0 && s.length - dot <= 8 ? s.slice(dot) : ''; s = s.slice(0, max - ext.length).trim() + ext; }
  return s || fallback;
}

/* items: [{ path: 'Folder/name.jpg', mtime, ref }]; open(item) resolves to an async iterable of Buffers (or null when the file is not available).
   Yields Buffers. Files that cannot be opened are skipped and listed in "_not-included.txt" at the end.
   `big` lowers the ZIP64 limits (tests only). */
export async function* zipStream(items, open, { big = U32, many = U16 } = {}) {
  let offset = 0;
  const central = [];
  const missing = [];
  const used = new Set();
  const uniquePath = (p) => {
    let out = p, n = 2;
    const dot = p.lastIndexOf('.');
    const base = dot > p.lastIndexOf('/') + 1 ? p.slice(0, dot) : p;
    const ext = base === p ? '' : p.slice(dot);
    while (used.has(out.toLowerCase())) { out = `${base} (${n})${ext}`; n += 1; }
    used.add(out.toLowerCase());
    return out;
  };

  /* One file: local header, bytes, data descriptor. `chunks` is an async iterator already advanced to its first value. */
  async function* entry(path, mtime, first, it) {
    const name = Buffer.from(path, 'utf8');
    const { time, date } = dosStamp(mtime);
    const start = offset;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0808, 6); head.writeUInt16LE(0, 8);
    head.writeUInt16LE(time, 10); head.writeUInt16LE(date, 12); head.writeUInt16LE(name.length, 26);
    offset += head.length + name.length;
    yield head; yield name;
    let crc = 0, size = 0;
    const put = (b) => { crc = crc32(b, crc); size += b.length; offset += b.length; return b; };
    if (first && first.length) yield put(first);
    if (it) { for (;;) { const r = await it.next(); if (r.done) break; if (r.value && r.value.length) yield put(r.value); } }
    if (size >= U32) throw new Error('A single file is bigger than 4 GB.');
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(size, 8); dd.writeUInt32LE(size, 12);
    offset += dd.length;
    yield dd;
    central.push({ name, time, date, crc, size, start });
  }

  for (const item of items) {
    const path = uniquePath(item.path);
    let it = null, first = null;
    try {
      const src = await open(item);
      if (!src) throw new Error('missing');
      it = src[Symbol.asyncIterator]();
      const r = await it.next(); // fail before anything is written, so one bad file is skipped cleanly
      if (r.done) it = null; else first = r.value;
    } catch (e) { used.delete(path.toLowerCase()); missing.push(item.path); continue; }
    yield* entry(path, item.mtime, first, it);
  }
  if (missing.length) {
    const note = Buffer.from(`These files could not be read from storage and are not in this zip:\r\n\r\n${missing.join('\r\n')}\r\n`, 'utf8');
    yield* entry(uniquePath('_not-included.txt'), new Date().toISOString(), note, null);
  }

  /* central directory */
  const cdStart = offset;
  for (const e of central) {
    const z = e.start >= big;
    const extra = z ? Buffer.alloc(12) : Buffer.alloc(0);
    if (z) { extra.writeUInt16LE(0x0001, 0); extra.writeUInt16LE(8, 2); extra.writeBigUInt64LE(BigInt(e.start), 4); }
    const h = Buffer.alloc(46);
    h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE((3 << 8) | 45, 4); h.writeUInt16LE(z ? 45 : 20, 6); h.writeUInt16LE(0x0808, 8); h.writeUInt16LE(0, 10);
    h.writeUInt16LE(e.time, 12); h.writeUInt16LE(e.date, 14); h.writeUInt32LE(e.crc, 16); h.writeUInt32LE(e.size, 20); h.writeUInt32LE(e.size, 24);
    h.writeUInt16LE(e.name.length, 28); h.writeUInt16LE(extra.length, 30); h.writeUInt32LE(((0o100644 << 16) >>> 0), 38); h.writeUInt32LE(z ? U32 : e.start, 42);
    offset += h.length + e.name.length + extra.length;
    yield h; yield e.name; if (extra.length) yield extra;
  }
  const cdSize = offset - cdStart;
  const n = central.length;
  if (n >= many || cdStart >= big || cdSize >= big) {
    const z64 = Buffer.alloc(56 + 20);
    z64.writeUInt32LE(0x06064b50, 0); z64.writeBigUInt64LE(44n, 4); z64.writeUInt16LE((3 << 8) | 45, 12); z64.writeUInt16LE(45, 14);
    z64.writeUInt32LE(0, 16); z64.writeUInt32LE(0, 20); z64.writeBigUInt64LE(BigInt(n), 24); z64.writeBigUInt64LE(BigInt(n), 32);
    z64.writeBigUInt64LE(BigInt(cdSize), 40); z64.writeBigUInt64LE(BigInt(cdStart), 48);
    z64.writeUInt32LE(0x07064b50, 56); z64.writeUInt32LE(0, 60); z64.writeBigUInt64LE(BigInt(offset), 64); z64.writeUInt32LE(1, 72);
    yield z64;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(n >= many ? U16 : n, 8); end.writeUInt16LE(n >= many ? U16 : n, 10);
  end.writeUInt32LE(cdSize >= big ? U32 : cdSize, 12); end.writeUInt32LE(cdStart >= big ? U32 : cdStart, 16);
  yield end;
}
