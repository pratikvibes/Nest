'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import LocalInfoDialog from './LocalInfoDialog';
import { fmtBytes } from './StorageStats';
import { isLocalMode, LOCAL_PASSWORD } from '../core/mode';
import { keepStorage, storageInfo } from '../core/local/api';
import { eraseAll, ready as dbReady, removeSamples, sampleCount } from '../core/local/data';
import { makeBackup, restoreBackup } from '../core/local/backup';
import { confirmDialog } from '../core/confirm';
import { notify } from '../core/toast';

/* Settings card, local mode only: how much space is used, back up / restore everything as one file, erase this browser's copy. */
export default function LocalModeCard() {
  const [local, setLocal] = useState(false);
  const [info, setInfo] = useState(false);
  const [store, setStore] = useState(null);
  const [busy, setBusy] = useState('');
  const [samples, setSamples] = useState(0);
  const fileRef = useRef(null);

  const refresh = useCallback(async () => setStore(await storageInfo()), []);
  useEffect(() => { if (isLocalMode()) { setLocal(true); refresh(); dbReady().then(sampleCount).then(setSamples).catch(() => {}); } }, [refresh]);
  if (!local) return null;

  const backup = async () => {
    if (busy) return;
    setBusy('backup');
    try {
      const { blob, photos } = await makeBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nest-backup-${new Date().toISOString().slice(0, 10)}.nestbackup`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      notify({ type: 'success', title: 'Backup ready', text: `${photos} ${photos === 1 ? 'photo' : 'photos'} and everything else saved in one file. Keep it somewhere safe.` });
    } catch (e) { notify({ type: 'error', title: 'Couldn’t make the backup', text: e.message || 'Try again.' }); }
    setBusy('');
  };

  const restore = async (file) => {
    if (!file || busy) return;
    const ok = await confirmDialog({ title: 'Restore this backup?', text: 'Everything in this browser is replaced with the contents of the backup file.', confirmLabel: 'Restore', danger: true, icon: 'history' });
    if (!ok) return;
    setBusy('restore');
    try {
      const { photos } = await restoreBackup(file);
      notify({ type: 'success', title: 'Backup restored', text: `${photos} ${photos === 1 ? 'photo' : 'photos'} are back. Reloading…` });
      setTimeout(() => window.location.reload(), 900);
    } catch (e) { notify({ type: 'error', title: 'Couldn’t restore', text: e.message || 'Nothing was changed.' }); setBusy(''); }
  };

  const erase = async () => {
    if (busy) return;
    const ok = await confirmDialog({ title: 'Erase everything in this browser?', text: 'All photos, events, circles and settings saved here are deleted for good. Make a backup first if you want to keep them.', confirmLabel: 'Erase everything', danger: true, icon: 'trash' });
    if (!ok) return;
    setBusy('erase');
    try { await eraseAll(); window.location.reload(); } catch (e) { notify({ type: 'error', title: 'Couldn’t erase', text: e.message || 'Try again.' }); setBusy(''); }
  };

  const dropSamples = async () => {
    if (busy) return;
    const ok = await confirmDialog({ title: 'Remove the sample photos?', text: 'Only the sample photos, events and circles are removed. Anything you added yourself stays.', confirmLabel: 'Remove samples', danger: true, icon: 'trash' });
    if (!ok) return;
    setBusy('samples');
    try { await removeSamples(); window.location.reload(); } catch (e) { notify({ type: 'error', title: 'Couldn’t remove them', text: e.message || 'Try again.' }); setBusy(''); }
  };

  const keep = async () => { const yes = await keepStorage(); notify({ type: yes ? 'success' : 'info', title: yes ? 'Storage protected' : 'The browser decided not to', text: yes ? 'The browser will not clear this nest when disk space runs low.' : 'Back up regularly instead. Using the site often and bookmarking it helps.' }); refresh(); };

  const pct = store?.usage != null && store?.quota ? Math.min(100, Math.max(1, Math.round((store.usage / store.quota) * 100))) : 0;

  return (
    <section className="card-a loc-card-s" aria-label="Local mode">
      <div className="loc-head">
        <span className="rd-link-ico"><Icon name="folder" size={20} /></span>
        <div>
          <h2>Local mode</h2>
          <p className="card-sub" style={{ margin: 0 }}>No server is attached, so your nest lives in this browser only. Sign-in password: <code>{LOCAL_PASSWORD}</code></p>
        </div>
      </div>

      <div className="loc-usage">
        <div className="loc-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
        <p className="hint" style={{ margin: 0 }}>
          {store?.usage != null ? `${fmtBytes(store.usage)} used${store.quota ? ` of about ${fmtBytes(store.quota)} the browser allows` : ''}.` : 'The browser does not say how much space is used.'}
          {store && !store.persisted && <> <button type="button" className="loc-link" onClick={keep}>Protect it from automatic clean-up</button></>}
        </p>
      </div>

      <div className="loc-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={backup} disabled={!!busy}><Icon name="download" size={15} />{busy === 'backup' ? 'Packing…' : 'Back up now'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy}><Icon name="upload" size={15} />{busy === 'restore' ? 'Restoring…' : 'Restore backup'}</button>
        <input ref={fileRef} type="file" accept=".nestbackup,application/octet-stream" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; restore(f); }} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInfo(true)}><Icon name="info" size={15} />How it works</button>
        {samples > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={dropSamples} disabled={!!busy}><Icon name="image" size={15} />Remove {samples} sample photos</button>}
        <button type="button" className="btn btn-ghost btn-sm loc-danger" onClick={erase} disabled={!!busy}><Icon name="trash" size={15} />Erase this browser’s copy</button>
      </div>
      {info && <LocalInfoDialog onClose={() => setInfo(false)} />}
    </section>
  );
}
