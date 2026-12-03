import { NextResponse } from 'next/server';
import { boot, telegramStatus } from '../../../server/telegram';
import { startChannelSync } from '../../../server/channelSync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* Public. Point UptimeRobot at  https://YOUR-APP.onrender.com/api/ping  (HTTP(s) monitor, every 5 minutes).
   It never touches the database, so Neon can still go to sleep between visits. */
export async function GET() {
  boot(); // no-op after the first call; also warms the Telegram connection after a restart
  startChannelSync();
  return NextResponse.json({ ok: true, app: 'nest', telegram: telegramStatus(), ts: Date.now() }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function HEAD() {
  boot();
  startChannelSync();
  return new Response(null, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
