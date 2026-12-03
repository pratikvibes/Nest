'use client';
import { useSession } from '../../core/session';
import { isAdmin } from '../../core/users';

/* Settings while the library is loading. Same classes as the real page (.manage, .manage-grid, .m-profile, .m-storage),
   so the cards, the pie chart and the phone layout match. */
const Bar = ({ className = '' }) => <span className={`sk-bar ${className}`} />;
const Fld = () => <span className="lbl"><Bar className="sk-st-lbl" /><span className="sk sk-field" /></span>;

export default function SettingsSkeleton() {
  const admin = isAdmin(useSession());
  const seg = admin ? <span className="sk sk-pill sk-st-seg" /> : null;
  return (
    <div className="manage sk-settings" role="status" aria-busy="true" aria-label="Loading settings">
      <header className="ap-head">
        <div>
          <p className="eyebrow">Your nest</p>
          <h1>Settings</h1>
          <p>Your profile and how much space your nest uses.</p>
        </div>
        <span className="sk sk-pill sk-st-add" aria-hidden="true" />
      </header>

      <div className="manage-grid" aria-hidden="true">
        <section className="card-a m-profile m-account2">
          <span className="ucircle xl sk" />
          <div className="m-profile-body">
            <div className="m-account2-top">
              <div><Bar className="sk-st-h2" /><Bar className="sk-st-sub" /></div>
              {seg}
            </div>
            <div className="m-profile-fields m-profile-fields2"><Fld /></div>
            <div className="lbl" style={{ marginTop: 14 }}>
              <Bar className="sk-st-lbl" />
              <div className="photo-pick sk-st-photo"><span className="sk sk-pill sk-pill-btn" /><Bar className="sk-st-hint" /></div>
            </div>
            <div className="m-profile-actions"><span className="sk sk-pill sk-pill-btn" /></div>
          </div>
        </section>

        <div className="card-a rd-link">
          <span className="sk sk-rd-linkico" />
          <span className="rd-link-t"><Bar className="sk-rd-link1" /><Bar className="sk-rd-link2" /></span>
        </div>

        <section className="card-a m-storage">
          <div className="ss-head">
            <div><Bar className="sk-st-h2" /><Bar className="sk-st-sub w2" /></div>
            <div className="ss-total"><Bar className="sk-ss-total" /></div>
          </div>
          <div className="ss-kpis">
            <span className="sk sk-ss-kpi" /><span className="sk sk-ss-kpi" /><span className="sk sk-ss-kpi" />
          </div>
          <Bar className="sk-ss-h" />
          <div className="ss-people">
            <span className="sk sk-ss-person" /><span className="sk sk-ss-person" />
          </div>
          <Bar className="sk-ss-h" />
          <div className="ss-year">
            <div className="ss-pie-wrap"><span className="sk sk-ss-pie" /></div>
            <div className="sk-ss-legend">
              {[0, 1, 2, 3, 4].map((i) => <span key={i} className="sk sk-ss-row" />)}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
