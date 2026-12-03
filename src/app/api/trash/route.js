import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { bumpVersion } from '../../../server/library';
import { countTrash, emptyTrash, loadTrash, purgeItems, purgeSoon } from '../../../server/trash';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* The bin. GET lists what is in it. POST { action: 'purge', items } / { action: 'empty' } wipes items for good (database only; Telegram is never touched). Restoring goes through /api/ops. */
export async function GET(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 });
  try {
    if (req.nextUrl.searchParams.get('count')) return NextResponse.json({ count: await countTrash(me) }, { headers: { 'Cache-Control': 'no-store' } });
    purgeSoon();
    return NextResponse.json(await loadTrash(me), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('trash load failed:', e.message);
    return NextResponse.json({ error: 'Could not load the bin.' }, { status: 502 });
  }
}

export async function POST(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 });
  let body;
  try { body = await req.json(); } catch (e) { return NextResponse.json({ error: 'Bad request.' }, { status: 400 }); }
  try {
    if (body?.action === 'empty') await emptyTrash(me);
    else if (body?.action === 'purge') await purgeItems(me, body.items);
    else return NextResponse.json({ error: 'Bad request.' }, { status: 400 });
    bumpVersion().catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('trash action failed:', e.message);
    return NextResponse.json({ error: 'Could not do that.' }, { status: 502 });
  }
}