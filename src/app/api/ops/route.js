import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { applyOps } from '../../../server/library';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 });
  let body;
  try { body = await req.json(); } catch (e) { return NextResponse.json({ error: 'Bad request.' }, { status: 400 }); }
  try {
    await applyOps(me, body?.ops);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('ops failed:', e.message);
    return NextResponse.json({ error: 'Could not save that change.' }, { status: 502 });
  }
}
