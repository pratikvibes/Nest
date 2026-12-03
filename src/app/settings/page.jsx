'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from '../../components/Icon';
import SettingsSkeleton from '../../components/skeletons/SettingsSkeleton';
import UserCircle from '../../components/UserCircle';
import StorageStats from '../../components/StorageStats';
import LocalModeCard from '../../components/LocalModeCard';
import { useSession, signOut } from '../../core/session';
import { isAdmin, USER_LIST } from '../../core/users';
import { initialOf, resizeImage, useProfiles } from '../../core/profiles';
import { useUI } from '../../core/ui';
import { useLibrary } from '../../core/store';

/* Name and photo. Pratik edits his own name and photo. Saved in the database. */
function AccountCard() {
  const me = useSession();
  const { get, update } = useProfiles();
  const admin = isAdmin(me);
  const [targetId, setTargetId] = useState(me.id);
  const target = get(targetId);
  const [draft, setDraft] = useState({ name: target.name, email: target.email || '', image: target.image || '' });
  const [saved, setSaved] = useState(false);
  const [photoErr, setPhotoErr] = useState('');
  const fileRef = useRef(null);

  useEffect(() => { setDraft({ name: target.name, email: target.email || '', image: target.image || '' }); setSaved(false); }, [targetId, target.name, target.email, target.image]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2600);
    return () => clearTimeout(t);
  }, [saved]);

  const valid = draft.name.trim().length > 0;
  const dirty = draft.name.trim() !== target.name || draft.image !== (target.image || '');
  const editingOther = targetId !== me.id;

  const takePhoto = async (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) { setPhotoErr('Please choose an image file.'); return; }
    try {
      const image = await resizeImage(file, 256);
      setDraft((d) => ({ ...d, image }));
      setPhotoErr('');
    } catch (err) { setPhotoErr('Could not read that image. Try a JPG or PNG.'); }
  };
  const pickPhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    takePhoto(file);
  };

  /* Drag & drop an image anywhere on the page, or paste one with Ctrl/Cmd + V.
     Handled in the capture phase so the page-wide "Add memories" drop/paste handler stays out of the way. */
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  useEffect(() => {
    const hasFiles = (e) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
    const onEnter = (e) => { if (!hasFiles(e)) return; e.stopPropagation(); depth.current += 1; setOver(true); };
    const onLeave = (e) => { if (!hasFiles(e)) return; e.stopPropagation(); depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const onOver = (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); e.stopPropagation();
      depth.current = 0; setOver(false);
      const files = [...e.dataTransfer.files];
      takePhoto(files.find((f) => f.type.startsWith('image/')) || files[0]);
    };
    const onPaste = (e) => {
      const it = [...(e.clipboardData?.items || [])].find((x) => x.kind === 'file' && x.type.startsWith('image/'));
      if (!it) return; // plain text pastes (the name field) are left alone
      e.preventDefault(); e.stopPropagation();
      takePhoto(it.getAsFile());
    };
    const o = { capture: true };
    window.addEventListener('dragenter', onEnter, o);
    window.addEventListener('dragleave', onLeave, o);
    window.addEventListener('dragover', onOver, o);
    window.addEventListener('drop', onDrop, o);
    window.addEventListener('paste', onPaste, o);
    return () => {
      window.removeEventListener('dragenter', onEnter, o);
      window.removeEventListener('dragleave', onLeave, o);
      window.removeEventListener('dragover', onOver, o);
      window.removeEventListener('drop', onDrop, o);
      window.removeEventListener('paste', onPaste, o);
    };
  }); // eslint-disable-line

  const save = (e) => {
    e.preventDefault();
    if (!valid || !dirty) return;
    update(targetId, { name: draft.name.trim(), email: target.email || '', image: draft.image });
    setSaved(true);
  };

  return (
    <section className="card-a m-profile m-account2">
      <span className={`ucircle xl u-${targetId} ${draft.image ? 'has-image' : ''}`} aria-hidden="true">{draft.image ? <img src={draft.image} alt="" draggable={false} /> : initialOf(draft.name)}</span>
      <form onSubmit={save} style={{ display: 'contents' }}>
        <div className="m-profile-body">
          <div className="m-account2-top">
            <div>
              <h2>{editingOther ? `${target.name}’s profile` : 'Your profile'}</h2>
              <p className="card-sub" style={{ marginBottom: 0 }}>{target.role === 'admin' ? 'Admin · you can see everything in the nest.' : 'Member'}</p>
            </div>
            {admin && USER_LIST.length > 1 && (
              <div className="seg" role="group" aria-label="Whose profile">
                {USER_LIST.map((u) => (
                  <button key={u.id} type="button" className={targetId === u.id ? 'on' : ''} aria-pressed={targetId === u.id} onClick={() => setTargetId(u.id)}>
                    <UserCircle user={u.id} size="xs" />{get(u.id).name}{u.id === me.id ? ' (you)' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="m-profile-fields m-profile-fields2">
            <label className="lbl"><span className="row-wrap" style={{ gap: 5 }}><Icon name="user" size={13} />Name</span>
              <input className="field" value={draft.name} maxLength={30} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" autoComplete="off" /></label>
          </div>

          <div className="lbl" style={{ marginTop: 14 }}>
            <span className="row-wrap" style={{ gap: 5, color: 'var(--muted)' }}><Icon name="image" size={13} />Profile photo</span>
            <div className="photo-pick" style={over ? { outline: '2px dashed var(--terra)', outlineOffset: 6, borderRadius: 14, background: 'var(--terra-soft)' } : undefined}>
              <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" tabIndex={-1} aria-hidden="true" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current && fileRef.current.click()}><Icon name="upload" size={15} />{draft.image ? 'Change photo' : 'Upload photo'}</button>
              {draft.image && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDraft({ ...draft, image: '' }); setPhotoErr(''); }}>Remove</button>}
              <span className="hint" style={{ margin: 0 }}>{photoErr || (editingOther ? `Photo shown for ${target.name}.` : 'Shown instead of your initial.') + ' Drop or paste (Ctrl+V) an image here.'}</span>
            </div>
          </div>

          <div className="m-profile-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={!valid || !dirty}>Save profile</button>
            {saved && <span className="m-profile-saved"><Icon name="check" size={14} strokeWidth={2.6} /> Saved</span>}
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={signOut}><Icon name="logout" size={16} />Sign out</button>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>Saved to your nest, so it shows on every device.</p>
        </div>
      </form>
    </section>
  );
}

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function SettingsPage() {
  const { ready } = useLibrary();
  return ready ? <SettingsContent /> : <SettingsSkeleton />;
}

function SettingsContent() {
  const { openUpload } = useUI();

  return (
    <div className="manage">
      <header className="ap-head">
        <div>
          <p className="eyebrow">Your nest</p>
          <h1>Settings</h1>
          <p>Your profile and how much space your nest uses.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => openUpload({})}><Icon name="plus" size={16} strokeWidth={2.3} />Add photos</button>
      </header>

      <div className="manage-grid">
        <AccountCard />

        <Link href="/settings/deleted" className="card-a rd-link">
          <span className="rd-link-ico"><Icon name="trash" size={20} /></span>
          <span className="rd-link-t"><strong>Recently deleted</strong><small>Deleted photos, events and circles are kept for 30 days, so you can bring them back.</small></span>
          <Icon name="right" size={18} strokeWidth={2.3} />
        </Link>

        <LocalModeCard />

        <StorageStats />
      </div>
    </div>
  );
}