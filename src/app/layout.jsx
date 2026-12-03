import '../styles/01-base.css';
import '../styles/02-sidebar-nav.css';
import '../styles/03-home-photos-album.css';
import '../styles/04-modals-lobby-events.css';
import '../styles/05-timeline.css';
import '../styles/06-accounts-login-settings.css';
import '../styles/07-mobile-polish.css';
import '../styles/08-login-nest.css';
import '../styles/09-timeline-pc-bottombar.css';
import '../styles/10-photos-upload-selection.css';
import '../styles/11-toasts-upload-home.css';
import '../styles/12-circles-header-slideshow-pc.css';
import '../styles/14-event-card-photos-polish.css';
import '../styles/15-all-photos-redesign.css';
import '../styles/16-favourites-search-otd.css';
import '../styles/17-circles-filter.css';
import '../styles/18-photos-rail-search.css';
import '../styles/20-classic-flat.css';
import '../styles/21-storage-stats.css';
import '../styles/22-magic-nav.css';
import '../styles/23-bottom-dock.css';
import '../styles/24-circle-picker-dropdown.css';
import '../styles/25-people-circles.css';
import '../styles/26-confirm-dialog.css';
import '../styles/27-recently-deleted.css';
import '../styles/28-image-editor.css';
import '../styles/29-local-mode.css';
import '../components/skeletons/skeleton.css';
import { cookies } from 'next/headers';
import Shell from '../components/Shell';
import { COOKIE, readSession } from '../core/auth';
import { THEME_COOKIE, cleanTheme } from '../core/themeCookie';
import { envAttached } from '../core/mode';

export const metadata = {
  title: { default: 'Nest', template: '%s · Nest' },
  description: 'A private photo nest: events, a timeline, and a lobby for everything in between.',
  icons: { icon: '/favicon.svg' },
};
export const viewport = { themeColor: '#F6F6F6', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }) {
  const userId = await readSession(cookies().get(COOKIE)?.value);
  const theme = cleanTheme(cookies().get(THEME_COOKIE)?.value);
  const mode = envAttached() ? 'server' : 'local'; // no env attached = browser-only local mode (see core/mode.js)
  return (
    <html lang="en" data-theme={theme} data-mode={mode} suppressHydrationWarning>
      <body><Shell userId={userId}>{children}</Shell></body>
    </html>
  );
}