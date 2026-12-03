import { COOKIE, readSession } from '../../../core/auth';
import { dbConfigured } from '../../../server/db';
import { photosForZip } from '../../../server/library';
import { getDocInfo, streamRange } from '../../../server/telegram';
import { cleanName, zipStream } from '../../../server/zip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // Vercel Hobby allows at most 300 s (Render ignores this)

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/* Streams a whole event, circle or selection as one zip. The browser posts a small form (a hidden one, so the download starts natively and
   nothing is held in memory): { name, items: [{ id, folder }] }. Only photos the signed-in person may see are included. */
export async function POST(req) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return json({ error: 'Not signed in.' }, 401);
  if (!dbConfigured()) return json({ error: 'The database is not set up yet.' }, 503);

  let payload;
  try {
    const form = await req.formData();
    payload = JSON.parse(String(form.get('payload') || '{}'));
  } catch (e) { return json({ error: 'Bad request.' }, 400); }

  const asked = (Array.isArray(payload.items) ? payload.items : []).filter((x) => x && typeof x.id === 'string').slice(0, 5000);
  if (!asked.length) return json({ error: 'Nothing to download.' }, 400);
  let rows;
  try { rows = await photosForZip(me, asked.map((x) => x.id)); } catch (e) { console.error('zip lookup failed:', e.message); return json({ error: 'Could not load that.' }, 502); }

  const items = [];
  for (const it of asked) {
    const r = rows.get(it.id);
    if (!r) continue;
    const folder = String(it.folder || '').split('/').map((s) => cleanName(s, '', 80)).filter(Boolean).join('/');
    items.push({ path: `${folder ? `${folder}/` : ''}${cleanName(r.name, `${r.kind === 'video' ? 'video' : 'photo'}-${r.id}`)}`, mtime: r.taken_at, ref: r });
  }
  if (!items.length) return json({ error: 'Nothing to download.' }, 404);

  const open = async (item) => {
    const msgId = Number(item.ref.tg_msg_id);
    if (!msgId) return null;
    const info = await getDocInfo(msgId);
    if (!info || !info.size) return null;
    return streamRange(msgId, 0, info.size - 1);
  };

  const base = cleanName(payload.name, 'Nest memories', 100);
  const it = zipStream(items, open)[Symbol.asyncIterator]();
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await it.next();
        if (done) controller.close(); else controller.enqueue(value);
      } catch (e) {
        console.error('zip stream error:', e.message || e);
        controller.error(e);
      }
    },
    cancel() { it.return?.(); },
  });
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="nest-memories.zip"; filename*=UTF-8''${encodeURIComponent(`${base}.zip`)}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
