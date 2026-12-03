'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import UserCircle from './UserCircle';
import { useLibrary } from '../core/store';
import { useSession, signOut } from '../core/session';
import { useProfiles } from '../core/profiles';
import { useTheme } from '../core/theme';
import { useBinCount, binLabel } from '../core/binCount';

/* Mobile top-right menu: Lobby, Settings, theme and sign out live here. */
export default function UserMenu() {
  const user = useSession();
  const { lobby } = useLibrary();
  const binCount = useBinCount();
  const { loaded } = useProfiles();
  const { theme, toggle } = useTheme();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const here = path.startsWith('/lobby') || path.startsWith('/settings') || path.startsWith('/favourites');

  return (
    <div className="umenu" ref={ref}>
      <button type="button" className={`umenu-btn ${open || here ? 'on' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={`${user.name}, open menu`} onClick={() => setOpen((o) => !o)}>
        <UserCircle user={user} size="md" />
        <Icon name="down" size={15} strokeWidth={2.4} className="umenu-chev" />
        {lobby.length > 0 && <i className="umenu-dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="umenu-pop" role="menu" aria-label="Account">
          <div className="umenu-head">
            <UserCircle user={user} size="lg" />
            <span><strong>{loaded ? user.name : <span className="sk-bar sk-uname" aria-hidden="true" />}</strong><small>{user.role === 'admin' ? 'Admin' : 'Member'}</small></span>
          </div>
          <Link href="/lobby" role="menuitem" className={`umenu-item ${path.startsWith('/lobby') ? 'on' : ''}`}>
            <Icon name="lobby" size={19} /><span>Lobby</span>{lobby.length > 0 && <b>{lobby.length}</b>}
          </Link>
          <Link href="/favourites" role="menuitem" className={`umenu-item ${path.startsWith('/favourites') ? 'on' : ''}`}>
            <Icon name="heart" size={19} /><span>Favourites</span>
          </Link>
          <Link href="/settings/deleted" role="menuitem" className={`umenu-item ${path.startsWith('/settings/deleted') ? 'on' : ''}`}>
            <Icon name="trash" size={19} /><span>Recently deleted</span>{binCount > 0 && <b className="umenu-bin" aria-label={`${binCount} in the bin`}>{binLabel(binCount)}</b>}
          </Link>
          <Link href="/settings" role="menuitem" className={`umenu-item ${path.startsWith('/settings') && !path.startsWith('/settings/deleted') ? 'on' : ''}`}>
            <Icon name="settings" size={19} /><span>Settings</span>
          </Link>
          <button type="button" role="menuitem" className="umenu-item" onClick={toggle}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} /><span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
          </button>
          <button type="button" role="menuitem" className="umenu-item danger" onClick={signOut}>
            <Icon name="logout" size={19} /><span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
}