import { NextResponse } from 'next/server';
import { COOKIE, readSession } from '../../../core/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (body, status = 200) => NextResponse.json(body, { status });

/* Passwords are set in the server environment only; changing them from the app is turned off. */
export async function GET() {
  return reply({ enabled: false });
}

export async function POST(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return reply({ error: 'Not signed in.' }, 401);
  return reply({ error: 'Changing passwords is turned off.' }, 403);
}
