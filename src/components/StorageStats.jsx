'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import UserCircle from './UserCircle';
import { useLibrary } from '../core/store';
import { useProfiles } from '../core/profiles';
import { useSession } from '../core/session';
import { USER_LIST, isAdmin, ownerOf } from '../core/users';
import { plural } from '../core/utils';

/* 1.4 GB, 320 MB, 12 KB */
export function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = b / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/* Slice colours: shades of the theme's own text colour (black in light, white in dark), darkest first, so the chart matches the site. */
const SHADES = [100, 80, 63, 50, 40, 32, 25, 18];
const shade = (i) => `color-mix(in srgb, var(--text) ${SHADES[i % SHADES.length]}%, var(--surface))`;

function Bar({ value, total, color }) {
  const pct = total > 0 ? Math.max(value > 0 ? 2 : 0, Math.round((value / total) * 100)) : 0;
  return <span className="ss-bar" aria-hidden="true"><i style={{ width: `${pct}%`, background: color }} /></span>;
}

/* Pie chart drawn with plain SVG paths (no library). `slices` = [{ key, label, value, color }] */
function Pie({ slices, total, active, onActive }) {
  const R = 50, C = 50;
  const live = slices.filter((x) => x.value > 0);
  let acc = 0;
  const pt = (frac) => [C + R * Math.sin(frac * 2 * Math.PI), C - R * Math.cos(frac * 2 * Math.PI)];
  return (
    <svg className="ss-pie" viewBox="0 0 100 100" role="img" aria-label="Storage by year" onMouseLeave={() => onActive(null)}>
      {live.length === 1 ? (
        <circle cx={C} cy={C} r={R} fill={live[0].color} />
      ) : live.map((sl) => {
        const f = sl.value / total;
        const [x1, y1] = pt(acc);
        acc += f;
        const [x2, y2] = pt(acc);
        const d = `M${C} ${C} L${x1.toFixed(3)} ${y1.toFixed(3)} A${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
        return (
          <path key={sl.key} d={d} fill={sl.color} className={`ss-slice ${active && active !== sl.key ? 'dim' : ''}`}
            onMouseEnter={() => onActive(sl.key)} onClick={() => onActive(active === sl.key ? null : sl.key)}>
            <title>{`${sl.label}: ${fmtBytes(sl.value)}`}</title>
          </path>
        );
      })}
    </svg>
  );
}

/* Settings card: total size, photos / videos per person, and size per year as a pie chart.
   Worked out in the browser from the library that is already loaded, so it costs no extra request. */
export default function StorageStats() {
  const { photos, refresh } = useLibrary();
  const me = useSession();
  const { get } = useProfiles();
  const admin = isAdmin(me);
  const [active, setActive] = useState(null);

  // Keep the numbers fresh while this card is on screen: check right away, every 15 s, and when the tab is shown again.
  // (refresh is a tiny version check; the whole library is only downloaded when something changed.)
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') refreshRef.current(); };
    tick();
    const t = setInterval(tick, 15000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);

  const s = useMemo(() => {
    let total = 0, videos = 0, images = 0, videoBytes = 0, imageBytes = 0;
    const byUser = new Map();
    const byYear = new Map();
    let noThumbVideos = 0, noThumbImages = 0;

    for (const p of photos) {
      const size = Number(p.size) || 0;
      const isVideo = p.kind === 'video';
      total += size;
      if (isVideo) { videos += 1; videoBytes += size; } else { images += 1; imageBytes += size; }

      const o = ownerOf(p);
      const u = byUser.get(o) || { bytes: 0, photos: 0, videos: 0, photoBytes: 0, videoBytes: 0 };
      u.bytes += size;
      if (isVideo) { u.videos += 1; u.videoBytes += size; } else { u.photos += 1; u.photoBytes += size; }
      byUser.set(o, u);

      const y = /^\d{4}/.test(String(p.takenAt || '')) ? String(p.takenAt).slice(0, 4) : 'Unknown';
      const yr = byYear.get(y) || { bytes: 0, count: 0 };
      yr.bytes += size; yr.count += 1; byYear.set(y, yr);

      if (!p.thumb) { if (isVideo) noThumbVideos += 1; else noThumbImages += 1; }
    }
    return { total, videos, images, videoBytes, imageBytes, byUser, byYear, noThumbVideos, noThumbImages };
  }, [photos]);

  const people = (admin ? USER_LIST : USER_LIST.filter((u) => u.id === me.id))
    .map((u) => ({ u, ...(s.byUser.get(u.id) || { bytes: 0, photos: 0, videos: 0, photoBytes: 0, videoBytes: 0 }) }))
    .sort((a, b) => b.bytes - a.bytes);

  const years = [...s.byYear.entries()]
    .map(([key, v]) => ({ key, label: key, ...v }))
    .sort((a, b) => (a.key === 'Unknown') - (b.key === 'Unknown') || b.key.localeCompare(a.key))
    .map((y, i) => ({ ...y, value: y.bytes, color: shade(i) }));
  const noThumb = s.noThumbVideos + s.noThumbImages;

  return (
    <section className="card-a m-storage">
      <div className="ss-head">
        <div>
          <h2>Storage</h2>
          <p className="card-sub">Space used by the originals in your nest. Previews are tiny and not counted.</p>
        </div>
        <div className="ss-total" aria-label="Total size">
          <b>{fmtBytes(s.total)}</b>
          <span>{plural(photos.length, 'item')}</span>
        </div>
      </div>

      <dl className="ss-kpis">
        <div><dt>Photos</dt><dd>{s.images.toLocaleString()}<small>{s.images ? ` · ${fmtBytes(s.imageBytes)}` : ''}</small></dd></div>
        <div><dt>Videos</dt><dd>{s.videos.toLocaleString()}<small>{s.videos ? ` · ${fmtBytes(s.videoBytes)}` : ''}</small></dd></div>
        <div className={noThumb ? 'warn' : ''}><dt>Need a preview</dt><dd>{noThumb.toLocaleString()}</dd></div>
      </dl>

      <div className={`ss-thumbs ${noThumb ? 'todo' : 'done'}`} role="status">
        <Icon name={noThumb ? 'refresh' : 'check'} size={16} strokeWidth={2.3} />
        <p>
          {noThumb === 0 && 'Every photo and video has its preview image.'}
          {s.noThumbVideos > 0 && `${plural(s.noThumbVideos, 'video')} still ${s.noThumbVideos === 1 ? 'needs' : 'need'} a preview. They are made quietly in the background while the app is open. `}
          {s.noThumbImages > 0 && `${plural(s.noThumbImages, 'photo')} ${s.noThumbImages === 1 ? 'has' : 'have'} none (usually a format the browser can’t read, like HEIC); ${s.noThumbImages === 1 ? 'it' : 'they'} will load at full size.`}
        </p>
      </div>

      <h3 className="ss-h">By person</h3>
      <ul className="ss-people">
        {people.map(({ u, bytes, photos: pc, videos: vc, photoBytes, videoBytes }) => (
          <li key={u.id}>
            <div className="ss-p-top">
              <UserCircle user={u.id} size="xs" />
              <span className="ss-name">{get(u.id).name}</span>
              <b className="ss-p-total">{fmtBytes(bytes)}</b>
            </div>
            <Bar value={bytes} total={s.total} />
            <div className="ss-p-stats">
              <span><Icon name="image" size={13} /><b>{pc.toLocaleString()}</b> {pc === 1 ? 'photo' : 'photos'}<small>{fmtBytes(photoBytes)}</small></span>
              <span><Icon name="video" size={13} /><b>{vc.toLocaleString()}</b> {vc === 1 ? 'video' : 'videos'}<small>{fmtBytes(videoBytes)}</small></span>
            </div>
          </li>
        ))}
      </ul>

      <h3 className="ss-h">By year</h3>
      {years.length === 0 || s.total === 0 ? (
        <p className="hint">Nothing to show yet.</p>
      ) : (
        <div className="ss-year">
          <div className="ss-pie-wrap">
            <Pie slices={years} total={s.total} active={active} onActive={setActive} />
          </div>
          <ul className="ss-legend">
            {years.map((y) => (
              <li key={y.key} className={active && active !== y.key ? 'dim' : ''} onMouseEnter={() => setActive(y.key)} onMouseLeave={() => setActive(null)}>
                <i className="ss-sw" style={{ background: y.color }} aria-hidden="true" />
                <span className="ss-name">{y.label}</span>
                <span className="ss-pct">{Math.round((y.bytes / s.total) * 100)}%</span>
                <span className="ss-val"><b>{fmtBytes(y.bytes)}</b><small>{plural(y.count, 'item')}</small></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}