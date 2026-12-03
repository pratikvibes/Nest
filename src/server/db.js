/* Neon (Postgres). One pool per server process; the tables are created on first use. */
import { Pool } from 'pg';

const g = globalThis;

export const dbConfigured = () => Boolean(process.env.DATABASE_URL);

export function pool() {
  if (!g.__nestPool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    g.__nestPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? undefined : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000, // Neon can take a few seconds to wake up
    });
    g.__nestPool.on('error', (e) => console.error('pg pool error:', e.message));
  }
  return g.__nestPool;
}

const SCHEMA = `
create table if not exists albums (
  id text primary key,
  type text not null default 'event',
  title text not null default '',
  date text not null,
  end_date text,
  description text not null default '',
  cover text,
  tint int not null default 0,
  owner text not null default 'pratik',
  created_at timestamptz not null default now()
);
create table if not exists photos (
  id text primary key,
  album_id text,
  kind text not null default 'image',
  mime text not null default 'image/jpeg',
  name text not null default '',
  size bigint not null default 0,
  w int not null default 1,
  h int not null default 1,
  duration real,
  tg_msg_id bigint not null,
  thumb_msg_id bigint,
  taken_at text not null,
  caption text not null default '',
  owner text not null default 'pratik',
  created_at timestamptz not null default now()
);
alter table photos add column if not exists shared_with jsonb not null default '[]'::jsonb;
alter table photos add column if not exists shared_from text;
alter table photos add column if not exists edited_v bigint;
alter table albums add column if not exists created_by text;
alter table photos add column if not exists circle_ids jsonb not null default '[]'::jsonb;
/* Recently deleted: nothing is removed at once. A deleted item keeps its row with a deleted_at time and is wiped for good after 30 days (server/trash.js).
   The Telegram messages are NEVER deleted, not even then. */
alter table photos add column if not exists deleted_at timestamptz;
alter table photos add column if not exists deleted_via text;
alter table photos add column if not exists deleted_by text;
alter table albums add column if not exists deleted_at timestamptz;
alter table albums add column if not exists deleted_keep jsonb not null default '[]'::jsonb;
create table if not exists tg_ignored (msg_id bigint primary key);
create index if not exists photos_album_idx on photos (album_id);
create index if not exists photos_owner_idx on photos (owner);
create table if not exists comments (
  id text primary key,
  target_type text not null,
  target_id text not null,
  author text not null default '',
  author_id text not null default 'pratik',
  text text not null default '',
  at text not null
);
create index if not exists comments_target_idx on comments (target_type, target_id);
create table if not exists circles (
  id text not null,
  owner text not null,
  name text not null default '',
  tint int not null default 0,
  album_ids jsonb not null default '[]'::jsonb,
  primary key (owner, id)
);
alter table circles add column if not exists icon text not null default '';
alter table circles add column if not exists color text not null default '';
alter table circles add column if not exists kind text not null default 'other';
alter table circles add column if not exists deleted_at timestamptz; -- Recently deleted
create table if not exists profiles (
  user_id text primary key,
  name text,
  email text,
  image text
);
create table if not exists tg_sync (
  key text primary key,
  value text not null
);
alter table profiles add column if not exists theme text;
create table if not exists favourites (
  owner text not null,
  kind text not null,
  target_id text not null,
  primary key (owner, kind, target_id)
);
create table if not exists passwords (
  user_id text primary key,
  hash text not null
);
create table if not exists people (
  id text not null,
  owner text not null,
  name text not null default '',
  circle_id text,
  cover_face text,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (owner, id)
);
create table if not exists faces (
  id text primary key,
  owner text not null,
  photo_id text not null,
  box jsonb not null,
  emb text not null,
  person_id text,
  status text not null default 'auto',
  rej jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists faces_owner_idx on faces (owner);
create index if not exists faces_photo_idx on faces (photo_id);
create table if not exists face_scans (
  owner text not null,
  photo_id text not null,
  n int not null default 0,
  at timestamptz not null default now(),
  primary key (owner, photo_id)
);
`;

export function ready() {
  if (!g.__nestSchema) {
    g.__nestSchema = pool().query(SCHEMA).catch((e) => { g.__nestSchema = null; throw e; });
  }
  return g.__nestSchema;
}

export async function query(text, params) {
  await ready();
  return pool().query(text, params);
}

export async function tx(fn) {
  await ready();
  const c = await pool().connect();
  try {
    await c.query('begin');
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    try { await c.query('rollback'); } catch (_) {}
    throw e;
  } finally {
    c.release();
  }
}