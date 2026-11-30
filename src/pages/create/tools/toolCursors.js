// The mouse pointer shows the tool, as in Illustrator: a pen nib for the Pen,
// a pencil for the Pencil, a hollow arrow with a square for Direct Selection,
// an I-beam for Text, a crosshair for shapes and lines. Each is drawn in
// black with a white halo, so it shows on dark and light designs alike; the
// hotspot is the tip that draws.

// a 24 px cursor from the icon set's lines (24 × 24 view), hotspot x, y
function cursor(paths, x, y, fallback) {
  const draw = (stroke, width) => `<g fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${draw("#ffffff", 4)}${draw("#111111", 1.6)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}

const PEN = '<g transform="rotate(45 12 12)"><path d="M9 3.5h6l1.8 7.5L12 20.5 7.2 11z"/><path d="M12 20.5v-6.9"/><circle cx="12" cy="12" r="1.4"/></g>';
const PENCIL = '<path d="M8 13.5L16.5 5l2.5 2.5L10.5 16H8z"/>';
const DIRECT = '<path d="M5 3l12 7.5-5.2 1.3L9.3 17z"/><rect x="15" y="15" width="4" height="4" rx="0.6"/>';

export const TOOL_CURSORS = {
  pen: cursor(PEN, 6, 18, "crosshair"),
  pencil: cursor(PENCIL, 8, 16, "crosshair"),
  direct: cursor(DIRECT, 5, 3, "default"),
  shape: "crosshair",
  line: "crosshair",
  text: "text",
};
