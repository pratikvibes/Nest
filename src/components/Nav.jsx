'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import UserCircle from './UserCircle';
import UserMenu from './UserMenu';
import { useLibrary } from '../core/store';
import { useSession, signOut } from '../core/session';
import { useProfiles } from '../core/profiles';
import { useTheme } from '../core/theme';
import { useUI } from '../core/ui';
import { useBinCount, binLabel } from '../core/binCount';
import NestBird, { releaseBird, callBirdHome } from './NestBird';

function LogoBadge() {
  // The bird only: the SVG is used as a mask so it takes the accent colour (no tile behind it).
  // Click it: the bird flies out of the panel and roams the site.
  return <span className="logo" aria-hidden="true" onClick={releaseBird} />;
}

/* One icon button (left of Sign out): shows only the theme you would switch TO; on tap the icons spin / fade into each other. */
function ThemeButton() {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button type="button" className={`sb-theme ${dark ? 'is-dark' : ''}`} onClick={toggle} aria-label={label} title={label}>
      <span className="sb-theme-ico sb-theme-moon" aria-hidden="true"><Icon name="moon" size={19} strokeWidth={1.9} /></span>
      <span className="sb-theme-ico sb-theme-sun" aria-hidden="true"><Icon name="sun" size={19} strokeWidth={1.9} /></span>
    </button>
  );
}

export default function Nav() {
  const path = usePathname();
  const { openUpload } = useUI();
  const { lobby } = useLibrary();
  const user = useSession();
  const binCount = useBinCount();
  const { loaded } = useProfiles();
  const isActive = (href) => (href === '/' ? path === '/' : path.startsWith(href));
  const deletedActive = isActive('/settings/deleted');
  const settingsActive = isActive('/settings') && !deletedActive; // on Recently deleted the trash icon is the lit one
  const eventsActive = isActive('/events') || path.startsWith('/albums');
  // Magic pill: which slot the sliding highlight sits on (favourites / lobby / settings have no pill slot).
  const pillActive = isActive('/') ? 'home' : isActive('/timeline') ? 'timeline' : eventsActive ? 'events' : isActive('/photos') ? 'photos' : isActive('/circles') ? 'circles' : 'none';

  /* One highlight pill for the whole sidebar: it slides to the hovered link (even in another box) and glides back to the current page. */
  const SLOTS = ['home', 'timeline', 'events', 'photos', 'circles'];
  const [dockHover, setDockHover] = useState(null); // bottom bar: the pill follows the pointer / finger, then returns to the current page
  const dockOver = (e) => { const el = e.target.closest && e.target.closest('.dock-item'); if (!el) return; const i = [...e.currentTarget.querySelectorAll('.dock-item')].indexOf(el); setDockHover(i >= 0 ? SLOTS[i] : null); };
  const dockActive = dockHover || pillActive;
  const side = useRef(null);
  const topRef = useRef(null);
  const placed = useRef(false);
  const place = (el) => {
    const box = side.current;
    const sl = box && box.querySelector('.sb-slide');
    if (!sl) return;
    box.querySelectorAll('.sb-item').forEach((x) => x.classList.toggle('hot', x === el));
    if (!el) { sl.style.opacity = '0'; return; }
    const b = box.getBoundingClientRect(); const r = el.getBoundingClientRect();
    if (!placed.current) sl.style.transition = 'none';
    sl.style.opacity = '1';
    sl.style.width = `${r.width}px`; sl.style.height = `${r.height}px`;
    sl.style.transform = `translate(${r.left - b.left}px, ${r.top - b.top}px)`;
    if (!placed.current) { void sl.offsetWidth; sl.style.transition = ''; placed.current = true; }
  };
  const settle = () => place(side.current && side.current.querySelector('.sb-item.is-active:not(.sb-add)'));
  useEffect(() => {
    settle();
    const t = setTimeout(settle, 150);
    window.addEventListener('resize', settle);
    return () => { clearTimeout(t); window.removeEventListener('resize', settle); };
  }, [path]);
  // Publish the real height of the top navbar (phone / tablet) as --topbar-h, so things that float under it (the search icon) sit exactly below it.
  useEffect(() => {
    const el = topRef.current;
    if (!el) return undefined;
    const set = () => document.documentElement.style.setProperty('--topbar-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', set);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', set); };
  }, []);
  const over = (e) => { const a = e.target.closest && e.target.closest('.sb-item:not(.sb-add)'); if (a && side.current.contains(a)) place(a); };

  return (
    <>
      <NestBird />
      {/* Desktop: slim left rail, four evenly spaced boxes */}
      <aside className="sidebar" aria-label="Sidebar" ref={side} onMouseOver={over} onFocus={over} onMouseLeave={settle} onBlur={settle}>
        <span className="sb-slide" aria-hidden="true" />
        <div className="sb-card sb-top">
          <Link href="/" className="sb-brand" aria-label="Nest home">
            <LogoBadge />
            <span className="brand-name" onClick={callBirdHome}>Nest</span>
          </Link>
          <div className="sb-userrow">
            <Link href="/settings" className="sb-me" title="Account settings">
              <UserCircle user={user} size="sm" />
              <span className="sb-name">{loaded ? user.name : <span className="sk-bar sk-uname" aria-hidden="true" />}</span>
            </Link>
            <ThemeButton />
            <button type="button" className="sb-out" onClick={() => { try { sessionStorage.removeItem('nest-bird'); } catch (e) { /* ignore */ } signOut(); }} aria-label="Sign out" title="Sign out"><Icon name="logout" size={20} strokeWidth={1.9} /></button>
          </div>
        </div>

        <nav className="sb-card sb-nav" aria-label="Browse">
          <Link href="/" className={`sb-item ${isActive('/') ? 'is-active' : ''}`} aria-current={isActive('/') ? 'page' : undefined}>
            <Icon name="home" size={21} /><span>Home</span>
          </Link>
          <Link href="/timeline" className={`sb-item ${isActive('/timeline') ? 'is-active' : ''}`} aria-current={isActive('/timeline') ? 'page' : undefined}>
            <Icon name="timeline" size={21} /><span>Timeline</span>
          </Link>
          <Link href="/events" className={`sb-item ${eventsActive ? 'is-active' : ''}`} aria-current={isActive('/events') ? 'page' : undefined}>
            <Icon name="sparkle" size={21} /><span>Events</span>
          </Link>
        </nav>

        <nav className="sb-card sb-nav" aria-label="Library">
          <Link href="/photos" className={`sb-item ${isActive('/photos') ? 'is-active' : ''}`} aria-current={isActive('/photos') ? 'page' : undefined}>
            <Icon name="grid" size={21} /><span>All photos</span>
          </Link>
          <Link href="/circles" className={`sb-item ${isActive('/circles') ? 'is-active' : ''}`} aria-current={isActive('/circles') ? 'page' : undefined}>
            <Icon name="circles" size={21} /><span>Circles</span>
          </Link>
          <Link href="/lobby" className={`sb-item ${isActive('/lobby') ? 'is-active' : ''}`} aria-current={isActive('/lobby') ? 'page' : undefined}>
            <Icon name="lobby" size={21} /><span>Lobby</span>
            {lobby.length > 0 && <b className="sb-badge">{lobby.length}</b>}
          </Link>
        </nav>

        <div className="sb-card sb-profile">
          <button type="button" className="sb-item sb-add" onClick={() => openUpload({})}>
            <Icon name="plus" size={21} strokeWidth={2.4} /><span>Add memories</span>
          </button>
          <Link href="/favourites" className={`sb-item ${isActive('/favourites') ? 'is-active' : ''}`} aria-current={isActive('/favourites') ? 'page' : undefined}>
            <Icon name="heart" size={21} /><span>Favourites</span>
          </Link>
          <div className="sb-row">
            <Link href="/settings" className={`sb-item ${settingsActive ? 'is-active' : ''}`} aria-current={settingsActive ? 'page' : undefined}>
              <Icon name="settings" size={21} /><span>Settings</span>
            </Link>
            {/* PC only (the sidebar is hidden on phones): Recently deleted, a trash icon that turns red on hover */}
            <Link href="/settings/deleted" className={`sb-trash ${deletedActive ? 'is-active' : ''}`} aria-label={binCount > 0 ? `Recently deleted, ${binCount} ${binCount === 1 ? 'item' : 'items'}` : 'Recently deleted'} aria-current={deletedActive ? 'page' : undefined} title={binCount > 0 ? `Recently deleted (${binCount})` : 'Recently deleted'}>
              <Icon name="trash" size={19} strokeWidth={1.9} />
              {binCount > 0 && <b className="sb-trash-count" aria-hidden="true">{binLabel(binCount)}</b>}
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile / tablet: one bar joined to the bottom edge: Nest + round add + profile menu on top, the five pages under them */}
      <header className="topbar" ref={topRef}>
        <Link href="/" className="brand" aria-label="Nest home">
          <LogoBadge />
          <span className="brand-name" onClick={callBirdHome}>Nest</span>
        </Link>
        <div className="topbar-right">
          <button type="button" className="topbar-add" onClick={() => openUpload({})} aria-label="Add memories" title="Add memories">
            <Icon name="plus" size={19} strokeWidth={2.6} />
          </button>
          <UserMenu />
        </div>
      </header>

      <div className="dock-row">
        <nav className="dock" data-active={dockActive} aria-label="Main" onMouseOver={dockOver} onMouseLeave={() => setDockHover(null)} onTouchEnd={() => setTimeout(() => setDockHover(null), 0)}>
          <span className="dock-lens" aria-hidden="true" />
          <Link href="/" className={`dock-item ${isActive('/') ? 'is-active' : ''} ${dockActive === 'home' ? 'hot' : ''}`} aria-current={isActive('/') ? 'page' : undefined}>
            <span className="dock-ico"><Icon name="home" size={22} /></span><span className="dock-label">Home</span>
          </Link>
          <Link href="/timeline" className={`dock-item ${isActive('/timeline') ? 'is-active' : ''} ${dockActive === 'timeline' ? 'hot' : ''}`} aria-current={isActive('/timeline') ? 'page' : undefined}>
            <span className="dock-ico"><Icon name="timeline" size={22} /></span><span className="dock-label">Timeline</span>
          </Link>
          <Link href="/events" className={`dock-item ${eventsActive ? 'is-active' : ''} ${dockActive === 'events' ? 'hot' : ''}`} aria-current={eventsActive ? 'page' : undefined}>
            <span className="dock-ico"><Icon name="sparkle" size={22} /></span><span className="dock-label">Events</span>
          </Link>
          <Link href="/photos" className={`dock-item ${isActive('/photos') ? 'is-active' : ''} ${dockActive === 'photos' ? 'hot' : ''}`} aria-current={isActive('/photos') ? 'page' : undefined}>
            <span className="dock-ico"><Icon name="grid" size={22} /></span><span className="dock-label">Photos</span>
          </Link>
          <Link href="/circles" className={`dock-item ${isActive('/circles') ? 'is-active' : ''} ${dockActive === 'circles' ? 'hot' : ''}`} aria-current={isActive('/circles') ? 'page' : undefined}>
            <span className="dock-ico"><Icon name="circles" size={22} /></span><span className="dock-label">Circles</span>
          </Link>
        </nav>
      </div>
    </>
  );
}