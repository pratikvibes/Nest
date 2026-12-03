/* Sample photos for local mode: 540 pictures drawn in the browser (landscapes, sunsets, night skies...), filed into 12 events, 10 random
   days and the lobby, with a few circles, hearts and comments, so the nest does not start empty. Nothing is downloaded. */
import { putBlob } from './blobs';
import { addSeed } from './data';
import { isLocalMode } from '../mode';

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const SCENES = {
  sunset: { sky: ['#2b1055', '#ff5e62', '#ffd194'], sun: '#fff3c4', land: ['#4a2358', '#33173f', '#1c0d27'] },
  beach: { sky: ['#4facfe', '#a8e6ff', '#fdfbd0'], sun: '#fffbe0', land: ['#2a9bb0', '#1b7a8c'], water: true },
  mountain: { sky: ['#6dd5fa', '#c9e9f7', '#ffffff'], sun: '#fff8dc', land: ['#8fa6bb', '#667f98', '#3d5368'], snow: true },
  forest: { sky: ['#a8e063', '#d4f1a8', '#f5ffd6'], sun: '#fffde0', land: ['#59a853', '#368543', '#1f5e2e'], trees: '#174a25' },
  night: { sky: ['#05070f', '#1b2a5a', '#3a4a8a'], sun: '#eef2ff', land: ['#101a34', '#0a1226'], stars: true },
  desert: { sky: ['#f9a03f', '#fbd38d', '#fff1cc'], sun: '#fffaf0', land: ['#e0955a', '#bd6f36', '#8f4e22'] },
  pastel: { sky: ['#fbc2eb', '#a6c1ee', '#fdfcfb'], sun: '#ffffff', land: ['#c9aee6', '#a28ccd', '#7d6bb3'] },
  autumn: { sky: ['#f6d365', '#fda085', '#fff1e0'], sun: '#fffbea', land: ['#b8603a', '#8a4326', '#5c2a16'], trees: '#4a2312' },
};
const SIZES = [[640, 480], [640, 480], [720, 480], [480, 640], [640, 640], [640, 360]];

function scene(ctx, w, h, r, sc) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, sc.sky[0]); g.addColorStop(0.6, sc.sky[1]); g.addColorStop(1, sc.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (sc.stars) { ctx.fillStyle = '#fff'; for (let i = 0; i < 140; i += 1) { ctx.globalAlpha = 0.25 + r() * 0.75; ctx.beginPath(); ctx.arc(r() * w, r() * h * 0.6, 0.4 + r() * 1.3, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
  const sx = w * (0.12 + r() * 0.76); const sy = h * (0.14 + r() * 0.26); const sr = h * (0.05 + r() * 0.05);
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 5);
  glow.addColorStop(0, sc.sun); glow.addColorStop(0.25, `${sc.sun}99`); glow.addColorStop(1, `${sc.sun}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = sc.sun; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
  if (!sc.stars) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; for (let c = 0; c < 4; c += 1) { const cx = r() * w; const cy = h * (0.1 + r() * 0.3); for (let k = 0; k < 5; k += 1) { ctx.beginPath(); ctx.ellipse(cx + k * 26 - 50, cy + (k % 2) * 7, 34 + r() * 22, 11 + r() * 7, 0, 0, 7); ctx.fill(); } } }
  const horizon = h * (0.58 + r() * 0.1);
  const L = sc.land.length;
  for (let i = 0; i < L; i += 1) {
    const base = horizon - (L - 1 - i) * h * 0.075; const amp = h * (0.07 + r() * 0.08); const f1 = 0.004 + r() * 0.006; const f2 = 0.011 + r() * 0.01; const p1 = r() * 9; const p2 = r() * 9;
    ctx.fillStyle = sc.land[i]; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base - amp * (Math.abs(Math.sin(x * f1 + p1)) + 0.4 * Math.sin(x * f2 + p2)));
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  }
  if (sc.water) {
    const wg = ctx.createLinearGradient(0, horizon, 0, h); wg.addColorStop(0, '#3ec3d6'); wg.addColorStop(1, '#0e5b7a');
    ctx.fillStyle = wg; ctx.fillRect(0, horizon, w, h - horizon);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 26; i += 1) { const y = horizon + 6 + r() * (h - horizon - 8); const x = r() * w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18 + r() * 60, y); ctx.stroke(); }
    ctx.fillStyle = '#f2d9a0'; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h - h * 0.1 - Math.sin(x * 0.01 + 1) * h * 0.03);
    ctx.lineTo(w, h); ctx.fill();
  }
  if (sc.trees) {
    ctx.fillStyle = sc.trees;
    for (let i = 0; i < 18; i += 1) { const tx = r() * w; const th = h * (0.1 + r() * 0.16); const ty = h - r() * h * 0.08; ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx - th * 0.32, ty); ctx.lineTo(tx + th * 0.32, ty); ctx.fill(); }
  }
}

function abstract(ctx, w, h, r) {
  const hue = r() * 360;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue},70%,62%)`); g.addColorStop(1, `hsl(${(hue + 60) % 360},75%,38%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i += 1) { ctx.fillStyle = `hsla(${(hue + r() * 140) % 360},80%,${45 + r() * 35}%,${0.18 + r() * 0.3})`; ctx.beginPath(); ctx.arc(r() * w, r() * h, h * (0.08 + r() * 0.28), 0, 7); ctx.fill(); }
}

const toBlob = (c, q) => new Promise((res) => c.toBlob(res, 'image/jpeg', q));

async function makeImage(kind, n, seed) {
  const r = mulberry(seed);
  const [w, h] = SIZES[Math.floor(r() * SIZES.length)];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (n % 6 === 5) abstract(ctx, w, h, r); else scene(ctx, w, h, r, SCENES[kind]);
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  const main = await toBlob(c, 0.72);
  const k = 320 / Math.max(w, h);
  const t = document.createElement('canvas'); t.width = Math.round(w * k); t.height = Math.round(h * k);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  return { main, thumb: await toBlob(t, 0.7), w, h };
}

const EVENTS = [
  ['Goa Beach Trip', '2023-12-26', 3, 'beach', 'Three lazy days of sea, sand and shacks. New Year plans were made on the beach.'],
  ['Diwali at Home', '2024-11-01', 2, 'night', 'Lamps on every balcony, too many sweets, and fireworks over the rooftops.'],
  ['Manali Road Trip', '2024-06-14', 4, 'mountain', 'Four days up the valley: passes, chai stops and the coldest river ever.'],
  ['Rishikesh Weekend', '2025-02-08', 2, 'forest', 'Early walks by the Ganga and a long evening aarti.'],
  ['Jaipur Fort Tour', '2025-03-21', 2, 'desert', 'Amber Fort at sunrise, bazaars by afternoon.'],
  ['Aarav’s Birthday', '2025-05-17', 1, 'pastel', 'Balloons, cake everywhere, and a very tired birthday boy.'],
  ['Kerala Backwaters', '2025-08-09', 3, 'forest', 'A houseboat, green water and slow mornings.'],
  ['Monsoon Hills', '2025-09-13', 2, 'mountain', 'Clouds on the ridge and a sudden downpour.'],
  ['Shimla Winter', '2026-01-10', 3, 'mountain', 'First snow of the year on the Mall road.'],
  ['Office Offsite', '2026-03-06', 2, 'sunset', 'Two days of workshops, bonfire and bad karaoke.'],
  ['Cousin’s Wedding', '2026-04-25', 3, 'sunset', 'Mehendi, sangeet and the big day. Everyone in one place.'],
  ['Autumn Walks', '2026-10-18', 2, 'autumn', 'Leaf-covered paths and long evening light.'],
];
const DAY_SCENES = ['pastel', 'beach', 'sunset', 'forest', 'desert', 'night', 'autumn', 'mountain', 'sunset', 'beach'];
const CAPTIONS = ['Golden hour', 'Best view of the trip', 'Quiet morning', 'Everyone together', 'Could stay here forever', 'Lucky shot', 'The long way round', 'Sunday mood'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const yield_ = () => new Promise((r) => setTimeout(r, 0));

/* a round picture with a letter, used as the icon of a person's circle */
function avatar(letter, hue) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128); grad.addColorStop(0, `hsl(${hue},70%,66%)`); grad.addColorStop(1, `hsl(${(hue + 40) % 360},65%,42%)`);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff'; g.font = '700 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 64, 70);
  return c.toDataURL('image/jpeg', 0.8);
}

/* which person circles show on which photos: [event index, circle, every nth photo, offset] */
const TAGS = [[1, 'c-sample-mom', 4, 0], [1, 'c-sample-dad', 4, 0], [5, 'c-sample-aarav', 2, 0], [5, 'c-sample-mom', 5, 1], [10, 'c-sample-mom', 3, 0], [10, 'c-sample-dad', 3, 1], [10, 'c-sample-aarav', 6, 2], [3, 'c-sample-dad', 5, 0]];

export const SEED_TOTAL = EVENTS.length * 36 + 10 * 8 + 28;

/* onChunk(done, total) is called after each group is saved (the screen reloads the library then). */
export async function runSeed(onChunk) {
  if (!isLocalMode()) throw new Error('Sample photos are only for local mode (no env attached).'); // never touches a real, connected nest
  const now = new Date(); const y = now.getUTCFullYear(); const md = now.toISOString().slice(5, 10);
  // two of the random days fall on today's date in earlier years, so "On this day" has something to show
  const DAYS = ['2024-03-04', '2024-08-17', `${y - 2}-${md}`, '2025-01-22', '2025-04-12', '2025-07-03', `${y - 1}-${md}`, '2026-02-14', '2026-06-08', '2026-09-02'];
  const groups = [
    ...EVENTS.map(([title, date, days, kind, description], i) => ({ ev: i, album: { id: `e-sample-${i + 1}`, type: 'event', title, date, endDate: days > 1 ? addDays(date, days - 1) : null, description, tint: i % 5 }, count: 36, kind, span: days, start: date })),
    ...DAYS.map((date, i) => ({ album: { id: `d-${date}`, type: 'day', title: `${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]} snaps`, date, tint: i % 5 }, count: 8, kind: DAY_SCENES[i], span: 1, start: date })),
    { album: null, count: 28, kind: 'pastel', span: 300, start: '2026-01-01', mixed: true },
  ];
  let done = 0; let n = 0;
  const favPhotos = []; const comments = []; const photoComments = [];
  for (const [gi, g] of groups.entries()) {
    const photos = [];
    const first = n + 1;
    if (g.album && g.album.type === 'event') g.album.cover = `p-sample-${first + 5}`; // a chosen cover (not just the first photo)
    for (let i = 0; i < g.count; i += 1) {
      n += 1;
      const kind = g.mixed ? Object.keys(SCENES)[i % 8] : g.kind;
      const img = await makeImage(kind, n, 9000 + n * 31);
      const main = await putBlob(img.main, 'x.jpg', 'image/jpeg');
      const thumb = await putBlob(img.thumb, 't.jpg', 'image/jpeg');
      const day = g.mixed ? addDays(g.start, Math.floor(((i + 1) * g.span) / (g.count + 1))) : addDays(g.start, Math.floor((i * g.span) / g.count));
      const hh = String(8 + ((i * 7) % 12)).padStart(2, '0'); const mm = String((i * 13) % 60).padStart(2, '0');
      const id = `p-sample-${n}`;
      const circleIds = g.ev === undefined ? [] : TAGS.filter(([ev, , mod, off]) => ev === g.ev && i % mod === off).map((t) => t[1]);
      const rec = { id, albumId: g.album ? g.album.id : null, kind: 'image', mime: 'image/jpeg', name: `sample-${slug(g.album ? g.album.title : 'lobby')}-${i + 1}.jpg`, size: img.main.size, w: img.w, h: img.h, duration: null, tgMsgId: main, thumbMsgId: thumb, takenAt: `${day}T${hh}:${mm}:00.000Z`, caption: n % 9 === 0 ? CAPTIONS[n % CAPTIONS.length] : '', circleIds };
      if (g.mixed && i >= g.count - 4) { rec.deletedAt = new Date(Date.now() - (i - g.count + 5) * 86400000).toISOString(); rec.deletedBy = 'pratik'; } // a few sit in Recently deleted
      photos.push(rec);
      if (n % 11 === 0 && !rec.deletedAt) favPhotos.push(id);
      if (n % 61 === 0 && !rec.deletedAt) photoComments.push({ id: `c-sample-${n}`, targetType: 'photo', targetId: id, author: 'Pratik', text: ['Love this one.', 'Print this!', 'Send to everyone.'][n % 3], at: `${day}T21:00:00.000Z` });
      await yield_();
    }
    await addSeed({ albums: g.album ? [g.album] : [], photos });
    done += g.count;
    onChunk && onChunk(done, SEED_TOTAL, gi === groups.length - 1);
  }
  comments.push(...photoComments,
    { id: 'c-sample-ev1', targetType: 'album', targetId: 'e-sample-1', author: 'Pratik', text: 'Best trip of the year.', at: '2023-12-29T20:00:00.000Z' },
    { id: 'c-sample-ev2', targetType: 'album', targetId: 'e-sample-3', author: 'Pratik', text: 'We have to go back in summer.', at: '2024-06-19T20:00:00.000Z' },
    { id: 'c-sample-ev3', targetType: 'album', targetId: 'e-sample-11', author: 'Pratik', text: 'Everyone looked amazing.', at: '2026-04-28T20:00:00.000Z' });
  const eid = (i) => `e-sample-${i}`;
  await addSeed({
    circles: [
      { id: 'c-sample-family', name: 'Family', tint: 0, color: '#e76f51', albumIds: [eid(2), eid(6), eid(11)] },
      { id: 'c-sample-friends', name: 'Friends', tint: 2, color: '#2a9d8f,#264653', albumIds: [eid(1), eid(4), eid(10)] },
      { id: 'c-sample-trips', name: 'Trips', tint: 3, albumIds: [eid(1), eid(3), eid(5), eid(7), eid(9)] },
      { id: 'c-sample-mom', name: 'Mom', tint: 1, kind: 'person', icon: avatar('M', 340), albumIds: [] },
      { id: 'c-sample-dad', name: 'Dad', tint: 2, kind: 'person', icon: avatar('D', 210), albumIds: [] },
      { id: 'c-sample-aarav', name: 'Aarav', tint: 4, kind: 'person', icon: avatar('A', 40), albumIds: [] },
      { id: 'c-sample-old', name: 'Old colleagues', tint: 0, albumIds: [eid(10)], deletedAt: new Date(Date.now() - 2 * 86400000).toISOString() }, // in Recently deleted
    ],
    comments,
    favPhotos, favAlbums: [eid(1), eid(3), eid(9), eid(11), `d-${DAYS[0]}`, `d-${DAYS[6]}`],
  });
}
