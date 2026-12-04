// One line-icon set for the Create editor, so every button shares the same
// size and stroke instead of mixing text symbols.
const paths = {
  templates: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></>,
  elements: <><circle cx="7.5" cy="7.5" r="4" /><rect x="13" y="13" width="8" height="8" rx="1" /><path d="M17 3l4 7h-8z" /></>,
  background: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 15L15 3M3 21L21 3M9 21L21 9" /></>,
  text: <path d="M5 7V4h14v3M12 4v16M9 20h6" />,
  play: <path d="M7 4.5v15l12-7.5z" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="1.5" />,
  icons: <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z" />,
  vectors: <><path d="M12 19l7-7 3 3-7 7z" /><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z" /><path d="M2 2l7.6 7.6" /><circle cx="11" cy="11" r="2" /></>,
  footage: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M10 9l5 3-5 3z" /></>,
  ai: <><path d="M11 3.5l1.7 4.6 4.6 1.7-4.6 1.7L11 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z" /><path d="M18 14.5l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" /></>,
  projects: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  uploads: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></>,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  redo: <><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  layers: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></>,
  shapeRect: <rect x="4" y="5" width="16" height="14" rx="1.5" />,
  shapeEllipse: <ellipse cx="12" cy="12" rx="8.5" ry="7" />,
  shapePolygon: <path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z" />,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.9M6.3 6.3A16.7 16.7 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.9-1.3" /><path d="M3 3l18 18" /></>,
  crop: <path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  // three solid page tiles with clear gaps: an outline version ran together at small sizes
  pages: <g fill="currentColor" stroke="none"><rect x="2" y="6.5" width="5.5" height="11" rx="1.3" /><rect x="9.25" y="6.5" width="5.5" height="11" rx="1.3" /><rect x="16.5" y="6.5" width="5.5" height="11" rx="1.3" /></g>,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h9" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  unlock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>,
  front: <path d="M5 3h14M12 21V8M6 13l6-6 6 6" />,
  forward: <path d="M12 20V5M6 11l6-6 6 6" />,
  backward: <path d="M12 4v15M6 13l6 6 6-6" />,
  back: <path d="M5 21h14M12 3v13M6 11l6 6 6-6" />,
  flipH: <><path d="M12 3v18" /><path d="M8 7l-5 5 5 5z" /><path d="M16 7l5 5-5 5z" /></>,
  flipV: <><path d="M3 12h18" /><path d="M7 8l5-5 5 5z" /><path d="M7 16l5 5 5-5z" /></>,
  group: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /><path d="M3 15v4a2 2 0 0 0 2 2h4M21 9V5a2 2 0 0 0-2-2h-4" /></>,
  ungroup: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></>,
  download: <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />,
  chevron: <path d="M6 9l6 6 6-6" />,
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  chevronLeft: <path d="M15 6l-6 6 6 6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  // the canvas tool strip and the right dock's sections, in Khulqidesign's own drawing
  toolSelect: <path d="M6 4l12 7.5-5.2 1.3L10.3 18z" />,
  toolDirect: <><path d="M6 4l12 7.5-5.2 1.3L10.3 18z" fill="none" /><rect x="15.5" y="15.5" width="4" height="4" rx="0.6" /></>,
  toolPencil: <><path d="M4 20c2.5-1 3.5-3 6-3s3 2 5.5 2 3-1 4.5-2" /><path d="M8 13.5L16.5 5l2.5 2.5L10.5 16H8z" /></>,
  toolShape: <><rect x="3.5" y="10" width="9.5" height="9.5" rx="2" /><circle cx="15.5" cy="8.5" r="5" /></>,
  // a fountain-pen nib, tip at the bottom left as the Pencil's
  toolPen: <><path d="M5.5 15.5C8 19.5 16 19.5 18.5 15.5" /><rect x="2.5" y="13.5" width="3" height="3" rx="0.6" /><rect x="18.5" y="13.5" width="3" height="3" rx="0.6" /><path d="M9.6 13h4.8l1.8-5.2L12 2.5 7.8 7.8z" /><path d="M12 2.5v4.3" /><circle cx="12" cy="8.2" r="1.2" /></>,
  toolLine: <><path d="M6.5 17.5l11-11" /><circle cx="5.5" cy="18.5" r="1.6" /><circle cx="18.5" cy="5.5" r="1.6" /></>,
  toolText: <path d="M5.5 6.5V5h13v1.5M12 5v14M9.5 19h5" />,
  dockMockup: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M7 15l3.5-3.5 2.5 2.5 2-2 2 2" /><path d="M9 3h6" /></>,
  dockGuide: <><path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z" /><path d="M5 16.5a3 3 0 0 1 3-3h11" /><path d="M9 8h6" /></>,
  dockAdjust: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  dockText: <><path d="M3.5 18.5L8 6l4.5 12.5M5.2 14h5.6" /><circle cx="17.5" cy="15.5" r="3" /><path d="M20.5 12.5v6" /></>,
  dockColor: <><path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z" /><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" /></>,
  dockAlign: <><path d="M4.5 4v16" /><rect x="8" y="6" width="11" height="4" rx="1.2" /><rect x="8" y="14" width="7" height="4" rx="1.2" /></>,
  dockPosition: <><rect x="8" y="8" width="8" height="8" rx="1.5" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></>,
  dockEffects: <><rect x="4" y="4" width="11" height="11" rx="3" /><path d="M19 9.5V16a3 3 0 0 1-3 3H9.5" strokeDasharray="2 2.5" /></>,
  dockAnimate: <><path d="M3.5 8.5h4M3 12h3.5M3.5 15.5h4" /><path d="M10.5 6l9 6-9 6z" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  hand: <path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.83L7 15" />,
  maximize: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  minimize: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
  cloud: <path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.5 3.5 0 0 0 7 18.5z" />,
  cloudCheck: <><path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.5 3.5 0 0 0 7 18.5z" /><path d="M9.5 14l2 2 3.5-3.5" /></>,
  alignLeft: <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  alignCenter: <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />,
  alignRight: <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />,
  // aligning elements: a guide line and two bars that meet it
  // a palette: the Brand tab
  brand: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-1.4-1.2-1.6-1.2-2.9 0-.9.7-1.5 1.6-1.5H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z" /><circle cx="7.5" cy="11" r="1.2" fill="currentColor" /><circle cx="10" cy="7" r="1.2" fill="currentColor" /><circle cx="15" cy="7.2" r="1.2" fill="currentColor" /></>,
  rows: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9.5h18M3 14.5h18" /></>,
  cols: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14.5h18M9.5 9v11" /></>,
  crown: <path d="M4 18h16M5 15l-1.5-8 5 3.5L12 5l3.5 5.5 5-3.5-1.5 8z" />,
  rotate: <><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v4h-4" /></>,
  objCenter: <><path d="M12 2v20M2 12h20" /><rect x="7" y="7" width="10" height="10" rx="1.5" /></>,
  objLeft: <><path d="M4 3v18" /><rect x="7" y="6" width="12" height="4" rx="1" /><rect x="7" y="14" width="7" height="4" rx="1" /></>,
  objCenterH: <><path d="M12 3v18" /><rect x="5" y="6" width="14" height="4" rx="1" /><rect x="8" y="14" width="8" height="4" rx="1" /></>,
  objRight: <><path d="M20 3v18" /><rect x="5" y="6" width="12" height="4" rx="1" /><rect x="10" y="14" width="7" height="4" rx="1" /></>,
  objTop: <><path d="M3 4h18" /><rect x="6" y="7" width="4" height="12" rx="1" /><rect x="14" y="7" width="4" height="7" rx="1" /></>,
  objCenterV: <><path d="M3 12h18" /><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="8" width="4" height="8" rx="1" /></>,
  objBottom: <><path d="M3 20h18" /><rect x="6" y="5" width="4" height="12" rx="1" /><rect x="14" y="10" width="4" height="7" rx="1" /></>,
  distH: <><path d="M3 4v16M21 4v16" /><rect x="9.5" y="7" width="5" height="10" rx="1" /></>,
  distV: <><path d="M4 3h16M4 21h16" /><rect x="7" y="9.5" width="10" height="5" rx="1" /></>,
  // type settings, as in Illustrator's Character panel
  fontSize: <><path d="M3 7V5h9v2M7.5 5v14M5.5 19h4" /><path d="M13 11v-1.5h8V11M17 9.5V19M15.5 19h3" /></>,
  leading: <><path d="M5 10l3-7 3 7M6.2 7.5h3.6" /><path d="M5 21l3-7 3 7M6.2 18.5h3.6" /><path d="M18 4v16M15.5 6.5 18 4l2.5 2.5M15.5 17.5 18 20l2.5-2.5" /></>,
  strokeWidth: <><path d="M4 6h16" strokeWidth="1" /><path d="M4 11.5h16" strokeWidth="2.2" /><path d="M4 17.5h16" strokeWidth="3.6" /></>,
  tracking: <><path d="M3 4l3.5 9L10 4M12 13l3.5-9L19 13M13.2 10h4.6" /><path d="M3 19h18M5.5 16.5 3 19l2.5 2.5M18.5 16.5 21 19l-2.5 2.5" /></>,
  shadow: <><rect x="3" y="3" width="13" height="13" rx="2" /><path d="M19 8v9a2 2 0 0 1-2 2H8" strokeWidth="3" opacity="0.45" /></>,
};

function Icon({ name, size = 18 }) {
  return (
    <svg
      className="ci"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export default Icon;
