'use client';

/* A person / circle page while the library is loading. Same classes as the real page (.album, .pp-head, .masonry-sm, .tile),
   so the header and the smaller photo columns match. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;
const RATIOS = ['4 / 5', '1 / 1', '3 / 2', '4 / 5', '3 / 4', '1 / 1', '3 / 2', '2 / 3', '1 / 1', '4 / 3', '3 / 4', '3 / 2', '4 / 5', '1 / 1', '2 / 3', '3 / 2', '4 / 3', '1 / 1', '3 / 4', '4 / 5', '1 / 1', '3 / 2', '2 / 3', '4 / 5'];

export default function PersonSkeleton() {
  return (
    <div className="album pp-page sk-person" role="status" aria-busy="true" aria-label="Loading">
      <div className="album-top" aria-hidden="true"><Bar className="sk-pp-back" /></div>

      <header className="pp-head" aria-hidden="true">
        <span className="sk sk-pp-av" />
        <div className="pp-info"><Bar className="sk-pp-name" /><Bar className="sk-pp-count" /></div>
        <span className="sk sk-pp-more" />
      </header>

      <div className="album-section-head" aria-hidden="true"><Bar className="sk-pp-h2" /></div>

      <div className="masonry masonry-sm" aria-hidden="true">
        {RATIOS.map((r, i) => <span key={i} className={`tile t${i % 5} sk`} style={{ aspectRatio: r }} />)}
      </div>
    </div>
  );
}