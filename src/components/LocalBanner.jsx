'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import LocalInfoDialog from './LocalInfoDialog';
import { isLocalMode } from '../core/mode';

const KEY = 'nest-local-notice';
const HIDE_DAYS = 7;

/* A slim notice on every page in local mode: your photos live only in this browser. Can be hidden for a week; the info stays one click away. */
export default function LocalBanner() {
  const [local, setLocal] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [info, setInfo] = useState(false);

  useEffect(() => {
    if (!isLocalMode()) return;
    setLocal(true);
    try {
      const t = Number(localStorage.getItem(KEY) || 0);
      setHidden(Boolean(t) && Date.now() - t < HIDE_DAYS * 86400000);
    } catch (e) { setHidden(false); }
  }, []);

  if (!local) return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* storage blocked */ } };

  return (
    <>
      {!hidden && (
        <div className="loc-banner" role="note">
          <Icon name="info" size={16} />
          <span><b>Local mode.</b> No server is attached, so your photos and data are saved only in this browser. Back up from Settings.</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInfo(true)}>How it works</button>
          <button type="button" className="icon-btn" onClick={hide} aria-label="Hide this notice for a week" title="Hide for a week"><Icon name="close" size={15} /></button>
        </div>
      )}
      {info && <LocalInfoDialog onClose={() => setInfo(false)} />}
    </>
  );
}
