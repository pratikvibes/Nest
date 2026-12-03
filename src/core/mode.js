/* LOCAL MODE (browser-only).
   Nest runs in local mode ONLY when no server environment variable is attached: none of the keys below is set.
   In that case there is no Neon database and no Telegram storage, so the whole app runs inside the browser:
   the library (events, photo records, comments, circles, people, settings) and the photo / video files are saved in this
   browser (IndexedDB + localStorage), and sign-in is a local screen lock with the password below.

   The moment ANY of these variables is set (AUTH_SECRET, DATABASE_URL, TELEGRAM_*, PRATIK_PASSWORD...), local mode switches itself
   off and the app behaves exactly like the normal Neon + Telegram deployment. */

export const LOCAL_PASSWORD = 'Nest#2026';
export const LOCAL_PLACEHOLDER = 'Enter Pass : Nest#2026';
export const LOCAL_TOKEN = 'local-pratik'; // value of the nest_session cookie in local mode (a lock, not a security feature)

export const ENV_KEYS = ['AUTH_SECRET', 'PRATIK_PASSWORD', 'DATABASE_URL', 'TELEGRAM_API_ID', 'TELEGRAM_API_HASH', 'TELEGRAM_SESSION', 'TELEGRAM_CHAT_ID'];

/* SERVER / MIDDLEWARE ONLY: is any of the env variables attached? (On the client process.env is empty, so use isLocalMode() there.) */
export function envAttached() {
  if (typeof process === 'undefined' || !process.env) return false;
  return ENV_KEYS.some((k) => String(process.env[k] || '').trim() !== '');
}

/* CLIENT: the server paints data-mode="local" on <html> when no env is attached. */
export const isLocalMode = () => typeof document !== 'undefined' && document.documentElement.dataset.mode === 'local';
