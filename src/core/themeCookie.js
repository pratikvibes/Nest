/* The theme is kept in a cookie so the server can render the right one on the very first paint (no flash).
   The cookie is refreshed from the database at every login and whenever the person switches theme. */
export const THEME_COOKIE = 'nest_theme';
export const THEME_MAX_AGE = 60 * 60 * 24 * 365;
export const cleanTheme = (t) => (t === 'dark' ? 'dark' : 'light');
