'use client';

/* The Events page while the library is loading. Same classes as the real page (.events-page, .yb, .yb-grid, .ecard), so the grid
   columns, card sizes and every responsive rule match. Two year blocks: 6 cards, then 3. */
function Card() {
  return (
    <div className="ecard">
      <span className="ecard-media sk" />
      <span className="ecard-body">
        <span className="sk-bar sk-ec-month" />
        <span className="sk-bar sk-ec-title" />
        <span className="sk-bar sk-ec-meta" />
      </span>
    </div>
  );
}

export default function EventsSkeleton() {
  return (
    <div className="events-page sk-events" id="top" role="status" aria-busy="true" aria-label="Loading events">
      <header className="page-head ap-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap', textAlign: 'left' }}>
        <div>
          <p className="eyebrow">The chapters</p>
          <h1>Events</h1>
          <span className="sk-bar sk-ev-sub" />
        </div>
        <div className="row-wrap" style={{ gap: 8 }} aria-hidden="true">
          <span className="sk sk-pill sk-pill-dd" />
          <span className="sk sk-pill sk-pill-btn" />
        </div>
      </header>

      <div className="yb" aria-hidden="true">
        {[6, 3].map((n, yi) => (
          <section key={yi} className="yb-year">
            <div className="yb-year-head"><span className="sk-bar sk-yr" /><span className="sk-bar sk-yr-n" /></div>
            <div className="yb-grid">{Array.from({ length: n }, (_, i) => <Card key={i} />)}</div>
          </section>
        ))}
      </div>
    </div>
  );
}