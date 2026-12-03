/* Imported once by Shell. In local mode (the server painted data-mode="local") this switches the browser-side /api in before anything loads.
   In normal (env attached) mode it does nothing at all. */
import { isLocalMode } from '../mode';
import { installLocalApi } from './api';

if (typeof window !== 'undefined' && isLocalMode()) {
  installLocalApi();
  // ask the browser to keep the photos (so it does not clear them when the disk runs low); harmless if it says no
  try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ }
}
