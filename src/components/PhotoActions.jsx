'use client';
import { useState } from 'react';
import Icon from './Icon';
import { copyPhoto, downloadPhotos } from '../core/download';
import { downloadZip } from '../core/zip';
import { useLibrary } from '../core/store';
import { useSession } from '../core/session';
import { ownerOf } from '../core/users';
import { confirmDialog } from '../core/confirm';

/* Download the original file(s). */
export function DownloadButton({ photos, className = 'btn btn-ghost btn-sm', label = 'Download' }) {
  return (
    <button type="button" className={className} disabled={!photos.length} onClick={() => downloadPhotos(photos)}>
      <Icon name="download" size={className.includes('lb-act') ? 19 : 15} />{className.includes('lb-act') ? <span>{label}</span> : label}
    </button>
  );
}

/* Download the selection as one zip (the folder name inside is the zip's name). */
export function ZipButton({ photos, name = 'Nest memories', className = 'btn btn-ghost btn-sm', label = 'Zip' }) {
  return (
    <button type="button" className={className} disabled={photos.length < 1} onClick={() => downloadZip(name, photos.map((p) => ({ id: p.id, folder: '' })))} title="Download the selection as one zip file">
      <Icon name="zip" size={15} />{label}
    </button>
  );
}

/* Heart (or un-heart) the whole selection: if every one is already a favourite it removes them, otherwise it adds the rest. */
export function FavSelButton({ photos, onDone }) {
  const { favPhotoIds, actions } = useLibrary();
  const every = photos.length > 0 && photos.every((p) => favPhotoIds.has(p.id));
  return (
    <button type="button" className="btn btn-ghost btn-sm" disabled={!photos.length} onClick={() => { actions.setFavPhotos(photos.map((p) => p.id), !every); onDone?.(); }}>
      <Icon name="heart" size={15} className={every ? 'is-filled' : ''} />{every ? 'Unfavourite' : 'Favourite'}
    </button>
  );
}

/* Copy one photo (as a picture) or one video (its link). */
export function CopyButton({ photo, className = 'btn btn-ghost btn-sm' }) {
  const [state, setState] = useState('');
  const go = async () => {
    try { setState(await copyPhoto(photo)); } catch (e) { setState('failed'); }
    setTimeout(() => setState(''), 2200);
  };
  return (
    <button type="button" className={`${className}${state && state !== 'failed' ? ' done' : ''}`} disabled={!photo} onClick={go} aria-live="polite">
      <Icon name={state && state !== 'failed' ? 'check' : 'copy'} size={className.includes('lb-act') ? 19 : 15} />
      {(() => { const txt = state === 'image' ? 'Copied' : state === 'link' ? 'Link copied' : state === 'failed' ? 'Failed' : 'Copy'; return className.includes('lb-act') ? <span>{txt}</span> : txt; })()}
    </button>
  );
}