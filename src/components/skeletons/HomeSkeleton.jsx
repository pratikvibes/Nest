'use client';

/* The home page while the library is still loading. It uses the real page's own classes, so it lines up with the finished page at every
   screen size: slideshow with title / chips / controls, the thumbnail row, the two small slideshow boxes and the Lobby box. */
export default function HomeSkeleton() {
  return (
    <div className="home sk-home" role="status" aria-busy="true" aria-label="Loading your nest">
      <div className="home-main">
        <div className="stage sk sk-stage" aria-hidden="true">
          <div className="stage-title"><span className="sk-bar" /><span className="sk-bar" /></div>
          <div className="stage-chips"><span className="sk-bar" /><span className="sk-bar" /></div>
          <div className="stage-ctrl"><span className="ctrl sk-dot" /><span className="ctrl sk-dot" /><span className="ctrl sk-dot" /></div>
        </div>
        <div className="home-rail two" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="sk sk-tile" />)}
        </div>
      </div>

      <aside className="home-side" aria-hidden="true">
        {/* the two slideshow boxes: "On this day" and "<Month> highlights" */}
        <section className="otd otd-top card-a sk sk-otd"><span className="sk-bar sk-otd-t" /></section>
        <section className="otd otd-bottom card-a sk sk-otd"><span className="sk-bar sk-otd-t" /></section>

        <div className="lobbybox card-a">
          <span className="lobbybox-fan"><span className="fan f0" /><span className="fan f1" /><span className="fan f2" /></span>
          <span className="lobbybox-text"><span className="sk-bar" /><span className="sk-bar" /></span>
          <span className="sk-bar sk-arrow" />
        </div>
      </aside>
    </div>
  );
}