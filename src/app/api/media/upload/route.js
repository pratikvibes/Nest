import { NextResponse } from 'next/server';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { COOKIE, readSession } from '../../../../core/auth';
import { USERS } from '../../../../core/users';
import { clearProgress, setProgress, telegramConfigured, uploadFromDisk } from '../../../../server/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX = 2 * 1024 * 1024 * 1024; // Telegram's limit for one file

/* The browser sends a file in parts (so no single request is huge and a failed part can be retried):
     PUT /api/media/upload?uploadId=abc&name=clip.mp4&offset=33554432&last=0
   Each part is appended to a temp file at `offset`. When `last=1` arrives, the whole file is pushed into the Telegram channel
   over MTProto and the message id is returned.
   (This route is excluded from the middleware so bodies are never buffered; it checks the session itself.)

   Secret login-page upload: without a session, `&as=pratik` is accepted instead (the bytes only go into the Telegram channel;
   /api/guest-upload then files them in Pratik's lobby). Set GUEST_UPLOAD=off to switch this door off. */
const GUEST = (g => (g.__nestGuest = g.__nestGuest || new Map()))(globalThis);
function guestOk(req, as) {
  if (process.env.GUEST_UPLOAD === 'off' || !USERS[as]) return false;
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  const now = Date.now();
  const rec = GUEST.get(ip);
  const cur = !rec || now - rec.t > 10 * 60 * 1000 ? { t: now, n: 0 } : rec;
  cur.n += 1;
  GUEST.set(ip, cur);
  if (GUEST.size > 2000) GUEST.delete(GUEST.keys().next().value);
  return cur.n <= 600; // parts per 10 minutes per address (a part is up to 24 MB)
}
export async function PUT(req) {
  let me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) {
    const as = new URL(req.url).searchParams.get('as') || '';
    if (!guestOk(req, as)) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
    me = as;
  }
  if (!telegramConfigured()) return NextResponse.json({ error: 'Telegram storage is not set up on the server yet.' }, { status: 503 });
  if (!req.body) return NextResponse.json({ error: 'No file received.' }, { status: 400 });

  const q = new URL(req.url).searchParams;
  const uploadId = q.get('uploadId') || '';
  if (!/^[a-z0-9]{8,60}$/.test(uploadId)) return NextResponse.json({ error: 'Bad upload id.' }, { status: 400 });
  const name = (q.get('name') || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120) || 'file';
  const offset = Math.max(0, parseInt(q.get('offset') || '0', 10) || 0);
  const last = q.get('last') !== '0';
  const num = (k) => { const n = Number(q.get(k)); return Number.isFinite(n) && n > 0 ? n : 0; };
  const video = q.get('video') === '1' ? { w: Math.round(num('w')), h: Math.round(num('h')), duration: num('dur') } : null;
  const tmp = path.join(os.tmpdir(), `nest_${uploadId}`);

  try {
    if (offset > MAX) return NextResponse.json({ error: 'Telegram accepts files up to 2 GB.' }, { status: 413 });
    if (offset === 0) await fs.promises.writeFile(tmp, '');
    else await fs.promises.truncate(tmp, offset); // makes a retried part safe
    await pipeline(Readable.fromWeb(req.body), fs.createWriteStream(tmp, { flags: 'a' }));
    const size = (await fs.promises.stat(tmp)).size;
    if (size > MAX) throw Object.assign(new Error('too-big'), { status: 413 });
    if (!last) return NextResponse.json({ ok: true, size });

    if (!size) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
    setProgress(uploadId, 0);
    const msgId = await uploadFromDisk({ path: tmp, name, size, uploadId, video });
    fs.unlink(tmp, () => {});
    clearProgress(uploadId);
    return NextResponse.json({ msgId, size });
  } catch (e) {
    console.error('upload failed:', e);
    if (last || e.status === 413) { fs.unlink(tmp, () => {}); clearProgress(uploadId); }
    return NextResponse.json({ error: e.status === 413 ? 'Telegram accepts files up to 2 GB.' : 'Upload failed. Try again.' }, { status: e.status || 502 });
  }
}
