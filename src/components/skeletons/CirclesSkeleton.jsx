'use client';

/* Circles while the library / faces are loading. Same classes as the real page (.all-photos, .pc-page, .ap-hero, .pc-scan, .pc-sec, .pc-grid, .pc-bubble),
   so the header, the scan card and the bubble grid match at every size. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;

/* Just the grid of round "people" placeholders. The real page also uses this inside its own header while faces load. */
export function CirclesBody({ count = 12 }) {
  return (
    <section className="pc-sec sk-circles" role="status" aria-busy="true" aria-label="Loading people">
      <div className="pc-sec-h" aria-hidden="true"><Bar className="sk-pc-h2" /><Bar className="sk-pc-sub" /></div>
      <div className="pc-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="pc-bubble sk-pc-bubble">
            <span className="sk sk-pc-face" />
            <Bar className="sk-pc-name" />
            <Bar className="sk-pc-count" />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function CirclesSkeleton() {
  return (
    <div className="all-photos pc-page sk-circles" role="status" aria-busy="true" aria-label="Loading circles">
      <header className="ap-head ap-hero">
        <div>
          <p className="eyebrow">People &amp; groups</p>
          <h1>Circles</h1>
        </div>
        {/* the compact scan pill sits in the header, right of the title, like the real page */}
        <section className="pc-scan is-off" aria-hidden="true">
          <div className="pc-scan-t">
            <span className="sk sk-pc-ico" />
            <div className="sk-pc-scan-text"><Bar className="sk-pc-scan-h" /></div>
          </div>
          <span className="sk sk-pill sk-pc-btn" />
        </section>
      </header>

      <CirclesBody />
    </div>
  );
}