const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const make = (d) => (props) => (
  <svg {...base} {...props}>
    {d}
  </svg>
);

export const Icon = {
  Dots: make(<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>),
  Filter: make(<path d="M4 6h16M7 12h10M10 18h4" />),
  Send: make(<path d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z" />),
  Left: make(<path d="M15 6l-6 6 6 6" />),
  Right: make(<path d="M9 6l6 6-6 6" />),
  Home: make(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>),
  List: make(<path d="M4 6h16M4 12h16M4 18h10" />),
  Clock: make(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  Plus: make(<path d="M12 5v14M5 12h14" />),
  Check: make(<path d="M5 12l5 5 9-10" pathLength="1" />),
  Phone: make(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />),
  Chat: make(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />),
  Sync: make(<><path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" /></>),
  Download: make(<path d="M12 4v10m0 0l-4-4m4 4l4-4M5 20h14" />),
  Trash: make(<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />),
  Rupee: make(<path d="M7 5h10M7 9h10M9 5c5 0 6 5 0 5l5 8" />),
  Printer: make(<path d="M7 9V4h10v5M7 18H5v-7h14v7h-2M7 14h10v6H7z" />),
  Upload: make(<path d="M12 16V6m0 0l-4 4m4-4l4 4M5 20h14" />),
  Pencil: make(<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />),
  Search: make(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>),
  Palette: make(<><path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7" r="1" /></>),
  Phone: make(<><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>),
  Sun: make(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></>),
  Moon: make(<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />),
  Sparkle: make(<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />),
  Contrast: make(<><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" /></>),
  Pipette: make(<path d="M14 6l4 4M4 20l1-4 9-9 3 3-9 9-4 1zM15 5l1.5-1.5a2 2 0 0 1 3 3L18 8" />),
  Gear: make(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>),
  Info: make(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>),
  Backspace: make(<><path d="M21 5H9l-6 7 6 7h12z" /><path d="M13 9.5l5 5m0-5l-5 5" /></>),
  Lock: make(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
  Attendance: make(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" /></>),
  Form: make(<><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  Chart: make(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  Copy: make(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>),
  Share: make(<><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" /></>),
  Out: make(<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />),
};
