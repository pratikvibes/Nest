import { NextResponse } from 'next/server';
import { COOKIE, MAX_AGE, authConfigured, createSession } from '../../../core/auth';
import { checkPassword } from '../../../server/credentials';
import { USERS } from '../../../core/users';
import { THEME_COOKIE, THEME_MAX_AGE, cleanTheme } from '../../../core/themeCookie';
import { dbConfigured } from '../../../server/db';
import { getTheme } from '../../../server/theme';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error, status) => NextResponse.json({ error }, { status });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch (e) { return fail('Something went wrong. Try again.', 400); }
  const { user, password } = body || {};
  if (!USERS[user] || typeof password !== 'string' || !password) return fail('Pick who you are and enter the password.', 400);
  if (!authConfigured(user)) return fail('Login is not set up on the server yet. Add AUTH_SECRET and the passwords as environment variables.', 500);

  if (!(await checkPassword(user, password))) {
    await wait(700); // slows down guessing
    return fail('That password is not right.', 401);
  }
  const token = await createSession(user);
  if (!token) return fail('Could not start your session.', 500);

  // The theme this person saved wins on every login, on every device. (Never lets a slow database block signing in.)
  let theme = null;
  if (dbConfigured()) {
    try { theme = await Promise.race([getTheme(user), new Promise((r) => setTimeout(() => r(null), 5000))]); } catch (e) { theme = null; }
  }
  theme = theme || cleanTheme(req.cookies.get(THEME_COOKIE)?.value);

  const res = NextResponse.json({ ok: true, user, theme });
  res.cookies.set(THEME_COOKIE, theme, { sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: THEME_MAX_AGE });
  res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE });
  return res;
}
