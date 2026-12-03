/* Password checks (Node only: they read Neon). A password changed in Settings wins over the one in the environment. */
import { createHash, timingSafeEqual } from 'crypto';
import { passwordFor } from '../core/auth';
import { dbConfigured, query } from './db';

const enc = new TextEncoder();
const ITER = 100000;
const toB64u = (bytes) => Buffer.from(bytes).toString('base64url');
const fromB64u = (s) => new Uint8Array(Buffer.from(s, 'base64url'));

async function derive(password, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${toB64u(salt)}$${toB64u(await derive(password, salt, ITER))}`;
}

async function verifyHash(stored, attempt) {
  try {
    const [kind, iter, salt, hash] = String(stored).split('$');
    if (kind !== 'pbkdf2' || typeof attempt !== 'string') return false;
    const want = fromB64u(hash);
    const got = await derive(attempt, fromB64u(salt), Number(iter));
    return want.length === got.length && timingSafeEqual(Buffer.from(want), Buffer.from(got));
  } catch (e) { return false; }
}

export const passwordStoreReady = () => dbConfigured();

export async function storePassword(userId, password) {
  const hash = await hashPassword(password);
  await query('insert into passwords (user_id, hash) values ($1, $2) on conflict (user_id) do update set hash = excluded.hash', [userId, hash]);
}

const sha = (v) => createHash('sha256').update(String(v)).digest();

export async function checkPassword(userId, attempt) {
  if (typeof attempt !== 'string') return false;
  // Only the Render environment variable is checked (PRATIK_PASSWORD). The database is never used for passwords.
  const real = passwordFor(userId);
  if (!real) return false;
  return timingSafeEqual(sha(real), sha(attempt));
}
