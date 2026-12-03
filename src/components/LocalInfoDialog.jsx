'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { ENV_KEYS, LOCAL_PASSWORD } from '../core/mode';

/* Instructions for local (browser-only) mode: what it is, how to sign in, how to keep the photos safe, and how to go online. */
export default function LocalInfoDialog({ onClose }) {
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); setTimeout(onClose, 180); };
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }); // eslint-disable-line

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="loc-title">
      <div className="lb-scrim" onClick={close} />
      <div className="modal-card loc-card">
        <div className="modal-head">
          <div><h2 id="loc-title">You are in local mode</h2><p className="cm-sub">No server is attached, so Nest runs entirely in this browser.</p></div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="modal-body loc-body">
          <section>
            <h3>How it works</h3>
            <p>Your events, photos, videos, comments, circles and settings are saved <b>in this browser on this device</b> (IndexedDB and local storage). Nothing is sent anywhere. Every feature works as usual, including the bin, circles, favourites, the photo editor, face grouping and zip downloads.</p>
          </section>
          <section>
            <h3>Sample photos</h3>
            <p>The first time, Nest fills itself with about 540 sample pictures (drawn in your browser, nothing downloaded) in 12 events, some random days and the lobby. Remove them in <b>Settings › Local mode</b>; your own photos are never touched.</p>
          </section>
          <section>
            <h3>Signing in</h3>
            <p>On the login page tap the letter <b>N</b> three times. The password box shows the password: <code>{LOCAL_PASSWORD}</code>. It is only a screen lock for this browser, not real security.</p>
          </section>
          <section>
            <h3>Keep your photos safe</h3>
            <ul>
              <li>Press <b>Back up now</b> in <b>Settings › Local mode</b> now and then. It saves everything into one file you keep.</li>
              <li>Clearing “site data” or “cookies and storage” for this site <b>erases</b> the nest. Private / incognito windows forget everything when closed.</li>
              <li>Data does not follow you to another browser or device. Use a backup file to move it (Settings › Local mode › Restore).</li>
              <li>How much fits depends on your browser and free disk space. Settings shows how much is used.</li>
            </ul>
          </section>
          <section>
            <h3>Going online later (Neon + Telegram)</h3>
            <p>Local mode switches itself off as soon as the server has any of these environment variables, and the normal sign-in and storage take over. Photos kept in local mode are not moved automatically, so download a zip first if you want them.</p>
            <p className="loc-env">{ENV_KEYS.map((k) => <code key={k}>{k}</code>)}</p>
          </section>
        </div>
        <div className="modal-foot"><button type="button" className="btn btn-primary" onClick={close}>Got it</button></div>
      </div>
    </div>,
    document.body
  );
}
