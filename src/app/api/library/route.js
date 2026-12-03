import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { libraryVersion, loadLibrary } from '../../../server/library';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 });
  try {
    const v = await libraryVersion().catch(() => null); // read first: a change during the load is then noticed on the next check
    if (new URL(req.url).searchParams.get('v')) return NextResponse.json({ v }, { headers: { 'Cache-Control': 'no-store' } });
    const headers = { 'Cache-Control': 'no-store' };
    if (v !== null) headers['x-lib-v'] = String(v);
    return NextResponse.json(await loadLibrary(me), { headers });
  } catch (e) {
    console.error('library load failed:', e.message);
    return NextResponse.json({ error: 'Could not load your library.' }, { status: 502 });
  }
}
