import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { startChannelSync, syncNow } from '../../../server/channelSync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* "Check Telegram now": scans the channel for photos / videos posted there directly and puts them in the lobby. */
export async function POST(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 });
  startChannelSync();
  const r = await syncNow();
  if (r.error) return NextResponse.json({ error: `Could not reach Telegram right now${r.message ? ` (${r.message})` : ''}.` }, { status: 502 });
  return NextResponse.json({ ok: true, added: r.added, warning: r.warning || null });
}
