'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import PhotoImg from './PhotoImg';
import CommentBox from './CommentBox';
import PhotoEditDialog from './PhotoEditDialog';
import ImageEditor from './ImageEditor';
import MoveDialog from './MoveDialog';
import CircleIconDialog from './CircleIconDialog';
import { CircleAvatar } from './CirclePicker';
import { CopyButton, DownloadButton } from './PhotoActions';
import { FavHeart } from './FavButtons';
import { useLibrary } from '../core/store';
import { useUI } from '../core/ui';
import { useSession } from '../core/session';
import { ownerOf } from '../core/users';
import { fmtDate } from '../core/utils';
import { confirmDeletePhotos } from '../core/confirm';
import { uploadMedia } from '../core/media';
import { notify } from '../core/toast';

export default function Lightbox() {
  const { viewer, closeViewer, setViewerIndex } = useUI();
  const { photoMap, albumMap, commentCount, photoCircles, circles, favPhotoIds, actions } = useLibrary();
  const me = useSession();
  const [tab, setTab] = useState('photo');
  const [closing, setClosing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [iconing, setIconing] = useState(false); // "set as circle icon" dialog
  const [imgEdit, setImgEdit] = useState(null); // { id, src, name } of the photo being rotated / cropped / zoomed
  const [sheet, setSheet] = useState(false); // mobile: tabs + actions live in a bottom sheet opened from the 3 dots
  const requestClose = () => { if (closing) return; setClosing(true); setTimeout(closeViewer, 200); };
  const railRef = useRef(null);

  const photos = useMemo(() => (viewer ? viewer.ids.map((id) => photoMap.get(id)).filter(Boolean) : []), [viewer, photoMap]);
  const index = Math.max(0, Math.min(viewer ? viewer.index : 0, photos.length - 1));
  const photo = photos[index];
  const album = viewer?.albumId ? albumMap.get(viewer.albumId) : photo?.albumId ? albumMap.get(photo.albumId) : null;
  const canEdit = Boolean(photo && (me?.role === 'admin' || ownerOf(photo) === me?.id)); // items shared with you are view-only
  const go = (d) => photos.length && setViewerIndex((index + d + photos.length) % photos.length);
  // Stories-style: tap the left / right edge to step, swipe sideways on touch screens
  const touch = useRef(null);
  const swiped = useRef(false);
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; swiped.current = false; };
  const onTouchEnd = (e) => {
    const s0 = touch.current; touch.current = null;
    if (!s0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s0.x, dy = t.clientY - s0.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped.current = true; go(dx < 0 ? 1 : -1); }
  };
  const tap = (d) => () => { if (swiped.current) { swiped.current = false; return; } go(d); };

  useEffect(() => { if (viewer && photos.length === 0) closeViewer(); }, [viewer, photos.length, closeViewer]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (editing || moving) return; // the edit / move windows handles its own keys
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') { if (e.key === 'Escape') e.target.blur(); return; }
      if (e.key === 'Escape') { if (sheet) setSheet(false); else requestClose(); }
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey && photo) actions.toggleFavPhoto(photo.id); // F = heart
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    const el = railRef.current?.querySelector('[data-active="true"]');
    if (el) el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [index]);

  if (!viewer || !photo) return null;
  const pc = commentCount.get('photo:' + photo.id) || 0;
  const ac = album ? commentCount.get('album:' + album.id) || 0 : 0;

  return (
    <div className={`lb ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="lb-scrim" onClick={requestClose} />
      <div className={`lb-card${sheet ? ' sheet-open' : ''}`}>
        <div className="lb-main">
          <div className="lb-bar">
            <div className="lb-title">
              <strong>{album ? album.title : viewer.title || 'Lobby'}</strong>
              <span>{index + 1} of {photos.length}</span>
            </div>
            <div className="lb-bar-r">
              <button type="button" className="icon-btn lb-more" onClick={() => setSheet((v) => !v)} aria-label="Photo details and actions" aria-expanded={sheet}><Icon name="more" size={20} /></button>
              <FavHeart id={photo.id} on={favPhotoIds.has(photo.id)} toggle={actions.toggleFavPhoto} className="lb-heart" size={20} />
              <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close viewer"><Icon name="close" /></button>
            </div>
          </div>
          <div className="lb-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            {photos.length > 1 && (photos.length <= 20 ? (
              <div className="lb-prog" aria-hidden="true">
                {photos.map((p, i) => <i key={p.id} className={i <= index ? 'on' : ''} />)}
              </div>
            ) : (
              <div className="lb-prog lb-prog-one" aria-hidden="true"><i className="on" style={{ width: `${((index + 1) / photos.length) * 100}%` }} /></div>
            ))}
            <PhotoImg key={photo.id} photo={photo} full eager className="lb-img" alt={photo.caption || 'Photo'} />
            {photos.length > 1 && (
              <>
                <button type="button" className={`lb-zone lb-zone-prev${photo.kind === 'video' ? ' vid' : ''}`} onClick={tap(-1)} aria-label="Previous photo" />
                <button type="button" className={`lb-zone lb-zone-next${photo.kind === 'video' ? ' vid' : ''}`} onClick={tap(1)} aria-label="Next photo" />
              </>
            )}
          </div>
          <div className="lb-rail" ref={railRef}>
            {photos.map((p, i) => (
              <button key={p.id} type="button" data-active={i === index} className={`lb-thumb ${i === index ? 'on' : ''}`} onClick={() => setViewerIndex(i)} aria-label={`Photo ${i + 1}`}>
                <PhotoImg photo={p} badge="sm" />
              </button>
            ))}
          </div>
        </div>

        <div className="lb-sheet-scrim" onClick={() => setSheet(false)} />
        <aside className="lb-side">
          <button type="button" className="lb-sheet-handle" onClick={() => setSheet(false)} aria-label="Close details" />
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'photo'} className={tab === 'photo' ? 'on' : ''} onClick={() => setTab('photo')}>Photo{pc > 0 && <i>{pc}</i>}</button>
            {album && <button role="tab" aria-selected={tab === 'album'} className={tab === 'album' ? 'on' : ''} onClick={() => setTab('album')}>{album.type === 'event' ? 'Event' : 'Group'}{ac > 0 && <i>{ac}</i>}</button>}
          </div>

          {tab === 'photo' || !album ? (
            <div className="lb-panel">
              <div className="lb-meta">
                <span className="chip"><Icon name="calendar" size={14} />{fmtDate(photo.takenAt)}</span>
                {album && <Link href={`/albums/${album.id}`} className="chip chip-link" onClick={closeViewer}><Icon name="folder" size={14} />{album.title}</Link>}
                {!album && <span className="chip"><Icon name="lobby" size={14} />In the lobby</span>}
                {circles.filter((c) => photoCircles.get(photo.id)?.has(c.id)).map((c) => <span key={c.id} className="chip lb-circle"><CircleAvatar c={c} />{c.name}</span>)}
              </div>
              <input className="field" key={photo.id} defaultValue={photo.caption} placeholder={canEdit ? 'Add a caption' : ''} aria-label="Caption" readOnly={!canEdit}
                onBlur={(e) => e.target.value !== photo.caption && actions.updatePhoto(photo.id, { caption: e.target.value.trim() })} />
              <div className="lb-actions" role="toolbar" aria-label="Photo actions">
                <DownloadButton photos={[photo]} className="lb-act" />
                <CopyButton photo={photo} className="lb-act" />
                {photo.kind === 'image' && <button type="button" className="lb-act" disabled={photo.pending} onClick={() => setIconing(true)} title="Use this photo as a circle icon"><Icon name="user" size={19} /><span>Set as</span></button>}
                {canEdit && album && (() => {
                  const isCover = album.cover === photo.id;
                  return (
                    <button type="button" className={`lb-act lb-cover${isCover ? ' on' : ''}`} aria-pressed={isCover} title={isCover ? 'This is the cover' : 'Make this the cover'}
                      onClick={() => { if (!isCover) actions.updateAlbum(album.id, { cover: photo.id }); }}>
                      <Icon name="star" size={19} /><span>Cover</span>
                    </button>
                  );
                })()}
                {canEdit && photo.kind === 'image' && <button type="button" className="lb-act" disabled={photo.pending} onClick={() => setImgEdit({ id: photo.id, src: photo.src, name: photo.name })}><Icon name="crop" size={19} /><span>Edit</span></button>}
                {canEdit && <button type="button" className="lb-act" onClick={() => setEditing(true)}><Icon name="calendar" size={19} /><span>Date</span></button>}
                {canEdit && <button type="button" className="lb-act" onClick={() => setMoving(true)}><Icon name="folder" size={19} /><span>Move</span></button>}
                {canEdit && <button type="button" className="lb-act danger" onClick={async () => { if (await confirmDeletePhotos(1)) actions.deletePhotos([photo.id]); }}><Icon name="trash" size={19} /><span>Delete</span></button>}
              </div>
              <div className="lb-comments">
                <h3 className="lb-h">Comments</h3>
                <CommentBox targetType="photo" targetId={photo.id} placeholder="Comment on this photo" />
              </div>
            </div>
          ) : (
            <div className="lb-panel">
              <p className="lb-note">Comments here are about the whole {album.type === 'event' ? 'event' : 'group'}, not one photo.</p>
              <CommentBox targetType="album" targetId={album.id} placeholder={`Comment on ${album.title}`} />
            </div>
          )}
        </aside>
      </div>
      {editing && <PhotoEditDialog ids={[photo.id]} onClose={() => setEditing(false)} />}
      {imgEdit && <ImageEditor source={imgEdit.src} name={imgEdit.name} onCancel={() => setImgEdit(null)}
        onSave={(file, dim) => {
          // Show the edited picture straight away (from this device) and close the editor; the upload to Telegram (with its preview) carries on behind a light shimmer.
          const { id } = imgEdit;
          const old = photoMap.get(id);
          const local = URL.createObjectURL(file);
          actions.localImage(id, { src: local, thumb: local, w: dim.w, h: dim.h, pending: true });
          setImgEdit(null);
          uploadMedia(file)
            .then((r) => actions.replaceImage(id, r)) // the local picture stays on screen until the server has the new one
            .then((ok) => { if (!ok) throw new Error('save'); notify({ key: 'img-edit', type: 'success', title: 'Photo updated' }); })
            .catch(() => {
              actions.localImage(id, { src: old.src, thumb: old.thumb, w: old.w, h: old.h, pending: false });
              notify({ key: 'img-edit', type: 'error', title: 'Couldn’t save the edit', text: 'The original photo is back. Try again.' });
            })
            .finally(() => setTimeout(() => URL.revokeObjectURL(local), 4000));
        }} />}
      {moving && <MoveDialog ids={[photo.id]} onClose={() => setMoving(false)} />}
      {iconing && <CircleIconDialog photo={photo} onClose={() => setIconing(false)} />}
    </div>
  );
}