// The Pen tool, as in Illustrator and Figma: click for a corner point,
// press and drag for a smooth point (its handles mirror each other), Shift
// keeps a segment at 45° steps. Near the first point the cursor is pulled
// onto it and the point lights up; clicking it closes the shape (a drag there
// also bends the closing curve);
// clicking the last point again (or a double-click), Enter or Escape ends an
// open line. While drawing, a preview shows the path, its points and the
// next segment to the cursor; none of it is saved with the design.
// pen: the drawing in progress, { anchors, dragging, cursor, preview }.
import { Circle, Path, Rect } from "fabric";

const ACCENT = "#5b8cff";
// how near (screen px) the cursor must be to a point to count as on it
const SNAP_PX = 14;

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
  // the next segment to the cursor; on the first point, the closing curve
  const first = pen.anchors[0];
  const live = pen.closing
    ? [...pen.anchors, first]
    : pen.cursor && !pen.dragging
      ? [...pen.anchors, pen.nearStart ? { x: first.x, y: first.y, hin: first.hin } : { x: pen.cursor.x, y: pen.cursor.y }]
      : pen.anchors;
  if (live.length > 1) keep(new Path(penPathData(live), { fill: null, stroke: ACCENT, strokeWidth: w }));
  const r = scene(c, 4);
  // the first point, ready to close: a ring around it, as Illustrator's
  // pen shows a small circle
  if (pen.nearStart || pen.closing) {
    const a = pen.anchors[0];
    const rr = scene(c, 10);
    keep(new Circle({ left: a.x - rr, top: a.y - rr, radius: rr, fill: "rgba(91, 140, 255, 0.18)", stroke: ACCENT, strokeWidth: w }));
  }
  pen.anchors.forEach((a, i) => {
    const big = i === 0 && (pen.nearStart || pen.closing) ? 1.5 : 1;
    keep(new Rect({ left: a.x - r * big, top: a.y - r * big, width: r * 2 * big, height: r * 2 * big, fill: i === 0 ? ACCENT : "#ffffff", stroke: ACCENT, strokeWidth: w }));
    if (i === pen.anchors.length - 1 && a.hout) {
      keep(new Path(`M ${a.hin.x} ${a.hin.y} L ${a.hout.x} ${a.hout.y}`, { fill: null, stroke: ACCENT, strokeWidth: w }));
      [a.hin, a.hout].forEach((h) => keep(new Circle({ left: h.x - r * 0.8, top: h.y - r * 0.8, radius: r * 0.8, fill: ACCENT })));
    }
  });
  c.requestRenderAll();
}

const nearPoint = (c, a, p) => Boolean(a) && Math.hypot(a.x - p.x, a.y - p.y) <= scene(c, SNAP_PX);
// the first point can close the shape once there are three or more
const canClose = (pen) => pen.anchors.length > 2;

/**
 * A press at scene point p. Returns { pen } to keep drawing, or
 * { done: "open" } when this press ends an open line. A press on the first
 * point starts closing; penUp then says "closed".
 */
export function penDown(c, pen, p, shift) {
  const state = pen ?? { anchors: [], dragging: false, cursor: null, preview: [] };
  const near = (a) => nearPoint(c, a, p);
  const { anchors } = state;
  if (canClose(state) && near(anchors[0])) {
    state.closing = true;
    state.dragging = true;
    state.closeFrom = { hin: anchors[0].hin, hout: anchors[0].hout };
    drawPreview(c, state);
    return { pen: state };
  }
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
  // pressed on the first point: a drag bends the closing curve
  if (pen.closing) {
    const a = pen.anchors[0];
    if (Math.hypot(p.x - a.x, p.y - a.y) < scene(c, 3)) Object.assign(a, pen.closeFrom);
    else {
      a.hout = { x: p.x, y: p.y };
      a.hin = { x: 2 * a.x - p.x, y: 2 * a.y - p.y };
    }
    drawPreview(c, pen);
    return;
  }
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
    // the cursor is pulled onto the first point when it's near
    pen.nearStart = canClose(pen) && nearPoint(c, pen.anchors[0], p);
  }
  drawPreview(c, pen);
}

/** The press let go; "closed" when it was on the first point. */
export function penUp(c, pen) {
  pen.dragging = false;
  if (pen.closing) return "closed";
  drawPreview(c, pen);
  return undefined;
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

/** ⌘Z while drawing: the last point goes; returns how many are left. */
export function penBack(c, pen) {
  pen.anchors.pop();
  pen.dragging = false;
  pen.closing = false;
  pen.nearStart = false;
  if (pen.anchors.length) drawPreview(c, pen);
  else {
    pen.preview.forEach((o) => c.remove(o));
    pen.preview = [];
    c.requestRenderAll();
  }
  return pen.anchors.length;
}
