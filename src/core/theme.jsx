'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { THEME_COOKIE, THEME_MAX_AGE, cleanTheme } from './themeCookie';

const ThemeCtx = createContext({ theme: 'light', setTheme() {}, toggle() {} });
export const useTheme = () => useContext(ThemeCtx);

/* The chosen theme is saved in the database (per person) and mirrored in a cookie so the server paints it immediately.
   Every login re-applies the saved one; changing it here saves it for every device. */
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState('light');
  const touched = useRef(false);

  const apply = useCallback((t) => {
    setThemeState(t);
    document.documentElement.dataset.theme = t;
    try { document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=${THEME_MAX_AGE}; samesite=lax`; } catch (e) {}
  }, []);

  useEffect(() => {
    const t = cleanTheme(document.documentElement.dataset.theme);
    setThemeState(t);
    // The account's saved theme wins (new browser, cleared cookie, or changed on another device).
    let live = true;
    fetch('/api/theme', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && !touched.current && d && (d.theme === 'dark' || d.theme === 'light') && d.theme !== t) apply(d.theme); })
      .catch(() => {});
    return () => { live = false; };
  }, [apply]);

  const setTheme = useCallback((t) => {
    const next = cleanTheme(t);
    touched.current = true;
    apply(next);
    fetch('/api/theme', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ theme: next }) }).catch(() => {});
  }, [apply]);

  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);
  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
