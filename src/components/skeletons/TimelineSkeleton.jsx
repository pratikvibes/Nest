'use client';

/* The Timeline page while the library is loading. Same classes as the real page, so the header, the circles panel (PC) / circles
   drop-down row (phone) and the card column(s) line up at every size. The real page picks the narrow (one-column) or wide (two
   sides) layout in JS; here both are drawn and CSS shows the right one (breakpoint 760px), so nothing jumps on first paint. */
const Bar = ({ className = '', style }) => <span className={`sk-bar ${className}`} style={style} />;

function Card({ side, i, narrow }) {
  return (
    <article className={`tl-card ${side}`} style={{ '--i': i }}>
      <span className="tl-dot" aria-hidden="true" />
      {narrow
        ? <span className="tl-kind sk-kind"><Bar /></span>
        : <span className="tl-vdate sk-vdate"><Bar /></span>}
      <header className={`tl-head ${narrow ? '' : 'pc'}`}>
        <span className="sk sk-avatar" />
        <span className="tl-who"><Bar className="sk-name" /><Bar className="sk-handle" /></span>
        {!narrow && <span className="sk sk-chip" />}
      </header>
      <Bar className="sk-ttl" />
      <div className="tl-media sk" />
      <footer className="tl-actions">
        <span className="sk sk-tpill" /><span className="sk sk-tpill" />
        <Bar className="sk-topen" />
      </footer>
    </article>
  );
}

function Marker() {
  return (
    <div className="tl-mark">
      <span className="tl-mark-pill"><i className="tl-mark-dot sk-mdot" /><Bar className="sk-mname" /><Bar className="sk-mcount" /></span>
    </div>
  );
}

function Wide() {
  return (
    <section className="tl-sec sk-wide">
      <span className="sk-line" aria-hidden="true" />
      <div className="tl-badge sk-badge"><Bar className="sk-year" /><Bar className="sk-mem" /></div>
      <div className="tl-month">
        <Marker />
        <div className="tl-cols">
          <div className="tl-col l"><Card side="l" i={0} /><Card side="l" i={2} /></div>
          <div className="tl-col r"><div className="tl-spacer" aria-hidden="true" /><Card side="r" i={1} /><Card side="r" i={3} /></div>
        </div>
      </div>
    </section>
  );
}

function Narrow() {
  return (
    <section className="tl-sec narrow sk-narrow">
      <div className="tl-badge sk-badge"><Bar className="sk-year" /><Bar className="sk-mem" /></div>
      <div className="tl-month">
        <Marker />
        <div className="tl-cols narrow">
          <div className="tl-col r"><Card side="r" i={0} narrow /><Card side="r" i={1} narrow /></div>
        </div>
      </div>
    </section>
  );
}

export default function TimelineSkeleton() {
  return (
    <div className="tl sk-tl" role="status" aria-busy="true" aria-label="Loading timeline">
      <header className="ap-head">
        <div>
          <p className="eyebrow tl-eyebrow">The story so far</p>
          <h1>Timeline</h1>
          <p className="tl-sub">Every event and random day, riding one line — newest first.</p>
        </div>
        <div className="row-wrap tl-ctl" style={{ gap: 8 }} aria-hidden="true">
          <span className="sk sk-pill sk-pill-dd" />
          <span className="sk sk-pill sk-pill-btn" />
        </div>
      </header>

      <div className="tl-body">
        <div className="circ-side" aria-hidden="true">
          {/* phone / tablet: the circles drop-down row */}
          <div className="circ-mrow">
            <div className="circ-toggle sk-toggle"><i /><Bar className="sk-tg-name" /><Bar className="sk-tg-n" /></div>
            <span className="circ-mnew sk" />
          </div>
          {/* PC: the circles panel */}
          <section className="cpc">
            <header className="cpc-head">
              <div><h3>Circles</h3><Bar className="sk-cp-sub" /></div>
              <span className="cpc-edit sk" />
            </header>
            <div className="cpc-body">
              <div className="cpc-grid cpc-all cpc-toprow">
                {[0, 1].map((k) => <span key={k} className="cpc-tile all"><span className="cpc-ico all sk" /><Bar className="sk-cp-nm" /></span>)}
              </div>
              <div className="cpc-grid in">
                {Array.from({ length: 8 }, (_, k) => <span key={k} className="cpc-tile"><span className="cpc-ico sk" /><Bar className="sk-cp-nm" /></span>)}
              </div>
            </div>
            <span className="cpc-new sk" />
          </section>
        </div>

        <div className="tl-main" aria-hidden="true">
          <Wide />
          <Narrow />
        </div>
      </div>
    </div>
  );
}