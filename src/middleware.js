import { NextResponse } from 'next/server';
import { COOKIE, readSession } from './core/auth';

/* Everything except the login page and its API requires a valid session. */
export async function middleware(req) {
  const { pathname, search } = req.nextUrl;
  const userId = await readSession(req.cookies.get(COOKIE)?.value);
  const isPublic = pathname === '/login' || pathname === '/api/login' || pathname === '/api/ping' || pathname === '/api/guest-upload' || pathname.startsWith('/api/media/progress/');

  if (!userId && !isPublic) {
    if (pathname.startsWith('/api/')) {
      return new NextResponse(JSON.stringify({ error: 'Not signed in.' }), { status: 401, headers: { 'content-type': 'application/json' } });
    }
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  if (userId && pathname === '/login') {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|favicon.svg|nest-icon.svg|bg-pattern.svg|fonts/|api/media/upload).*)'] };
