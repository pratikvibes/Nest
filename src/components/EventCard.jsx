'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import Collage from './Collage';
import EventEditModal from './EventEditModal';
import { OwnerBadge } from './UserCircle';
import { FavStar } from './FavButtons';
import { useLibrary } from '../core/store';
import { fmtRange, monthOf, plural } from '../core/utils';

export default function EventCard({ album, photos = [], count = 0 }) {
  const [editing, setEditing] = useState(false);
  const { favAlbumIds, actions } = useLibrary();
  const videos = photos.filter((p) => p.kind === 'video').length;
  const images = Math.max(0, count - videos);
  return (
    <>
      <Link
        href={`/albums/${album.id}`}
        className="ecard"
        onClick={(e) => {
          if (e.target.closest('[data-edit]')) { e.preventDefault(); setEditing(true); }
        }}
      >
        <span className="ecard-media">
          <Collage photos={photos} total={count} />
          {!photos.length && <span className="ecard-none">No photos yet</span>}
          <span className="ecard-date">{monthOf(album.date)}<b>{album.date?.slice(8, 10)}</b></span>
        </span>
        <FavStar inline id={album.id} on={favAlbumIds.has(album.id)} toggle={actions.toggleFavAlbum} className="on-ecard" size={16} />
        <OwnerBadge item={album} bookmark />
        <span className="ecard-body">
          <span className="ecard-month">{monthOf(album.date)}</span>
          <span className="ecard-title">{album.title}</span>
          <span className="ecard-meta">{fmtRange(album.date, album.endDate)}</span>
          <span className="ecard-counts">
            {images > 0 && <span className="tl-pill tl-count" title={plural(images, 'photo')} aria-label={plural(images, 'photo')}><Icon name="image" size={14} />{images}</span>}
            {videos > 0 && <span className="tl-pill tl-count tl-vid" title={plural(videos, 'video')} aria-label={plural(videos, 'video')}><Icon name="video" size={15} />{videos}</span>}
            {count === 0 && <span className="ecard-meta">No photos yet</span>}
          </span>
        </span>
        <button type="button" className="ecard-edit" aria-label={`Edit ${album.title}`} data-edit>
          <Icon name="edit" size={15} />
        </button>
      </Link>
      {editing && <EventEditModal album={album} count={count} onClose={() => setEditing(false)} />}
    </>
  );
}