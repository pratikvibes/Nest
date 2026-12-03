/* Reads and writes the library in Neon. The client sends the same small actions its reducer uses ("ops"). */
import { query, tx } from './db';
import { ignoreMessages, isOwnRecent } from './telegram';
import { purgeSoon } from './trash';
import { repairCovers } from './covers';
import { USERS } from '../core/users';

const g = globalThis;
const str = (v, max) => String(v ?? '').slice(0, max);
const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);

/* ---------- row -> client shapes ---------- */
const album = (r) => ({ id: r.id, type: r.type, title: r.title, date: r.date, endDate: r.end_date, description: r.description, cover: r.cover, tint: r.tint, owner: r.owner, createdBy: r.created_by || r.owner });
/* Slim shape: no URLs (the browser builds /api/media/<id> itself) and no empty fields. `th: 1` means a preview image exists. */
const photo = (r) => {
  const o = { id: r.id, albumId: r.album_id, kind: r.kind, mime: r.mime, name: r.name, size: Number(r.size), w: r.w, h: r.h, duration: r.duration, takenAt: r.taken_at, caption: r.caption, owner: r.owner };
  if (r.thumb_msg_id) o.th = 1;
  if (r.edited_v) o.ev = Number(r.edited_v); // edited in the app: changes the image URL so browsers drop the old cached picture
  if (r.shared_from) o.sharedFrom = r.shared_from;
  if (Array.isArray(r.shared_with) && r.shared_with.length) o.sharedWith = r.shared_with;
  if (Array.isArray(r.circle_ids) && r.circle_ids.length) o.circleIds = r.circle_ids;
  return o;
};
const comment = (r) => ({ id: r.id, targetType: r.target_type, targetId: r.target_id, author: r.author, authorId: r.author_id, text: r.text, at: r.at });
const circle = (r) => { const o = { id: r.id, name: r.name, tint: r.tint, albumIds: Array.isArray(r.album_ids) ? r.album_ids : [] }; if (r.icon) o.icon = r.icon; if (r.color) o.color = r.color; if (r.kind === 'person') o.kind = 'person'; return o; };

export async function loadLibrary(me) {
  purgeSoon(); // wipes what has been in "Recently deleted" for 30 days (at most every half hour; never touches Telegram)
  const admin = USERS[me]?.role === 'admin';
  const [a, p, c, ci, fv] = await Promise.all([
    admin ? query('select * from albums where deleted_at is null') : query('select * from albums where owner = $1 and deleted_at is null', [me]),
    admin
      ? query('select * from photos where deleted_at is null')
      : query('select * from photos where deleted_at is null and (owner = $1 or album_id in (select id from albums where owner = $1 and deleted_at is null) or shared_with @> jsonb_build_array($1::text))', [me]),
    admin
      ? query('select * from comments')
      : query(`select * from comments where
          (target_type = 'album' and target_id in (select id from albums where owner = $1 and deleted_at is null)) or
          (target_type = 'photo' and target_id in (select id from photos where deleted_at is null and (owner = $1 or album_id in (select id from albums where owner = $1 and deleted_at is null) or shared_with @> jsonb_build_array($1::text))))`, [me]),
    query('select * from circles where owner = $1 and deleted_at is null', [me]),
    query('select kind, target_id from favourites where owner = $1', [me]), // hearts and stars are personal: each person has their own
  ]);
  const favs = { photos: fv.rows.filter((r) => r.kind === 'photo').map((r) => r.target_id), albums: fv.rows.filter((r) => r.kind === 'album').map((r) => r.target_id) };
  return { albums: a.rows.map(album), photos: p.rows.map(photo), comments: c.rows.map(comment), circles: ci.rows.map(circle), favs };
}

/* A counter that goes up whenever the library changes, so the browser can ask "anything new?" with one tiny query instead of downloading everything. */
export async function libraryVersion() {
  const { rows } = await query("select value from tg_sync where key = 'libver'");
  return rows[0]?.value || '0';
}
export async function bumpVersion() {
  await query("insert into tg_sync (key, value) values ('libver', '1') on conflict (key) do update set value = ((tg_sync.value)::bigint + 1)::text");
}

/* Can this user see the photo? (used by the media route). Answers are remembered for a few minutes, and forgotten on any change. */
const ACCESS = (g.__nestAccess = g.__nestAccess || new Map());
const ACCESS_TTL = 5 * 60 * 1000;
export async function photoAccess(me, id) {
  const key = `${me}:${id}`;
  const hit = ACCESS.get(key);
  if (hit && Date.now() - hit.t < ACCESS_TTL) return hit.v;
  const out = await photoAccessUncached(me, id);
  if (out) {
    if (ACCESS.size >= 20000) ACCESS.delete(ACCESS.keys().next().value);
    ACCESS.set(key, { v: out, t: Date.now() });
  }
  return out;
}
async function photoAccessUncached(me, id) {
  const { rows } = await query('select p.*, a.owner as album_owner from photos p left join albums a on a.id = p.album_id where p.id = $1', [id]);
  const r = rows[0];
  if (!r) return null;
  const admin = USERS[me]?.role === 'admin';
  const shared = Array.isArray(r.shared_with) && r.shared_with.includes(me); // the admin shared this one with me
  if (!admin && r.owner !== me && r.album_owner !== me && !shared) return 'denied';
  return r;
}

/* The photos of a zip download that this user may see, keyed by id (one query for the whole batch). */
export async function photosForZip(me, ids) {
  const list = [...new Set((ids || []).map((x) => str(x, 80)))].slice(0, 5000);
  if (!list.length) return new Map();
  const admin = USERS[me]?.role === 'admin';
  const { rows } = await query('select p.*, a.owner as album_owner from photos p left join albums a on a.id = p.album_id where p.id = any($1)', [list]);
  const out = new Map();
  for (const r of rows) {
    const shared = Array.isArray(r.shared_with) && r.shared_with.includes(me);
    if (admin || r.owner === me || r.album_owner === me || shared) out.set(r.id, r);
  }
  return out;
}

/* ---------- patches (only these fields can be changed) ---------- */
const ALBUM_COLS = { title: 'title', type: 'type', date: 'date', endDate: 'end_date', description: 'description', cover: 'cover', tint: 'tint' };
const PHOTO_COLS = { caption: 'caption', albumId: 'album_id', takenAt: 'taken_at', circleIds: 'circle_ids', duration: 'duration' };
const CIRCLE_COLS = { name: 'name', tint: 'tint', albumIds: 'album_ids', icon: 'icon', color: 'color', kind: 'kind' };

const cleanColor = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6})?$/.test(v) ? v : '');

function setClause(patch, cols, from) {
  const sets = [];
  const vals = [];
  for (const [k, col] of Object.entries(cols)) {
    if (!(k in (patch || {}))) continue;
    let v = patch[k];
    if (k === 'takenAt') { if (!isDate(v)) continue; v = str(v, 40); } // the date the person chose; never empty or malformed
    else if (k === 'albumIds' || k === 'circleIds') v = JSON.stringify(Array.isArray(v) ? v.map((x) => str(x, 80)).slice(0, 2000) : []);
    else if (k === 'duration') { v = Number(v); if (!Number.isFinite(v) || v <= 0 || v > 86400) continue; } // a video's length in seconds (read in the browser for old videos that had none)
    else if (k === 'tint') v = int(v);
    else if (k === 'color') v = cleanColor(v); // custom colour / gradient: "#rrggbb" or "#rrggbb,#rrggbb"; empty clears it
    else if (k === 'icon') v = typeof v === 'string' && v.startsWith('data:image/') ? str(v, 60000) : ''; // small data-URL; empty clears it
    else if (k === 'kind') v = v === 'person' ? 'person' : 'other'; // which part of the circles panel it sits in
    else if (k === 'title') v = str(v, 200);
    else if (k === 'description') v = str(v, 4000);
    else if (k === 'caption') v = str(v, 2000);
    else if (v !== null && v !== undefined) v = str(v, 80);
    vals.push(v ?? null);
    sets.push(`${col} = $${from + vals.length - 1}`);
  }
  return { sets, vals };
}

/* A normal user may only file photos into an event / day they own (the admin may use any). */
async function canFile(c, me, admin, albumId) {
  if (!albumId || admin) return true;
  const { rows } = await c.query('select 1 from albums where id = $1 and owner = $2', [albumId, me]);
  return Boolean(rows[0]);
}

/* When photos / videos owned by someone else are filed into an event or random day that is still the admin's and holds nothing of the admin's,
   the event / day goes to that owner too. Mixed events stay as they are. */
async function handOverIfTheirs(c, albumId) {
  if (!albumId) return;
  const { rows: a } = await c.query('select owner from albums where id = $1', [albumId]);
  if (!a[0] || USERS[a[0].owner]?.role !== 'admin') return;
  const { rows: p } = await c.query('select distinct owner from photos where album_id = $1', [albumId]);
  const owners = p.map((r) => r.owner);
  if (owners.length !== 1 || owners[0] === a[0].owner) return; // empty, the admin's own, or a mix of people
  await c.query('update albums set created_by = coalesce(created_by, owner), owner = $2 where id = $1', [albumId, owners[0]]);
}

/* Applies one op. `owns` limits updates and deletes to the user's own rows unless they are the admin. Returns Telegram message ids to delete. */
async function apply(c, me, admin, op) {
  const mine = (alias = '') => `(${admin ? 'true' : `${alias}owner = '${me}'`})`; // me is one of the two fixed user ids
  const gone = [];
  switch (op.type) {
    case 'addAlbum': {
      const a = op.album || {};
      if (!a.id || !isDate(a.date)) break;
      await c.query(
        `insert into albums (id, type, title, date, end_date, description, cover, tint, owner) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (id) do nothing`,
        [str(a.id, 80), a.type === 'day' ? 'day' : 'event', str(a.title, 200), str(a.date, 10), a.endDate ? str(a.endDate, 10) : null, str(a.description, 4000), a.cover ? str(a.cover, 80) : null, int(a.tint), me]
      );
      break;
    }
    case 'updateAlbum': {
      const { sets, vals } = setClause(op.patch, ALBUM_COLS, 2);
      if (sets.length) await c.query(`update albums set ${sets.join(', ')} where id = $1 and ${mine()}`, [str(op.id, 80), ...vals]);
      break;
    }
    case 'deleteAlbum': {
      const id = str(op.id, 80);
      const { rows } = await c.query(`select id from albums where id = $1 and deleted_at is null and ${mine()}`, [id]);
      if (!rows[0]) break;
      const live = await c.query('select id from photos where album_id = $1 and deleted_at is null', [id]);
      if (op.quiet && !live.rows.length) { // an emptied random day tidying itself up: nothing to bring back, so no trace in the bin
        await c.query(`delete from comments where target_type = 'album' and target_id = $1`, [id]);
        await c.query(`delete from favourites where kind = 'album' and target_id = $1`, [id]);
        await c.query('delete from albums where id = $1', [id]);
        break;
      }
      if (op.keepPhotos) { // the album goes to the bin; its photos stay in the library (lobby). Their ids are remembered so a restore puts them back.
        await c.query('update albums set deleted_at = now(), deleted_keep = $2::jsonb where id = $1', [id, JSON.stringify(live.rows.map((r) => r.id))]);
        await c.query('update photos set album_id = null where album_id = $1 and deleted_at is null', [id]);
      } else { // the album and every photo in it go to the bin together (deleted_via ties them to the album)
        await c.query(`update photos set deleted_at = now(), deleted_via = $1, deleted_by = '${me}' where album_id = $1 and deleted_at is null`, [id]);
        await c.query(`update albums set deleted_at = now(), deleted_keep = '[]'::jsonb where id = $1`, [id]);
      }
      break;
    }
    case 'addPhotos': {
      const touched = new Set(); // events that got photos: one with no (or a gone) cover takes the new upload as its cover
      for (const p of (op.photos || []).slice(0, 100)) {
        const tg = int(p.tgMsgId);
        if (!p.id || tg <= 0) continue;
        if (!(await canFile(c, me, admin, p.albumId ? str(p.albumId, 80) : null))) p.albumId = null; // not their event: lands in their lobby
        if (p.albumId) touched.add(str(p.albumId, 80));
        const taken = isDate(p.takenAt) ? str(p.takenAt, 40) : new Date().toISOString(); // the date the person confirmed, not the upload time
        const circles = Array.isArray(p.circleIds) ? [...new Set(p.circleIds.map((x) => str(x, 80)))].slice(0, 200) : [];
        await c.query(
          `insert into photos (id, album_id, kind, mime, name, size, w, h, duration, tg_msg_id, thumb_msg_id, taken_at, caption, owner, circle_ids)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) on conflict (id) do nothing`,
          [str(p.id, 80), p.albumId ? str(p.albumId, 80) : null, p.kind === 'video' ? 'video' : 'image', str(p.mime, 100), str(p.name, 300), int(p.size), Math.max(1, int(p.w, 1)), Math.max(1, int(p.h, 1)),
            Number.isFinite(Number(p.duration)) ? Number(p.duration) : null, tg, int(p.thumbMsgId) > 0 ? int(p.thumbMsgId) : null, taken, str(p.caption, 2000), me, JSON.stringify(circles)]
        );
      }
      await repairCovers(c, [...touched]);
      break;
    }
    case 'setPhotosDate': { // one day for a whole group; every photo keeps its own time of day so the order inside the day stays
      const ids = (op.ids || []).map((x) => str(x, 80)).slice(0, 500);
      if (!ids.length || !isDate(op.date)) break;
      await c.query(`update photos set taken_at = $2::text || substr(taken_at, 11) where id = any($1) and ${mine()}`, [ids, str(op.date, 10)]);
      break;
    }
    case 'circlePhotos': { // add / remove circles on a group of photos; circles of the other person on the same photo are left alone
      const ids = (op.ids || []).map((x) => str(x, 80)).slice(0, 500);
      const add = (op.add || []).map((x) => str(x, 80)).slice(0, 200);
      const remove = new Set((op.remove || []).map((x) => str(x, 80)).slice(0, 200));
      if (!ids.length || (!add.length && !remove.size)) break;
      const { rows } = await c.query(`select id, circle_ids from photos where id = any($1) and ${mine()}`, [ids]);
      for (const r of rows) {
        const cur = Array.isArray(r.circle_ids) ? r.circle_ids : [];
        const next = [...new Set([...cur.filter((x) => !remove.has(x)), ...add])].slice(0, 200);
        if (next.length !== cur.length || next.some((x, i) => x !== cur[i])) await c.query('update photos set circle_ids = $2::jsonb where id = $1', [r.id, JSON.stringify(next)]);
      }
      break;
    }
    case 'movePhotos': {
      const ids = (op.ids || []).map((x) => str(x, 80)).slice(0, 500);
      const target = op.albumId ? str(op.albumId, 80) : null;
      if (!ids.length || !(await canFile(c, me, admin, target))) break;
      const from = await c.query(`select distinct album_id from photos where id = any($1) and album_id is not null and ${mine()}`, [ids]);
      await c.query(`update photos set album_id = $2 where id = any($1) and ${mine()}`, [ids, target]);
      await repairCovers(c, [...from.rows.map((r) => r.album_id), target]); // the event they left picks a new cover if it lost its own; the one they joined gets one if it had none
      if (admin) await handOverIfTheirs(c, target);
      break;
    }
    case 'deletePhotos': { // to the bin (comments, hearts and circles stay, so a restore brings the photo back exactly as it was)
      const ids = (op.ids || []).map((x) => str(x, 80)).slice(0, 500);
      if (!ids.length) break;
      const del = await c.query(`update photos set deleted_at = now(), deleted_by = '${me}', deleted_via = null where id = any($1) and deleted_at is null and ${mine()} returning album_id`, [ids]);
      await repairCovers(c, del.rows.map((r) => r.album_id)); // a deleted cover is replaced by another photo of the event
      break;
    }
    case 'restore': { // from the bin: { items: [{ kind: 'photo' | 'album' | 'circle', id }] }
      for (const it of (Array.isArray(op.items) ? op.items : []).slice(0, 500)) {
        const id = str(it?.id, 80);
        if (!id) continue;
        if (it.kind === 'photo') {
          const back = await c.query(`update photos set deleted_at = null, deleted_via = null, deleted_by = null where id = $1 and deleted_at is not null and ${mine()} returning album_id`, [id]);
          await repairCovers(c, back.rows.map((r) => r.album_id));
        } else if (it.kind === 'album') {
          const r = await c.query(`update albums set deleted_at = null where id = $1 and deleted_at is not null and ${mine()} returning deleted_keep`, [id]);
          if (!r.rows[0]) continue;
          await c.query('update photos set deleted_at = null, deleted_via = null, deleted_by = null where deleted_via = $1', [id]);
          const keep = Array.isArray(r.rows[0].deleted_keep) ? r.rows[0].deleted_keep : [];
          if (keep.length) await c.query('update photos set album_id = $1 where id = any($2) and album_id is null and deleted_at is null', [id, keep]);
          await c.query(`update albums set deleted_keep = '[]'::jsonb where id = $1`, [id]);
          await repairCovers(c, [id]);
        } else if (it.kind === 'circle') {
          await c.query('update circles set deleted_at = null where id = $1 and owner = $2 and deleted_at is not null', [id, me]);
        }
      }
      break;
    }
    case 'transferAlbum': { // admin only: hand a whole event / random day (and every photo in it) to the other person, or take it back. The photos follow the album.
      if (!admin) break;
      const to = str(op.userId, 40);
      if (!USERS[to]) break;
      const id = str(op.id, 80);
      const { rows } = await c.query('select owner from albums where id = $1', [id]);
      if (!rows[0] || rows[0].owner === to) break;
      await c.query('update albums set created_by = coalesce(created_by, owner), owner = $2 where id = $1', [id, to]); // remember who made it
      await c.query(
        'update photos set shared_from = case when $3::boolean then owner else null end, owner = $2 where album_id = $1 and owner <> $2',
        [id, to, USERS[to].role !== 'admin']
      );
      break;
    }
    case 'setThumb': { // a preview image for a video that had none
      const tid = int(op.thumbMsgId);
      if (tid > 0) await c.query(`update photos set thumb_msg_id = $2 where id = $1 and kind = 'video' and thumb_msg_id is null and ${mine()}`, [str(op.id, 80), tid]);
      break;
    }
    case 'replaceImage': { // a photo edited in the app (rotate / crop / zoom): the new file (and its preview) replaces the old one
      const tg = int(op.tgMsgId);
      if (tg <= 0 || !isOwnRecent(tg)) break; // only a file this server just stored in Telegram
      const tid = int(op.thumbMsgId);
      const th = tid > 0 && isOwnRecent(tid) ? tid : null;
      await c.query(
        `update photos set tg_msg_id = $2, thumb_msg_id = $3, size = $4, w = $5, h = $6, mime = $7, name = $8, edited_v = $9 where id = $1 and kind = 'image' and ${mine()}`,
        [str(op.id, 80), tg, th, int(op.size), Math.max(1, int(op.w, 1)), Math.max(1, int(op.h, 1)), str(op.mime, 100) || 'image/jpeg', str(op.name, 300), int(op.ev) > 0 ? int(op.ev) : Date.now()]
      );
      break;
    }
    case 'updatePhoto': {
      if (op.patch && Object.hasOwn(op.patch, 'albumId')) {
        const target = op.patch.albumId ? str(op.patch.albumId, 80) : null;
        if (!(await canFile(c, me, admin, target))) op.patch = { ...op.patch, albumId: undefined }; // not their event: ignore the move
        else if (admin && target) op.after = target;
      }
      const { sets, vals } = setClause(op.patch, PHOTO_COLS, 2);
      if (sets.length) await c.query(`update photos set ${sets.join(', ')} where id = $1 and ${mine()}`, [str(op.id, 80), ...vals]);
      if (op.after) await handOverIfTheirs(c, op.after);
      break;
    }
    case 'addCircle': {
      const ci = op.circle || {};
      if (!ci.id) break;
      await c.query(
        `insert into circles (id, owner, name, tint, album_ids, icon, color, kind) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (owner, id) do nothing`,
        [str(ci.id, 80), me, str(ci.name, 60), int(ci.tint), JSON.stringify(Array.isArray(ci.albumIds) ? ci.albumIds.map((x) => str(x, 80)).slice(0, 2000) : []), typeof ci.icon === 'string' && ci.icon.startsWith('data:image/') ? str(ci.icon, 60000) : '', cleanColor(ci.color), ci.kind === 'person' ? 'person' : 'other']
      );
      break;
    }
    case 'updateCircle': {
      const id = str(op.id, 80);
      const { sets, vals } = setClause(op.patch, CIRCLE_COLS, 3);
      if (!sets.length) break;
            await c.query(`insert into circles (id, owner, name, tint, album_ids) values ($1, $2, '', 0, '[]') on conflict (owner, id) do nothing`, [id, me]);
      await c.query(`update circles set ${sets.join(', ')} where id = $1 and owner = $2`, [id, me, ...vals]);
      break;
    }
    case 'deleteCircle': // to the bin; `quiet` (two people merged into one circle) removes it for good, there is nothing to bring back
      if (op.quiet) await c.query('delete from circles where id = $1 and owner = $2', [str(op.id, 80), me]);
      else await c.query('update circles set deleted_at = now() where id = $1 and owner = $2 and deleted_at is null', [str(op.id, 80), me]);
      break;
    case 'addComment': {
      const m = op.comment || {};
      if (!m.id || !['album', 'photo'].includes(m.targetType) || !m.targetId) break;
      await c.query(
        `insert into comments (id, target_type, target_id, author, author_id, text, at) values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do nothing`,
        [str(m.id, 80), m.targetType, str(m.targetId, 80), str(m.author, 60), me, str(m.text, 4000), str(m.at, 40)]
      );
      break;
    }
    case 'favPhotos': { // a heart on photos: personal to the person who pressed it
      const ids = (op.ids || []).map((x) => str(x, 80)).slice(0, 500);
      if (!ids.length) break;
      if (op.on === false) await c.query(`delete from favourites where owner = $1 and kind = 'photo' and target_id = any($2)`, [me, ids]);
      else await c.query(`insert into favourites (owner, kind, target_id) select $1::text, 'photo', x from unnest($2::text[]) x on conflict do nothing`, [me, ids]);
      break;
    }
    case 'favAlbum': { // a star on an event or random day
      const id = str(op.id, 80);
      if (!id) break;
      if (op.on === false) await c.query(`delete from favourites where owner = $1 and kind = 'album' and target_id = $2`, [me, id]);
      else await c.query(`insert into favourites (owner, kind, target_id) values ($1, 'album', $2) on conflict do nothing`, [me, id]);
      break;
    }
    case 'deleteComment':
      await c.query(`delete from comments where id = $1 and (${admin ? 'true' : `author_id = '${me}'`})`, [str(op.id, 80)]);
      break;
    default: break;
  }
  return gone;
}

export async function applyOps(me, ops) {
  const admin = USERS[me]?.role === 'admin';
  if (!USERS[me]) throw new Error('bad user');
  const list = (Array.isArray(ops) ? ops : []).slice(0, 200);
  const gone = await tx(async (c) => {
    const out = [];
    for (const op of list) out.push(...(await apply(c, me, admin, op || {})));
    return out;
  });
  if (list.length) {
    ACCESS.clear();
    bumpVersion().catch((e) => console.error('[library] version bump failed:', e.message));
  }
  if (gone.length) ignoreMessages(gone); // the website never deletes from Telegram: the files stay in the channel
}

/* ---------- profiles ---------- */
export async function loadProfiles() {
  const { rows } = await query('select user_id, name, email, image from profiles');
  const out = {};
  for (const r of rows) out[r.user_id] = { name: r.name || '', email: r.email || '', image: r.image || '' };
  return out;
}

export async function saveProfile(userId, p) {
  await query(
    `insert into profiles (user_id, name, email, image) values ($1,$2,$3,$4)
     on conflict (user_id) do update set name = excluded.name, email = excluded.email, image = excluded.image`,
    [userId, str(p.name, 30), str(p.email, 120), str(p.image, 150000)]
  );
}