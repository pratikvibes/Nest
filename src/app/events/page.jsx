'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '../../components/Icon';
import EventsSkeleton from '../../components/skeletons/EventsSkeleton';
import EventCard from '../../components/EventCard';
import Dropdown from '../../components/Dropdown';
import Windowed from '../../components/Windowed';
import { NestIllustration } from '../../components/Illustrations';
import CirclePicker from '../../components/CirclePicker';
import { useLibrary } from '../../core/store';
import { plural, todayISO, yearOf } from '../../core/utils';

/* "New event" pop-up: same animated dialog as the event editor. */
function NewEventModal({ onClose }) {
  const { actions, circles } = useLibrary();
  const [inCircles, setInCircles] = useState(() => new Set());
  const [form, setForm] = useState({ title: '', date: todayISO(), endDate: '', description: '' });
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(null);
  const requestClose = () => { if (closing) return; setClosing(true); setTimeout(onClose, 200); };
  closeRef.current = requestClose;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  const valid = form.title.trim() && form.date;
  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    const id = actions.addAlbum({ title: form.title.trim(), date: form.date, endDate: form.endDate || null, description: form.description.trim() });
    if (inCircles.size) actions.setAlbumCircles(id, [...inCircles]);
    requestClose();
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return createPortal(
    <div className={`modal ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="ne-title">
      <div className="lb-scrim" onClick={requestClose} />
      <div className="modal-card sm">
        <div className="modal-head">
          <h2 id="ne-title">New event</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <form className="modal-form" onSubmit={submit}>
          <div className="modal-body">
            <div className="edit-grid">
              <label className="lbl wide">Name<input className="field" value={form.title} onChange={set('title')} placeholder="Weekend in Rishikesh" autoFocus /></label>
              <label className="lbl">Starts<input className="field" type="date" value={form.date} onChange={set('date')} /></label>
              <label className="lbl">Ends (optional)<input className="field" type="date" value={form.endDate} onChange={set('endDate')} /></label>
              <label className="lbl wide">Description<input className="field" value={form.description} onChange={set('description')} placeholder="A line about it" /></label>
            </div>
            <CirclePicker circles={circles} on={inCircles} onToggle={(id) => setInCircles((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; })} />
          </div>
          <div className="modal-foot spread">
            <span />
            <span className="foot-right">
              <button type="button" className="btn btn-ghost" onClick={requestClose}>Cancel</button>
              <button type="submit" className="btn btn-orange" disabled={!valid}>Create event</button>
            </span>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* Skeleton until the library has loaded, then the real page (kept apart so the page's own hooks only run once there is data). */
export default function EventsPage() {
  const { ready } = useLibrary();
  return ready ? <EventsContent /> : <EventsSkeleton />;
}

function EventsContent() {
  const { events, byAlbum } = useLibrary();
  const [adding, setAdding] = useState(false);

  const withCovers = useMemo(() => events.map((ev) => {
    const list = byAlbum.get(ev.id) || [];
    const cover = list.find((p) => p.id === ev.cover) || list[0];
    // cover first, then the rest in order — the card shows the first four
    const lead = cover ? [cover, ...list.filter((p) => p.id !== cover.id)] : list;
    return { album: ev, list, lead };
  }), [events, byAlbum]);

  const years = useMemo(() => {
    const set = [...new Set(withCovers.map((e) => yearOf(e.album.date)))].sort((a, b) => b - a);
    return set.map((y) => ({
      year: y,
      items: withCovers.filter((e) => yearOf(e.album.date) === y).sort((a, b) => b.album.date.localeCompare(a.album.date)),
    }));
  }, [withCovers]);

  // Jump to a year, and keep the dropdown in step with what's on screen
  const [activeYear, setActiveYear] = useState(null);
  useEffect(() => {
    const els = years.map((y) => document.getElementById(`y${y.year}`)).filter(Boolean);
    if (!els.length) return;
    const onScroll = () => {
      let cur = els[0];
      for (const el of els) { if (el.getBoundingClientRect().top <= 140) cur = el; }
      setActiveYear(Number(cur.id.slice(1)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [years]);
  const jumpTo = (year) => {
    setActiveYear(year);
    document.getElementById(`y${year}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="events-page" id="top">
      <header className="page-head ap-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap', textAlign: 'left' }}>
        <div>
          <p className="eyebrow">The chapters</p>
          <h1>Events</h1>
          <p>{plural(events.length, 'event')} from {years.length ? `${years[years.length - 1].year} to ${years[0].year}` : 'the beginning'}.</p>
        </div>
        <div className="row-wrap" style={{ gap: 8 }}>
          {years.length > 1 && (
            <Dropdown
              label="Jump to year"
              icon="calendar"
              value={activeYear ?? years[0].year}
              onChange={jumpTo}
              options={years.map((y) => ({ value: y.year, label: String(y.year), hint: y.items.length }))}
            />
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
            <Icon name="plus" size={16} strokeWidth={2.3} />New event
          </button>
        </div>
      </header>

      {adding && <NewEventModal onClose={() => setAdding(false)} />}

      {years.length === 0 && !adding ? (
        <div className="empty-page"><NestIllustration className="empty-art" /><h1>No events yet</h1><p>Upload a batch and make one.</p></div>
      ) : (
        <div className="yb">
          {years.map((y, yi) => (
            <section key={y.year} id={`y${y.year}`} className="yb-year">
              <div className="yb-year-head">
                <h2>{y.year}</h2>
                <small>{plural(y.items.length, 'event')}</small>
              </div>
              <Windowed initial={yi === 0} estimate={Math.ceil(y.items.length / 3) * 340}>
                <div className="yb-grid">
                  {y.items.map(({ album, lead, list }) => (
                    <EventCard key={album.id} album={album} photos={lead} count={list.length} />
                  ))}
                </div>
              </Windowed>
            </section>
          ))}
        </div>
      )}

    </div>
  );
}