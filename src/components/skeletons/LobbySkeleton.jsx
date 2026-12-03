'use client';
import { useSession } from '../../core/session';

/* The Lobby while the library is loading. Same classes as the real page (.lobby-head, .lobby-actions, .lobby-toolbar, .lobby-day,
   .lobby-grid, .lobby-tile), so the grid (118px tiles) and the header match at every size. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;

export default function LobbySkeleton() {
  const me = useSession();
  const admin = me?.role === 'admin';
  return (
    <div className="lobby sk-lobby" role="status" aria-busy="true" aria-label="Loading the lobby">
      <header className="lobby-head">
        <div>
          <p className="eyebrow">Waiting room</p>
          <h1>Lobby</h1>
          <Bar className="sk-lb-l1" /><Bar className="sk-lb-l2" />
          <div className="lobby-actions" aria-hidden="true">
            <span className="sk sk-pill sk-lb-btn a" />
            <span className="sk sk-pill sk-lb-btn b" />
            {admin && <span className="sk sk-pill sk-lb-btn c" />}
          </div>
        </div>
      </header>

      <div className="lobby-toolbar" aria-hidden="true"><Bar className="sk-lb-h2" /></div>
      <div className="lobby-days" aria-hidden="true">
        {[24, 12].map((n, d) => (
          <section key={d} className="lobby-day">
            <div className="lobby-day-head"><Bar className="sk-lb-day" /><Bar className="sk-lb-cnt" /></div>
            <div className="lobby-grid">{Array.from({ length: n }, (_, i) => <div key={i} className="lobby-tile sk" />)}</div>
          </section>
        ))}
      </div>
    </div>
  );
}