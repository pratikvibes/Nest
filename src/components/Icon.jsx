const P = {
  more: (<><circle cx="5.5" cy="12" r="1.7" fill="currentColor" /><circle cx="12" cy="12" r="1.7" fill="currentColor" /><circle cx="18.5" cy="12" r="1.7" fill="currentColor" /></>),
  home: <path d="M4 11.5 12 4l8 7.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" />,
  timeline: (<><path d="M17 4c-5 0-9 2-9 5.5s9 2.5 9 6S11 20 7 20" /><circle cx="17" cy="4" r="1.6" /><circle cx="7" cy="20" r="1.6" /></>),
  plus: <path d="M12 5v14M5 12h14" />,
  lobby: (<><path d="M3.5 13.5 6 5.9a1.5 1.5 0 0 1 1.4-1h9.2a1.5 1.5 0 0 1 1.4 1l2.5 7.6V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" /><path d="M3.5 13.5h4.2a2.6 2.6 0 0 0 2.6 2.2h3.4a2.6 2.6 0 0 0 2.6-2.2h4.2" /></>),
  settings: (<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>),
  image: (<><rect x="3" y="4" width="18" height="16" rx="4" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" /></>),
  chat: <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 4v-4A2.5 2.5 0 0 1 5 12.5z" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  crop: <path d="M7 3v14h14M3 7h14v14" />,
  rotl: <path d="M4 4v5h5M4.5 9A8 8 0 1 1 4 13" />,
  rotr: <path d="M20 4v5h-5M19.5 9A8 8 0 1 0 20 13" />,
  left: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  right: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  video: (<><rect x="3" y="6.5" width="12.5" height="11" rx="3" /><path d="m15.5 10.8 4.2-2.6a.6.6 0 0 1 .8.5v6.6a.6.6 0 0 1-.8.5l-4.2-2.6" /></>),
  pause: <path d="M8.5 5v14M15.5 5v14" strokeWidth="3.2" />,
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  trash: <path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5" />,
  edit: <path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19zM14.5 6.5l3 3" />,
  calendar: (<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /></>),
  upload: <path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  folder: <path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  star: <path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3l-4.8 2.6 1-5.4-4-3.8 5.4-.7z" />,
  copy: (<><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></>),
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />,
  sparkle: <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 6.2M20 5v6h-6" />,
  layers: <path d="m12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" />,
  grid: (<><rect x="3.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.6" /></>),
  lock: (<><rect x="5" y="10.5" width="14" height="9.5" rx="3" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>),
  mail: (<><rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="m4.5 8 6.4 4.7a2 2 0 0 0 2.2 0L19.5 8" /></>),
  user: (<><circle cx="12" cy="8.5" r="3.7" /><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" /></>),
  down: <path d="m6 9.5 6 6 6-6" />,
  share: (<><circle cx="18" cy="5.5" r="2.4" /><circle cx="6" cy="12" r="2.4" /><circle cx="18" cy="18.5" r="2.4" /><path d="m8.1 10.8 7.8-4.1M8.1 13.2l7.8 4.1" /></>),
  external: <path d="M8 16 16 8M9 8h7v7" />,
  arrow: <path d="M5 12h13M13 6.5 18.5 12 13 17.5" />,
  eye: (<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>),
  eyeoff: (<><path d="M4 4l16 16" /><path d="M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.2 3.9M6.3 7.5A15.5 15.5 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4-.9" /><path d="M10 10a2.8 2.8 0 0 0 4 4" /></>),
  heart: <path d="M12 20.4S4.4 15.9 4.4 10a4.3 4.3 0 0 1 7.6-2.7A4.3 4.3 0 0 1 19.6 10c0 5.9-7.6 10.4-7.6 10.4z" />,
  search: (<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>),
  zip: (<><rect x="3.5" y="4" width="17" height="5" rx="1.6" /><path d="M5 9v8.5A2 2 0 0 0 7 19.5h10a2 2 0 0 0 2-2V9M12 11.5v5M9.8 14.5l2.2 2.2 2.2-2.2" /></>),
  history: (<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5v4h4" /><path d="M12 8v4.2l2.8 1.8" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5" /><circle cx="12" cy="7.8" r="0.6" fill="currentColor" /></>),
  circles: (<><circle cx="9" cy="8.5" r="3.3" /><path d="M3 19.5a6 6 0 0 1 12 0" /><circle cx="17.2" cy="9.2" r="2.5" /><path d="M16.6 14a4.6 4.6 0 0 1 4.9 4.4" /></>),
  logout: <path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5M16 16.5l4.5-4.5L16 7.5M20.5 12H9" />,
};

export default function Icon({ name, size = 22, className = '', strokeWidth = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={`icon ${className}`} aria-hidden="true" focusable="false">
      {P[name]}
    </svg>
  );
}