/* An event / random day always keeps a cover while it has photos.
   If its cover is empty, or points at a photo that is no longer in it (deleted, moved away), the first picture of the event
   (a photo before a video, then by date) becomes the cover. A cover that is still fine is never touched. */
export async function repairCovers(c, albumIds) {
  const ids = [...new Set((albumIds || []).filter(Boolean))];
  if (!ids.length) return;
  await c.query(
    `update albums a set cover = (
         select p.id from photos p
          where p.album_id = a.id and p.deleted_at is null
          order by (p.kind = 'video'), p.taken_at, p.id
          limit 1)
      where a.id = any($1) and a.deleted_at is null
        and (a.cover is null or not exists (
              select 1 from photos q where q.id = a.cover and q.album_id = a.id and q.deleted_at is null))`,
    [ids]
  );
}   