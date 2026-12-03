'use client';
import { useSession } from '../core/session';
import { useProfiles } from '../core/profiles';
import { ownerOf, USERS } from '../core/users';

/* A round avatar for a user: their uploaded photo, or the first letter of their name. `user` can be a user id or a user object. */
const face = (u) => (u.image ? <img src={u.image} alt="" draggable={false} /> : u.initial);

export default function UserCircle({ user, size = 'md', className = '' }) {
  const { get, loaded } = useProfiles();
  const u = get(typeof user === 'string' ? user : user?.id);
  if (!u) return null;
  if (!loaded) return <span className={`ucircle sk sk-user ${size} ${className}`} aria-hidden="true" />; // saved name / photo not here yet
  return <span className={`ucircle u-${u.id} ${u.image ? 'has-image' : ''} ${size} ${className}`} role="img" aria-label={u.name} title={u.name}>{face(u)}</span>;
}

/* Tag for items another person made. With a single account it never shows. */
export function OwnerBadge({ item, className = '', compact = false, bookmark = false }) {
  const me = useSession();
  const { get } = useProfiles();
  if (!me) return null;
  const creator = item?.createdBy;
  const owner = me.role === 'admin' ? ownerOf(item) : (creator && creator !== me.id && USERS[creator] ? creator : null);
  if (!owner || owner === me.id) return null;
  const u = get(owner);
  if (!u) return null;
  /* Bookmark ribbon: black tab hanging from the top edge, the name stacked letter by letter. */
  if (bookmark) {
    return (
      <span className={`owner-mark u-${u.id} ${className}`} role="img" aria-label={`Added by ${u.name}`} title={`Added by ${u.name}`}>
        <span className="owner-mark-tab" aria-hidden="true">
          <i className="owner-mark-dot" />
          {[...u.name.toUpperCase()].filter((ch) => ch.trim()).map((ch, i) => <b key={i}>{ch}</b>)}
        </span>
      </span>
    );
  }
    if (compact) return <span className={`ucircle xs u-${u.id} ${u.image ? 'has-image' : ''} ${className}`} role="img" aria-label={`Added by ${u.name}`} title={`Added by ${u.name}`}>{face(u)}</span>;
  return (
    <span className={`owner-badge u-${u.id} ${className}`} title={`Added by ${u.name}`}>
      <span className={`ucircle xs u-${u.id} ${u.image ? 'has-image' : ''}`} aria-hidden="true">{face(u)}</span>{u.name}
    </span>
  );
}