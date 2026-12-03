/* "Recently deleted". Deleting a photo, an event / random day or a circle only hides it (deleted_at); it stays here for 30 days and
   can be restored. After that it is wiped from the database for good, or earlier when someone presses "Delete forever" on the bin page.

   STRICT RULE: nothing in this file (or anywhere in the website) ever deletes a message from Telegram. The photos and videos stay in the
   channel forever. When an item is wiped, its Telegram message ids go on the `tg_ignored` list so the channel watcher does not import it again. */
import { query, tx } from './db';
import { ignoreMessages } from './telegram';
import { USERS } from '../core/users';
import { repairCovers } from './covers';

const g = globalThis;
export const KEEP_DAYS = 30;
const str = (v, max) => String(v ?? '').slice(0, max);

/* ---------- what is in the bin ---------- */
const photoRow = (r) => {
  const o = { id: r.id, kind: r.kind, mime: r.mime, name: r.name, size: Number(r.size), w: r.w, h: r.h, duration: r.duration, takenAt: r.taken_at, owner: r.owner, deletedAt: new Date(r.deleted_at).toISOString() };
  if (r.thumb_msg_id) o.th = 1;
  return o;
};

export async function loadTrash(me) {
  if (!USERS[me]) throw new Error('bad user');
  const admin = USERS[me].role === 'admin';
  const [p, a, c] = await Promise.all([
    query(`select * from photos where deleted_at is not null and deleted_via is null and (${admin ? 'true' : 'owner = $1'}) order by deleted_at desc limit 3000`, admin ? [] : [me]),
    query(`select a.id, a.type, a.title, a.date, a.end_date, a.owner, a.cover, a.deleted_at,
             (select count(*) from photos p where p.deleted_via = a.id) + jsonb_array_length(a.deleted_keep) as n,
             (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'th', x.thumb_msg_id is not null)), '[]'::jsonb)
                from (select p.id, p.thumb_msg_id from photos p
                      where p.deleted_via = a.id or p.id in (select jsonb_array_elements_text(a.deleted_keep))
                      order by (p.id = a.cover) desc, p.taken_at limit 4) x) as prev
           from albums a where a.deleted_at is not null and (${admin ? 'true' : 'a.owner = $1'}) order by a.deleted_at desc`, admin ? [] : [me]),
    query(`select c.*, (select count(*) from photos p where p.deleted_at is null and p.circle_ids @> jsonb_build_array(c.id)) as n
           from circles c where c.owner = $1 and c.deleted_at is not null order by c.deleted_at desc`, [me]),
  ]);
  return {
    photos: p.rows.map(photoRow),
    albums: a.rows.map((r) => ({ id: r.id, type: r.type, title: r.title, date: r.date, endDate: r.end_date, owner: r.owner, count: Number(r.n), prev: r.prev || [], deletedAt: new Date(r.deleted_at).toISOString() })),
    circles: c.rows.map((r) => ({ id: r.id, name: r.name, tint: r.tint, icon: r.icon || '', color: r.color || '', kind: r.kind === 'person' ? 'person' : 'other', photos: Number(r.n), events: Array.isArray(r.album_ids) ? r.album_ids.length : 0, deletedAt: new Date(r.deleted_at).toISOString() })),
  };
}

/* Just how many things are in the bin (for the little count on the sidebar / menu). Same rules as loadTrash, no rows. */
export async function countTrash(me) {
  if (!USERS[me]) throw new Error('bad user');
  const admin = USERS[me].role === 'admin';
  const [p, a, c] = await Promise.all([
    query(`select count(*)::int as n from photos where deleted_at is not null and deleted_via is null and (${admin ? 'true' : 'owner = $1'})`, admin ? [] : [me]),
    query(`select count(*)::int as n from albums where deleted_at is not null and (${admin ? 'true' : 'owner = $1'})`, admin ? [] : [me]),
    query('select count(*)::int as n from circles where owner = $1 and deleted_at is not null', [me]),
  ]);
  return p.rows[0].n + a.rows[0].n + c.rows[0].n;
}

/* ---------- wiping for good (database only) ---------- */
async function wipePhotos(c, ids) {
  if (!ids.length) return;
  const { rows } = await c.query('delete from photos where id = any($1) returning id, tg_msg_id, thumb_msg_id', [ids]);
  const msgs = [];
  for (const r of rows) { msgs.push(Number(r.tg_msg_id)); if (r.thumb_msg_id) msgs.push(Number(r.thumb_msg_id)); }
  const done = rows.map((r) => r.id);
  if (done.length) {
    await c.query(`delete from comments where target_type = 'photo' and target_id = any($1)`, [done]);
    await c.query(`delete from favourites where kind = 'photo' and target_id = any($1)`, [done]);
    const hit = await c.query('update albums set cover = null where cover = any($1) returning id', [done]);
    await repairCovers(c, hit.rows.map((r) => r.id)); // an event that lost its cover for good takes another photo
  }
  if (msgs.length) await c.query('insert into tg_ignored (msg_id) select unnest($1::bigint[]) on conflict do nothing', [msgs]);
  ignoreMessages(msgs);
}
async function wipeAlbums(c, ids) {
  for (const id of ids) {
    const via = await c.query('select id from photos where deleted_via = $1', [id]);
    await wipePhotos(c, via.rows.map((r) => r.id));
    await c.query(`delete from comments where target_type = 'album' and target_id = $1`, [id]);
    await c.query(`delete from favourites where kind = 'album' and target_id = $1`, [id]);
    await c.query('delete from albums where id = $1', [id]);
  }
}

/* The person pressed "Delete forever" on the bin page. Only the person's own items (the admin's: anyone's). */
export async function purgeItems(me, items) {
  if (!USERS[me]) throw new Error('bad user');
  const admin = USERS[me].role === 'admin';
  const list = (Array.isArray(items) ? items : []).slice(0, 3000);
  const pick = (kind) => [...new Set(list.filter((x) => x?.kind === kind).map((x) => str(x.id, 80)).filter(Boolean))];
  await tx(async (c) => {
    const p = pick('photo');
    if (p.length) {
      const r = await c.query(`select id from photos where id = any($1) and deleted_at is not null and (${admin ? 'true' : 'owner = $2'})`, admin ? [p] : [p, me]);
      await wipePhotos(c, r.rows.map((x) => x.id));
    }
    const al = pick('album');
    if (al.length) {
      const r = await c.query(`select id from albums where id = any($1) and deleted_at is not null and (${admin ? 'true' : 'owner = $2'})`, admin ? [al] : [al, me]);
      await wipeAlbums(c, r.rows.map((x) => x.id));
    }
    const ci = pick('circle');
    if (ci.length) await c.query('delete from circles where id = any($1) and owner = $2 and deleted_at is not null', [ci, me]);
  });
}

export async function emptyTrash(me) {
  const t = await loadTrash(me);
  await purgeItems(me, [...t.photos.map((x) => ({ kind: 'photo', id: x.id })), ...t.albums.map((x) => ({ kind: 'album', id: x.id })), ...t.circles.map((x) => ({ kind: 'circle', id: x.id }))]);
}

/* Everything that has been in the bin for 30 days goes for good (for every person). */
export async function purgeExpired() {
  const cut = `now() - interval '${KEEP_DAYS} days'`;
  await tx(async (c) => {
    const al = await c.query(`select id from albums where deleted_at < ${cut}`);
    await wipeAlbums(c, al.rows.map((r) => r.id));
    const ph = await c.query(`select id from photos where deleted_at < ${cut}`);
    await wipePhotos(c, ph.rows.map((r) => r.id));
    await c.query(`delete from circles where deleted_at < ${cut}`);
  });
}

/* Run it lazily (when the library is loaded, at most every half hour) and from a timer on the server. */
export function purgeSoon() {
  const now = Date.now();
  if (g.__nestPurgeAt && now - g.__nestPurgeAt < 30 * 60 * 1000) return;
  g.__nestPurgeAt = now;
  purgeExpired().catch((e) => { g.__nestPurgeAt = 0; console.error('[trash] purge failed:', e.message); });
}
export function startTrashPurge() {
  if (g.__nestPurgeTimer) return;
  g.__nestPurgeTimer = setInterval(purgeSoon, 6 * 60 * 60 * 1000);
  g.__nestPurgeTimer.unref?.();
  setTimeout(purgeSoon, 90 * 1000).unref?.();
}