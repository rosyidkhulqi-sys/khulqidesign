// The Pen tool, as in Illustrator and Figma: click for a corner point,
// press and drag for a smooth point (its handles mirror each other), Shift
// keeps a segment at 45° steps. Clicking the first point closes the shape;
// clicking the last point again (or a double-click), Enter or Escape ends an
// open line. While drawing, a preview shows the path, its points and the
// next segment to the cursor; none of it is saved with the design.
// pen: the drawing in progress, { anchors, dragging, cursor, preview }.
import { Circle, Path, Rect } from "fabric";

const ACCENT = "#5b8cff";
// how near (screen px) a click must be to a point to count as on it
const SNAP_PX = 9;

const scene = (c, px) => px / c.getZoom();

// a point kept at 45° steps from another (Shift)
function stepped(from, p) {
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(p.y - from.y, p.x - from.x) / step) * step;
  const length = Math.hypot(p.x - from.x, p.y - from.y);
  return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
}

// path data through the anchors (each { x, y, hin, hout }), closed or open
export function penPathData(anchors, closed = false) {
  if (!anchors.length) return "";
  const n = (v) => Math.round(v * 100) / 100;
  const parts = [`M ${n(anchors[0].x)} ${n(anchors[0].y)}`];
  const seg = (a, b) => {
    const c1 = a.hout ?? a;
    const c2 = b.hin ?? b;
    parts.push(`C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(b.x)} ${n(b.y)}`);
  };
  for (let i = 1; i < anchors.length; i++) seg(anchors[i - 1], anchors[i]);
  if (closed && anchors.length > 2) {
    seg(anchors[anchors.length - 1], anchors[0]);
    parts.push("Z");
  }
  return parts.join(" ");
}

// the preview: the path so far, the next segment to the cursor, the points
function drawPreview(c, pen) {
  pen.preview.forEach((o) => c.remove(o));
  pen.preview = [];
  const keep = (o) => {
    o.set({ selectable: false, evented: false, excludeFromExport: true, objectCaching: false });
    c.add(o);
    pen.preview.push(o);
  };
  const w = scene(c, 1.5);
  const live = pen.cursor && !pen.dragging ? [...pen.anchors, { x: pen.cursor.x, y: pen.cursor.y }] : pen.anchors;
  if (live.length > 1) keep(new Path(penPathData(live), { fill: null, stroke: ACCENT, strokeWidth: w }));
  const r = scene(c, 4);
  pen.anchors.forEach((a, i) => {
    keep(new Rect({ left: a.x - r, top: a.y - r, width: r * 2, height: r * 2, fill: i === 0 ? ACCENT : "#ffffff", stroke: ACCENT, strokeWidth: w }));
    if (i === pen.anchors.length - 1 && a.hout) {
      keep(new Path(`M ${a.hin.x} ${a.hin.y} L ${a.hout.x} ${a.hout.y}`, { fill: null, stroke: ACCENT, strokeWidth: w }));
      [a.hin, a.hout].forEach((h) => keep(new Circle({ left: h.x - r * 0.8, top: h.y - r * 0.8, radius: r * 0.8, fill: ACCENT })));
    }
  });
  c.requestRenderAll();
}

/**
 * A press at scene point p. Returns { pen } to keep drawing, or
 * { done: "open" | "closed" } when this press ends the path.
 */
export function penDown(c, pen, p, shift) {
  const state = pen ?? { anchors: [], dragging: false, cursor: null, preview: [] };
  const snap = scene(c, SNAP_PX);
  const near = (a) => Math.hypot(a.x - p.x, a.y - p.y) <= snap;
  const { anchors } = state;
  if (anchors.length > 2 && near(anchors[0])) return { pen: state, done: "closed" };
  if (anchors.length > 1 && near(anchors[anchors.length - 1])) return { pen: state, done: "open" };
  const at = shift && anchors.length ? stepped(anchors[anchors.length - 1], p) : p;
  anchors.push({ x: at.x, y: at.y, hin: null, hout: null });
  state.dragging = true;
  drawPreview(c, state);
  return { pen: state };
}

// the pointer moving: dragging out the last point's handles while pressed,
// otherwise the next segment follows it
export function penMove(c, pen, p, shift) {
  const last = pen.anchors[pen.anchors.length - 1];
  if (pen.dragging && last) {
    const h = shift ? stepped(last, p) : p;
    // a tiny drag is a corner point
    if (Math.hypot(h.x - last.x, h.y - last.y) < scene(c, 3)) {
      last.hout = null;
      last.hin = null;
    } else {
      last.hout = { x: h.x, y: h.y };
      last.hin = { x: 2 * last.x - h.x, y: 2 * last.y - h.y };
    }
  } else {
    pen.cursor = shift && last ? stepped(last, p) : p;
  }
  drawPreview(c, pen);
}

export function penUp(c, pen) {
  pen.dragging = false;
  drawPreview(c, pen);
}

// the drawing ends: the preview goes, and the path (two points or more) is
// returned to put on the page; an open line has a stroke, a closed shape a
// fill, as Shape and Line draw
export function penFinish(c, pen, closed, unit) {
  pen.preview.forEach((o) => c.remove(o));
  pen.preview = [];
  c.requestRenderAll();
  if (pen.anchors.length < 2) return null;
  const shut = closed && pen.anchors.length > 2;
  return new Path(penPathData(pen.anchors, shut), shut
    ? { fill: "#000000", strokeWidth: 0 }
    : { fill: null, stroke: "#000000", strokeWidth: Math.max(2, unit * 0.004), strokeLineCap: "round", strokeLineJoin: "round", strokeUniform: true });
}
