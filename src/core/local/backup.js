/* Backup and restore for local mode: everything (library, people, settings and every photo / video file) in ONE file you keep yourself.
   Layout:  "NESTBK01" + 8-byte header length + header (JSON: library, people, list of files) + the files one after another. */
import { blobPut, blobGetMany, wipeEverything } from './idb';
import { eraseAll, replaceAll, snapshot } from './data';

const MAGIC = 'NESTBK01';

export async function makeBackup() {
  const { lib, faces } = await snapshot();
  const ids = [...new Set(lib.photos.flatMap((p) => [p.tgMsgId, p.thumbMsgId]).filter(Boolean).map(Number))];
  const files = [];
  const parts = [];
  for (let i = 0; i < ids.length; i += 200) {
    const got = await blobGetMany(ids.slice(i, i + 200));
    for (const id of ids.slice(i, i + 200)) {
      const b = got.get(id);
      if (!b) continue;
      files.push({ id, size: b.size, type: b.type });
      parts.push(b);
    }
  }
  const header = new TextEncoder().encode(JSON.stringify({ app: 'nest-memories', format: 1, exportedAt: new Date().toISOString(), lib, faces, files }));
  const len = new DataView(new ArrayBuffer(8));
  len.setUint32(0, header.length, true);
  return { blob: new Blob([MAGIC, len.buffer, header, ...parts], { type: 'application/octet-stream' }), photos: lib.photos.filter((p) => !p.deletedAt).length, files: files.length };
}

/* Replaces everything in this browser with the contents of a backup file. Checks the whole file first, so a bad file changes nothing. */
export async function restoreBackup(file) {
  const bad = () => new Error('That is not a Nest backup file (or it is damaged).');
  if (!file || file.size < 16) throw bad();
  const magic = await file.slice(0, 8).text();
  if (magic !== MAGIC) throw bad();
  const len = new DataView(await file.slice(8, 16).arrayBuffer()).getUint32(0, true);
  let header;
  try { header = JSON.parse(await file.slice(16, 16 + len).text()); } catch (e) { throw bad(); }
  if (header?.app !== 'nest-memories' || !header.lib || !Array.isArray(header.files)) throw bad();
  const total = header.files.reduce((a, f) => a + Number(f.size || 0), 0);
  if (16 + len + total !== file.size) throw bad();

  await eraseAll();
  await wipeEverything();
  let off = 16 + len;
  for (const f of header.files) {
    await blobPut(f.id, file.slice(off, off + f.size, f.type || ''));
    off += f.size;
  }
  await replaceAll(header.lib, header.faces);
  return { photos: header.lib.photos.filter((p) => !p.deletedAt).length };
}
