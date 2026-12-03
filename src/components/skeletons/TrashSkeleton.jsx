'use client';

/* Recently deleted while it loads. Same classes as the real page (.rd-page, .rd-tabs, .rd-circles, .rd-albums, .rd-photos), so the
   grids match at every size: photos 3 in a row on a phone, events and circles 2 in a row; wider screens fill the width. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;

export default function TrashSkeleton() {
  return (
    <div className="manage rd-page sk-trash" role="status" aria-busy="true" aria-label="Loading recently deleted">
      <div className="album-top" aria-hidden="true"><span className="back"><Bar className="sk-rd-back" /></span></div>
      <header className="ap-head">
        <div>
          <p className="eyebrow">Your nest</p>
          <h1>Recently deleted</h1>
          <Bar className="sk-rd-sub" />
        </div>
        <div className="row-wrap rd-head-btns" aria-hidden="true">
          <span className="sk sk-pill sk-pill-btn" />
          <span className="sk sk-pill sk-pill-btn" />
        </div>
      </header>

      <div className="rd-tabs" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <span key={i} className="sk sk-pill sk-rd-tab" />)}
      </div>

      <section className="rd-sec" aria-hidden="true">
        <div className="rd-sec-h"><Bar className="sk-rd-h" /></div>
        <div className="rd-circles">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rd-card rd-circle">
              <span className="rd-circ-av"><span className="sk sk-rd-ava" /></span>
              <span className="rd-body"><Bar className="sk-rd-l1" /><Bar className="sk-rd-l2" /></span>
            </div>
          ))}
        </div>
      </section>

      <section className="rd-sec" aria-hidden="true">
        <div className="rd-sec-h"><Bar className="sk-rd-h" /></div>
        <div className="rd-albums">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rd-card rd-album">
              <span className="rd-collage sk" />
              <span className="rd-body"><Bar className="sk-rd-l1" /><Bar className="sk-rd-l2" /></span>
            </div>
          ))}
        </div>
      </section>

      <section className="rd-sec" aria-hidden="true">
        <div className="rd-sec-h"><Bar className="sk-rd-h" /></div>
        <div className="rd-photos">
          {Array.from({ length: 18 }, (_, i) => <span key={i} className="rd-photo sk" />)}
        </div>
      </section>
    </div>
  );
}
