/* Faces found in photos (by the browser), the people they were grouped into, and which photos were already scanned.
   Everything here belongs to the signed-in user: each person has their own people, just like their own circles.
   The browser does the detecting and grouping; the server only stores and returns it. */
import { query, tx } from './db';
import { USERS } from '../core/users';

const str = (v, max) => String(v ?? '').slice(0, max);
const STATUS = new Set(['auto', 'suggest', 'ok', 'ign']);
/* an embedding is 128 numbers squeezed into one byte each and sent as base64 (172 characters) */
const cleanEmb = (v) => (typeof v === 'string' && /^[A-Za-z0-9+/]{171}=$|^[A-Za-z0-9+/]{172}$/.test(v) ? v : null);
const cleanBox = (b) => (Array.isArray(b) && b.length === 4 && b.every((n) => Number.isFinite(Number(n))) ? b.map((n) => Math.round(Math.min(1.5, Math.max(-0.5, Number(n))) * 10000) / 10000) : null);
const list = (v, max, len = 80) => (Array.isArray(v) ? [...new Set(v.map((x) => str(x, len)))].slice(0, max) : []);

export async function loadFaces(me) {
  if (!USERS[me]) throw new Error('bad user');
  // faces of photos that no longer exist are dropped
  await query('delete from faces where owner = $1 and photo_id not in (select id from photos)', [me]);
  await query('delete from face_scans where owner = $1 and photo_id not in (select id from photos)', [me]);
  const [pe, fa, sc] = await Promise.all([
    query('select id, name, circle_id, cover_face, hidden from people where owner = $1', [me]),
    query('select id, photo_id, box, emb, person_id, status, rej from faces where owner = $1 and photo_id not in (select id from photos where deleted_at is not null)', [me]), // photos in the bin are left out (and come back on restore)
    query('select photo_id from face_scans where owner = $1 and photo_id not in (select id from photos where deleted_at is not null)', [me]),
  ]);
  return {
    people: pe.rows.map((r) => ({ id: r.id, name: r.name, circleId: r.circle_id || null, cover: r.cover_face || null, hidden: !!r.hidden })),
    faces: fa.rows.map((r) => ({ id: r.id, p: r.photo_id, b: r.box, e: r.emb, pid: r.person_id || null, s: r.status, r: Array.isArray(r.rej) && r.rej.length ? r.rej : undefined })),
    scanned: sc.rows.map((r) => r.photo_id),
  };
}

async function apply(c, me, op) {
  switch (op.type) {
    case 'saveScans': { // photos that were just scanned, with the faces found in each
      for (const s of (Array.isArray(op.scans) ? op.scans : []).slice(0, 60)) {
        const photoId = str(s?.photoId, 80);
        if (!photoId) continue;
        // only photos this person may actually see
        const ok = await c.query('select 1 from photos p left join albums a on a.id = p.album_id where p.id = $1 and ($2::boolean or p.owner = $3 or a.owner = $3 or p.shared_with @> jsonb_build_array($3::text))', [photoId, USERS[me].role === 'admin', me]);
        if (!ok.rows[0]) continue;
        const faces = (Array.isArray(s.faces) ? s.faces : []).slice(0, 30);
        let n = 0;
        for (const f of faces) {
          const box = cleanBox(f?.b);
          const emb = cleanEmb(f?.e);
          if (!f?.id || !box || !emb) continue;
          await c.query(
            'insert into faces (id, owner, photo_id, box, emb, person_id, status) values ($1,$2,$3,$4::jsonb,$5,$6,$7) on conflict (id) do nothing',
            [str(f.id, 80), me, photoId, JSON.stringify(box), emb, f.pid ? str(f.pid, 80) : null, STATUS.has(f.s) ? f.s : 'auto']
          );
          n += 1;
        }
        await c.query('insert into face_scans (owner, photo_id, n) values ($1,$2,$3) on conflict (owner, photo_id) do update set n = excluded.n, at = now()', [me, photoId, n]);
      }
      break;
    }
    case 'setFaces': { // move faces between people / change what has been confirmed
      for (const u of (Array.isArray(op.updates) ? op.updates : []).slice(0, 500)) {
        if (!u?.id) continue;
        await c.query(
          'update faces set person_id = $3, status = $4, rej = $5::jsonb where id = $1 and owner = $2',
          [str(u.id, 80), me, u.pid ? str(u.pid, 80) : null, STATUS.has(u.s) ? u.s : 'auto', JSON.stringify(list(u.r, 200))]
        );
      }
      break;
    }
    case 'addPerson': {
      const p = op.person || {};
      if (!p.id) break;
      await c.query(
        'insert into people (id, owner, name, circle_id, cover_face, hidden) values ($1,$2,$3,$4,$5,$6) on conflict (owner, id) do nothing',
        [str(p.id, 80), me, str(p.name, 60), p.circleId ? str(p.circleId, 80) : null, p.cover ? str(p.cover, 80) : null, !!p.hidden]
      );
      break;
    }
    case 'updatePerson': {
      const patch = op.patch || {};
      const sets = [];
      const vals = [];
      const add = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length + 2}`); };
      if ('name' in patch) add('name', str(patch.name, 60));
      if ('circleId' in patch) add('circle_id', patch.circleId ? str(patch.circleId, 80) : null);
      if ('cover' in patch) add('cover_face', patch.cover ? str(patch.cover, 80) : null);
      if ('hidden' in patch) add('hidden', !!patch.hidden);
      if (sets.length) await c.query(`update people set ${sets.join(', ')} where id = $1 and owner = $2`, [str(op.id, 80), me, ...vals]);
      break;
    }
    case 'deletePeople': {
      const ids = list(op.ids, 500);
      if (ids.length) await c.query('delete from people where owner = $1 and id = any($2)', [me, ids]);
      break;
    }
    default: break;
  }
}

export async function applyFaceOps(me, ops) {
  if (!USERS[me]) throw new Error('bad user');
  const todo = (Array.isArray(ops) ? ops : []).slice(0, 100);
  await tx(async (c) => { for (const op of todo) await apply(c, me, op || {}); });
}
