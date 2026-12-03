'use client';

/* All photos while the library is loading. Same classes as the real page (.all-photos, .ap-toolbar, .ap-year-banner, .ap-month,
   .ap-day, .ap-month-grid, .ap-cell), so the sticky toolbar and the photo grid (112px tiles, 96px on phones) match at every size. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;

function Month({ cells, day }) {
  return (
    <div className="ap-month">
      <div className="ap-month-head"><Bar className="sk-ap-m" /><Bar className="sk-ap-n" /></div>
      <div className="ap-day">
        {day && <div className="ap-day-head"><Bar className="sk-ap-d" /><Bar className="sk-ap-n" /></div>}
        <div className="ap-month-grid">{Array.from({ length: cells }, (_, i) => <span key={i} className="ap-cell sk" />)}</div>
      </div>
    </div>
  );
}

export default function PhotosSkeleton() {
  return (
    <div className="all-photos sk-photos" role="status" aria-busy="true" aria-label="Loading photos">
      <header className="ap-head">
        <div>
          <p className="eyebrow">The whole roll</p>
          <h1>All photos</h1>
          <Bar className="sk-ap-sub" />
        </div>
        <div className="row-wrap" style={{ gap: 8 }} aria-hidden="true">
          <span className="sk sk-pill sk-pill-btn" />
          <span className="sk sk-pill sk-pill-btn" />
        </div>
      </header>

      <div className="ap-toolbar" aria-hidden="true">
        <span className="sk sk-pill sk-ap-dd" />
        <span className="sk sk-pill sk-ap-dd" />
        <span className="sk sk-pill sk-ap-dd" />
        <span className="sk sk-pill sk-ap-sel" />
        <Bar className="ap-count sk-ap-count" />
      </div>

      <section className="ap-year-section" aria-hidden="true">
        <div className="ap-year-banner"><Bar className="sk-ap-y" /><Bar className="sk-ap-n" /><i /></div>
        <Month cells={30} day />
        <Month cells={18} day />
      </section>
    </div>
  );
}