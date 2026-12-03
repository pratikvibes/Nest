import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { applyFaceOps, loadFaces } from '../../../server/faces';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function who(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return { res: NextResponse.json({ error: 'Not signed in.' }, { status: 401 }) };
  if (!dbConfigured()) return { res: NextResponse.json({ error: 'The database is not set up yet (DATABASE_URL).' }, { status: 503 }) };
  return { me };
}

export async function GET(req) {
  const { me, res } = await who(req);
  if (res) return res;
  try {
    return NextResponse.json(await loadFaces(me), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('faces load failed:', e.message);
    return NextResponse.json({ error: 'Could not load people.' }, { status: 502 });
  }
}

export async function POST(req) {
  const { me, res } = await who(req);
  if (res) return res;
  let body;
  try { body = await req.json(); } catch (e) { return NextResponse.json({ error: 'Bad request.' }, { status: 400 }); }
  try {
    await applyFaceOps(me, body?.ops);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('faces save failed:', e.message);
    return NextResponse.json({ error: 'Could not save.' }, { status: 502 });
  }
}
