'use client';
import { createContext, useContext } from 'react';

const Ctx = createContext(null);
/* The signed-in user ({ id, name, initial, role }) or null. */
export const useSession = () => useContext(Ctx);
export const SessionProvider = ({ user, children }) => <Ctx.Provider value={user}>{children}</Ctx.Provider>;

/* Clears the cookie, then does a full page load so nothing from the last user stays in memory. */
export async function signOut() {
  try { await fetch('/api/logout', { method: 'POST' }); } catch (e) {}
  window.location.assign('/login');
}