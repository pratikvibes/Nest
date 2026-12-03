import { COOKIE, readSession } from '../../../../core/auth';
import { photoAccess } from '../../../../server/library';
import { getDocInfo, streamRange } from '../../../../server/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const MIME_BY_EXT = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/* Streams a photo or video out of Telegram with HTTP Range support, so <video> can seek and start playing right away.
   ?thumb=1 serves the small preview image instead. */
export async function GET(req, { params }) {
  const me = await readSession(req.cookies.get(COOKIE)?.value);
  if (!me) return json({ error: 'Not signed in.' }, 401);

  if (req.signal?.aborted) return new Response(null, { status: 499 });
  const row = await photoAccess(me, params.id).catch(() => null);
  if (!row) return json({ error: 'Not found.' }, 404);
  if (row === 'denied') return json({ error: 'Not allowed.' }, 403);

  const sp = new URL(req.url).searchParams;
  const thumb = sp.get('thumb') === '1';
  const download = sp.get('download') === '1';
  const msgId = Number(thumb ? row.thumb_msg_id : row.tg_msg_id);
  if (!msgId) return json({ error: 'Not found.' }, 404);

  if (req.signal?.aborted) return new Response(null, { status: 499 });
  let info;
  try { info = await getDocInfo(msgId); } catch (e) { console.error('media info failed:', e.message); return json({ error: 'Storage is unavailable right now.' }, 502); }
  if (!info) return json({ error: 'File not found in Telegram.' }, 404);

  const total = info.size;
  const ext = String(row.name).split('.').pop().toLowerCase();
  const mime = thumb ? 'image/jpeg' : (row.mime && row.mime !== 'application/octet-stream' ? row.mime : MIME_BY_EXT[ext] || info.mime || 'application/octet-stream');

  // Browsers play iPhone .mov (H.264) fine when it is served as mp4, but not under the quicktime type.
  const type = !download && mime === 'video/quicktime' ? 'video/mp4' : mime;
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(row.name || 'file')}`,
  };

  let start = 0;
  let end = total - 1;
  let partial = false;
  const range = req.headers.get('range');
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === '' && m[2] === '')) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    if (m[1] === '') start = Math.max(0, total - parseInt(m[2], 10));
    else {
      start = parseInt(m[1], 10);
      end = m[2] !== '' ? Math.min(parseInt(m[2], 10), total - 1) : Math.min(total - 1, start + 16 * 1024 * 1024 - 1);
    }
    if (start >= total || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    partial = true;
  }
  headers['Content-Length'] = String(end - start + 1);
  if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

  const it = streamRange(msgId, start, end)[Symbol.asyncIterator]();
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await it.next();
        if (done) controller.close(); else controller.enqueue(value);
      } catch (e) {
        console.error('stream error:', e.message || e);
        controller.error(e);
      }
    },
    cancel() { it.return?.(); },
  });
  return new Response(body, { status: partial ? 206 : 200, headers });
}