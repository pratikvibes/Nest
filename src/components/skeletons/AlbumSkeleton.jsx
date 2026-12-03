'use client';

/* An event / random day while the library is loading. Same classes as the real page (.album-head, .album-cover, .masonry, .tile,
   .album-comments, .album-pager), so the title block, the tilted cover, the photo columns (2 / 3 / 4 / 5) and the phone layout match. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;
const RATIOS = ['4 / 5', '1 / 1', '3 / 2', '4 / 5', '3 / 4', '1 / 1', '3 / 2', '2 / 3', '1 / 1', '4 / 3', '3 / 4', '3 / 2', '4 / 5', '1 / 1', '2 / 3', '3 / 2', '4 / 3', '1 / 1', '3 / 4', '4 / 5'];

export default function AlbumSkeleton() {
  return (
    <div className="album sk-album" role="status" aria-busy="true" aria-label="Loading">
      <div className="album-top" aria-hidden="true">
        <Bar className="sk-al-back" />
        <span className="sk sk-pill sk-al-kind" />
      </div>

      <header className="album-head" aria-hidden="true">
        <div className="album-info">
          <div className="sk-al-title"><Bar /><Bar /></div>
          <div className="album-chips">
            <span className="sk sk-pill sk-al-chip a" />
            <span className="sk sk-pill sk-al-chip b" />
          </div>
          <div className="album-actions">
            <span className="sk sk-pill sk-al-open" />
            <span className="sk sk-pill sk-al-more" />
          </div>
        </div>
        <div className="album-cover">
          <span className="ph sk" />
          <div className="sk-al-cap"><Bar className="a" /><Bar className="b" /></div>
        </div>
      </header>

      <div className="album-section-head" aria-hidden="true">
        <Bar className="sk-al-h2" />
        <Bar className="sk-al-meta" />
      </div>

      <div className="masonry" aria-hidden="true">
        {RATIOS.map((r, i) => <span key={i} className={`tile t${i % 5} sk`} style={{ aspectRatio: r }} />)}
      </div>

      <section className="album-comments card-c" aria-hidden="true">
        <Bar className="sk-al-h2 c" />
        <div className="comments">
          {[0, 1].map((k) => (
            <div key={k} className="comment">
              <span className="sk sk-al-av" />
              <div className="comment-body"><Bar className="sk-al-cn" /><Bar className={`sk-al-ct ${k ? 'short' : ''}`} /></div>
            </div>
          ))}
          <div className="comment-form"><span className="sk sk-al-in" /><span className="sk sk-al-send" /></div>
        </div>
      </section>

      <nav className="album-pager" aria-hidden="true">
        <Bar className="sk-al-pg" />
        <Bar className="sk-al-pg r" />
      </nav>
    </div>
  );
}