// Hand-built SVG illustrations. Colours come from CSS variables so they follow the theme.
/* The empty-state picture lives in /public/empty-photos.svg (neutral grays, so it suits both light and dark). Every empty page uses this one component. */
export function NestIllustration({ className = '' }) {
  return <img src="/empty-photos.svg" alt="" aria-hidden="true" draggable={false} className={className} />;
}

export function Squiggle({ className = '', color = 'var(--terra)' }) {
  return (
    <svg viewBox="0 0 120 20" className={className} fill="none" aria-hidden="true">
      <path d="M3 10c8-12 14-12 22 0s14 12 22 0 14-12 22 0 14 12 22 0 14-12 22 0" stroke={color} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Burst({ className = '', color = 'var(--ochre)' }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <path d="M30 3l5.6 11.4 12.5-3.5-3.5 12.5L57 30l-12.4 6.6 3.5 12.5-12.5-3.5L30 57l-5.6-11.4-12.5 3.5 3.5-12.5L3 30l12.4-6.6-3.5-12.5 12.5 3.5z" fill={color} stroke="var(--line-strong)" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}