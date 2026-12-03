'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import SearchBox from './SearchBox';

/* The page search bar (All photos, Favourites). Scroll down (or start selecting) and it shrinks to a round search icon;
   on a phone / tablet that icon slides out from under the top navbar and rests just below it. Tap the icon to bring the bar back.
   Keep it inside a `.ap-bar` so the layout stays put when the bar floats. */
export default function CollapsingSearch({ value, onChange, selecting = false, placeholder, className = 'ap-search' }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled((was) => (was ? window.scrollY > 60 : window.scrollY > 160)); // two thresholds, so it never flickers at the edge
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const collapsed = (scrolled || selecting) && !open;
  useEffect(() => { if (!scrolled && !selecting) setOpen(false); }, [scrolled, selecting]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!e.target.closest?.('.ap-searchcard')) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div className={`ap-searchcard ${collapsed ? 'is-collapsed' : ''} ${scrolled ? 'is-float' : ''}`}>
      <div className="ap-sc-in">
        {collapsed
          ? <button type="button" className="ap-search-ico" onClick={() => setOpen(true)} aria-label="Search photos" title="Search"><Icon name="search" size={19} strokeWidth={2.3} />{value.trim() && <i aria-hidden="true" />}</button>
          : <SearchBox className={className} value={value} onChange={onChange} placeholder={placeholder} autoFocus={open} onEscape={() => setOpen(false)} />}
      </div>
    </div>
  );
}