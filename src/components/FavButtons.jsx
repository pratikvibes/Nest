'use client';
import { memo } from 'react';
import Icon from './Icon';

/* Heart on a photo. `on` / `toggle` come from the library (toggle = actions.toggleFavPhoto, which never changes, so tiles don't redraw for nothing).
   `inline` draws a <span role="button"> so it can sit inside a tile that is itself a <button>. */
export const FavHeart = memo(function FavHeart({ id, on, toggle, inline = false, className = '', size = 16, label = false }) {
  const flip = (e) => { e.preventDefault(); e.stopPropagation(); toggle(id); };
  const props = {
    className: `fav-heart ${on ? 'on' : ''} ${label ? 'has-label' : ''} ${className}`,
    title: on ? 'Remove from favourites' : 'Add to favourites',
    'aria-label': on ? 'Remove from favourites' : 'Add to favourites',
    'aria-pressed': on,
    onClick: flip,
  };
  const icon = <Icon name="heart" size={size} strokeWidth={2.2} className={on ? 'is-filled' : ''} />;
  const text = label ? <span>{on ? 'Favourited' : 'Favourite'}</span> : null;
  return inline
    ? <span role="button" tabIndex={0} {...props} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') flip(e); }}>{icon}</span>
    : <button type="button" {...props}>{icon}{text}</button>;
});

/* Star on an event or random day. */
export const FavStar = memo(function FavStar({ id, on, toggle, inline = false, className = '', size = 16, label = false }) {
  const flip = (e) => { e.preventDefault(); e.stopPropagation(); toggle(id); };
  const props = {
    className: `fav-star ${on ? 'on' : ''} ${label ? 'has-label' : ''} ${className}`,
    title: on ? 'Remove the star' : 'Star this',
    'aria-label': on ? 'Remove the star' : 'Star this',
    'aria-pressed': on,
    onClick: flip,
  };
  const icon = <Icon name="star" size={size} strokeWidth={2.1} className={on ? 'is-filled' : ''} />;
  const text = label ? <span>{on ? 'Starred' : 'Star'}</span> : null;
  return inline
    ? <span role="button" tabIndex={0} {...props} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') flip(e); }}>{icon}</span>
    : <button type="button" {...props}>{label ? <span className="fav-badge">{icon}</span> : icon}{text}</button>;
});