/* Each person's chosen theme, stored in Neon (profiles.theme). */
import { query } from './db';

export async function getTheme(userId) {
  const { rows } = await query('select theme from profiles where user_id = $1', [userId]);
  const t = rows[0]?.theme;
  return t === 'dark' || t === 'light' ? t : null;
}

export async function saveTheme(userId, theme) {
  await query(
    `insert into profiles (user_id, theme) values ($1, $2)
     on conflict (user_id) do update set theme = excluded.theme`,
    [userId, theme === 'dark' ? 'dark' : 'light']
  );
}
