/* The browser-side stand-in for the /api/* routes (local mode only).
   installLocalApi() wraps window.fetch: a request to /api/... on this site is answered here, from IndexedDB, instead of going to a server.
   The rest of the app does not know the difference. Anything that is not /api/... goes to the network as usual. */
import { COOKIE, MAX_AGE } from '../auth';
import { LOCAL_PASSWORD, LOCAL_TOKEN } from '../mode';
import { THEME_COOKIE, THEME_MAX_AGE, cleanTheme } from '../themeCookie';
import * as db from './data';
import { getBlob } from './blobs';

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const fail = (error, status) => json({ error }, status);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const signedIn = () => document.cookie.split('; ').some((c) => c === `${COOKIE}=${LOCAL_TOKEN}`);
const setCookie = (name, value, maxAge) => { document.cookie = `${name}=${value}; path=/; max-age=${maxAge}; samesite=lax`; };
const readCookie = (name) => { const m = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`)); return m ? decodeURIComponent(m.slice(name.length + 1)) : ''; };

async function bodyOf(init, input) {
  try {
    if (typeof init.body === 'string') return JSON.parse(init.body);
    if (input && typeof input !== 'string' && input.clone) return JSON.parse(await input.clone().text());
  } catch (e) { /* fall through */ }
  return {};
}

async function route(url, init, input) {
  const method = String(init.method || (input && input.method) || 'GET').toUpperCase();
  const path = url.pathname.replace(/\/+$/, '');
  const q = url.searchParams;
  try {
    // ---- public ----
    if (path === '/api/ping') return json({ ok: true, app: 'nest', mode: 'local', ts: Date.now() });
    if (path === '/api/login' && method === 'POST') {
      const b = await bodyOf(init, input);
      if (typeof b.password !== 'string' || !b.password) return fail('Pick who you are and enter the password.', 400);
      if (b.password !== LOCAL_PASSWORD) { await wait(500); return fail('That password is not right.', 401); }
      setCookie(COOKIE, LOCAL_TOKEN, MAX_AGE);
      const theme = (await db.getTheme().catch(() => null)) || cleanTheme(readCookie(THEME_COOKIE));
      setCookie(THEME_COOKIE, theme, THEME_MAX_AGE);
      return json({ ok: true, user: 'pratik', theme });
    }
    if (path === '/api/logout') { setCookie(COOKIE, '', 0); return json({ ok: true }); }
    if (path === '/api/guest-upload' && method === 'POST') {
      const b = await bodyOf(init, input);
      const count = await db.addGuestPhotos(b.items);
      return count ? json({ ok: true, count, to: 'pratik' }) : fail('Those files were not recognised. Try uploading again.', 400);
    }

    // ---- everything else needs the local sign-in ----
    if (!signedIn()) return fail('Not signed in.', 401);

    if (path === '/api/library') {
      if (q.get('v')) return json({ v: await db.libraryVersion() });
      const data = await db.loadLibrary();
      return json(data, 200, { 'x-lib-v': await db.libraryVersion() });
    }
    if (path === '/api/ops' && method === 'POST') { await db.applyOps((await bodyOf(init, input)).ops); return json({ ok: true }); }
    if (path === '/api/profile') {
      if (method === 'PUT') { await db.saveProfile(await bodyOf(init, input)); return json({ ok: true }); }
      return json(await db.loadProfiles());
    }
    if (path === '/api/theme') {
      if (method === 'PUT') {
        const b = await bodyOf(init, input);
        if (b.theme !== 'dark' && b.theme !== 'light') return fail('Theme must be dark or light.', 400);
        await db.saveTheme(b.theme);
        return json({ ok: true, theme: b.theme });
      }
      return json({ theme: await db.getTheme() });
    }
    if (path === '/api/trash') {
      if (method === 'POST') {
        const b = await bodyOf(init, input);
        if (b.action === 'empty') await db.emptyTrash();
        else if (b.action === 'purge') await db.purgeItems(b.items);
        else return fail('Bad request.', 400);
        return json({ ok: true });
      }
      if (q.get('count')) return json({ count: await db.countTrash() });
      return json(await db.loadTrash());
    }
    if (path === '/api/faces') {
      if (method === 'POST') { await db.applyFaceOps((await bodyOf(init, input)).ops); return json({ ok: true }); }
      return json(await db.loadFaces());
    }
    if (path === '/api/sync') return json({ ok: true, added: 0, warning: null }); // there is no Telegram channel to check in local mode
    if (path === '/api/password') return method === 'GET' ? json({ enabled: false }) : fail('Changing passwords is turned off.', 403);

    const media = /^\/api\/media\/([^/]+)$/.exec(path); // not used by the screens (they have blob: URLs), kept so a stray request still works
    if (media && method === 'GET') {
      await db.ready();
      const p = db.photoRecords().find((x) => x.id === decodeURIComponent(media[1]));
      const blob = p && (await getBlob(q.get('thumb') === '1' ? p.thumbMsgId : p.tgMsgId));
      return blob ? new Response(blob, { status: 200, headers: { 'content-type': blob.type || 'application/octet-stream' } }) : fail('Not found.', 404);
    }
    return fail('Not found.', 404);
  } catch (e) {
    console.error('[nest-local]', path, e);
    return fail(e && e.message ? e.message : 'Local storage problem.', 500);
  }
}

export function installLocalApi() {
  if (typeof window === 'undefined' || window.__nestLocalApi) return;
  window.__nestLocalApi = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    try {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
      const url = new URL(raw, window.location.href);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) return route(url, init || {}, input);
    } catch (e) { /* not a URL we understand: let the browser handle it */ }
    return original(input, init);
  };
}

/* How much of the browser's storage the nest uses (for the settings card). */
export async function storageInfo() {
  try {
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
    return { usage: est?.usage ?? null, quota: est?.quota ?? null, persisted };
  } catch (e) { return { usage: null, quota: null, persisted: false }; }
}
export const keepStorage = async () => { try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } };
