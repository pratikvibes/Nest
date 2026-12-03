'use client';
import '../core/local/boot'; // local mode only: answers /api/* from the browser (does nothing when env is attached)
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from '../core/theme';
import { StoreProvider } from '../core/store';
import { FacesProvider } from '../core/faces';
import { SessionProvider } from '../core/session';
import { ProfilesProvider, useProfiles } from '../core/profiles';
import { UIProvider, useUI } from '../core/ui';
import { USERS } from '../core/users';
import Nav from './Nav';
import Lightbox from './Lightbox';
import UploadDialog from './UploadDialog';
import GlobalDrop from './GlobalDrop';
import ToastHost from './ToastHost';
import ConfirmHost from './ConfirmHost';
import ThumbBackfill from './ThumbBackfill';
import LocalBanner from './LocalBanner';
import LocalSeeder from './LocalSeeder';

/* The signed-in user, with any name / email / icon they have changed. */
function LiveSession({ userId, children }) {
  const { get } = useProfiles();
  return <SessionProvider user={get(userId)}>{children}</SessionProvider>;
}

/* No browser right-click menu anywhere on the site (typing fields keep theirs so paste still works). */
function NoContextMenu() {
  useEffect(() => {
    const block = (e) => { if (e.target?.closest?.('input, textarea, [contenteditable="true"]')) return; e.preventDefault(); };
    document.addEventListener('contextmenu', block);
    return () => document.removeEventListener('contextmenu', block);
  }, []);
  return null;
}

function Overlays() {
  const { viewer, upload } = useUI();
  return (
    <>
      {viewer && <Lightbox />}
      {upload && <UploadDialog key={upload.key} />}
      <NoContextMenu />
      <GlobalDrop />
      <ToastHost />
      <ConfirmHost />
      <ThumbBackfill />
      <LocalSeeder />
    </>
  );
}

export default function Shell({ userId, children }) {
  const path = usePathname();
  const user = USERS[userId] || null;
  const onLogin = path === '/login';

  // Safety net: the middleware already redirects, this only covers a cookie that expires mid-session.
  useEffect(() => { if (!user && !onLogin) window.location.replace('/login'); }, [user, onLogin]);

  if (!user || onLogin) {
    return (
      <>
        <div className="bg-pattern" aria-hidden="true" />
        <main className="page page-auth">{onLogin ? children : null}</main>
      </>
    );
  }

  return (
    <ThemeProvider>
      <ProfilesProvider>
        <LiveSession userId={userId}>
          <StoreProvider>
            <FacesProvider>
              <UIProvider>
                <div className="bg-pattern" aria-hidden="true" />
                <Nav />
                <main className="page"><LocalBanner />{children}</main>
                <Overlays />
              </UIProvider>
            </FacesProvider>
          </StoreProvider>
        </LiveSession>
      </ProfilesProvider>
    </ThemeProvider>
  );
}