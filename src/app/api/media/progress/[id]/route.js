import { NextResponse } from 'next/server';
import { getProgress } from '../../../../../server/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* How far the server has got pushing an upload into Telegram (0-100). Open on purpose: the id is random and the answer is only a number
   (the secret login-page upload has no session). */
export async function GET(req, { params }) {
  return NextResponse.json({ pct: getProgress(params.id) }, { headers: { 'Cache-Control': 'no-store' } });
}
