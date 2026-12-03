import { NextResponse } from 'next/server';
import { USERS } from '../../../core/users';
import { uid } from '../../../core/utils';
import { dbConfigured } from '../../../server/db';
import { applyOps } from '../../../server/library';
import { isOwnRecent } from '../../../server/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error, status) => NextResponse.json({ error }, { status });

/* The secret login-page upload (tap E three times on the login page).
   The files are already in the Telegram channel (/api/media/upload?as=...); this records them as that person's photos with no event,
   so they wait in that person's Lobby. Only message ids this server uploaded itself a moment ago are accepted. */
export async function POST(req) {
  if (process.env.GUEST_UPLOAD === 'off') return fail('Not available.', 403);
  if (!dbConfigured()) return fail('The database is not set up yet (DATABASE_URL).', 503);
  let body;
  try { body = await req.json(); } catch (e) { return fail('Something went wrong. Try again.', 400); }
  const as = String(body?.as || '');
  if (!USERS[as]) return fail('Not available.', 400);

  const photos = [];
  for (const f of (Array.isArray(body.items) ? body.items : []).slice(0, 60)) {
    const tg = Number(f?.tgMsgId);
    if (!Number.isFinite(tg) || tg <= 0 || !isOwnRecent(tg)) continue;
    const th = Number(f.thumbMsgId);
    photos.push({
      id: uid('p'), albumId: null, kind: f.kind === 'video' ? 'video' : 'image', mime: String(f.mime || '').slice(0, 100), name: String(f.name || 'file').slice(0, 300),
      size: Number(f.size) || 0, w: Number(f.w) || 1, h: Number(f.h) || 1, duration: Number.isFinite(Number(f.duration)) ? Number(f.duration) : null,
      tgMsgId: tg, thumbMsgId: Number.isFinite(th) && th > 0 && isOwnRecent(th) ? th : null,
      takenAt: f.takenAt, caption: String(f.caption || '').slice(0, 2000), circleIds: [],
    });
  }
  if (!photos.length) return fail('Those files were not recognised. Try uploading again.', 400);
  try {
    await applyOps(as, [{ type: 'addPhotos', photos }]);
  } catch (e) {
    console.error('guest upload failed:', e.message);
    return fail('Could not save them. Try again.', 502);
  }
  return NextResponse.json({ ok: true, count: photos.length, to: as });
}
