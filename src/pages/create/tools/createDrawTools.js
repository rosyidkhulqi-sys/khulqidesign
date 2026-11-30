// The canvas tool strip's drawing, apart from the React wiring in Create:
// how the canvas behaves for each tool, and dragging out a shape or a line
// (Shift for a square or 45° steps; a click without a drag gives the usual
// size). unit is the page's shorter side, so sizes suit any page.
import { Ellipse, Line, Path, PencilBrush, Rect } from "fabric";
import { regularPolygonPath } from "./shapePath";
import { TOOL_CURSORS } from "./toolCursors";

// the Shape tool's kinds, as in Figma's shape menu; a polygon starts with 6 sides
export const SHAPE_KINDS = ["rect", "ellipse", "polygon"];
const POLYGON_SIDES = 6;

// a shape of the given kind filling the box left, top, w × h
function shapeIn(shape, left, top, w, h, style) {
  if (shape === "ellipse") return new Ellipse({ ...style, left, top, rx: w / 2, ry: h / 2 });
  if (shape === "polygon") {
    return new Path(regularPolygonPath(Math.max(1, w), Math.max(1, h), POLYGON_SIDES, 0), {
      ...style, left, top, strokeUniform: true, kdShape: { sides: POLYGON_SIDES, corner: 0, w: Math.max(1, w), h: Math.max(1, h) },
    });
  }
  return new Rect({ ...style, left, top, width: w, height: h });
}

// the tools that draw on a press instead of picking up what's under it
export const isDrawTool = (tool) => tool === "shape" || tool === "line" || tool === "text" || tool === "pen";

// sets the canvas up for a tool: the pencil draws freely, the drawing tools
// get a crosshair and no selection box, Select picks things as usual
export function setCanvasTool(c, tool, unit) {
  const drawTool = isDrawTool(tool);
  c.isDrawingMode = tool === "pencil";
  if (tool === "pencil") {
    const brush = new PencilBrush(c);
    brush.color = "#111111";
    brush.width = Math.max(2, unit * 0.006);
    c.freeDrawingBrush = brush;
  }
  c.selection = !drawTool;
  c.skipTargetFind = drawTool;
  // the pointer shows the tool (tools/toolCursors.js)
  c.defaultCursor = TOOL_CURSORS[tool] ?? "default";
  c.hoverCursor = tool === "direct" ? TOOL_CURSORS.direct : "move";
  c.freeDrawingCursor = TOOL_CURSORS.pencil;
  if (drawTool || tool === "pencil") {
    c.discardActiveObject();
    c.requestRenderAll();
  }
}

// a shape (rect, ellipse or polygon) or line starting at point p: on the
// page, not yet pickable
export function beginDraw(c, kind, p, unit, shape = "rect") {
  const obj = kind === "line"
    ? new Line([p.x, p.y, p.x, p.y], { fill: null, stroke: "#000000", strokeWidth: Math.max(2, unit * 0.004), strokeLineCap: "round" })
    : shapeIn(shape, p.x, p.y, 1, 1, SHAPE_STYLE);
  obj.set({ selectable: false, evented: false });
  c.add(obj);
  return { obj, x: p.x, y: p.y, kind, shape };
}

const SHAPE_STYLE = { fill: "#000000", strokeWidth: 0 };

// the shape redrawn in a new box (a polygon is a new path each time)
function reshape(c, d, left, top, w, h) {
  if (d.shape === "polygon") {
    const next = shapeIn("polygon", left, top, w, h, SHAPE_STYLE);
    next.set({ selectable: false, evented: false });
    const index = c.getObjects().indexOf(d.obj);
    c.remove(d.obj);
    c.insertAt(index, next);
    d.obj = next;
  } else if (d.shape === "ellipse") d.obj.set({ left, top, rx: w / 2, ry: h / 2 });
  else d.obj.set({ left, top, width: w, height: h });
}

// the drag reaching point p
export function dragDraw(c, d, p, shift) {
  let dx = p.x - d.x;
  let dy = p.y - d.y;
  if (d.kind === "line") {
    // Shift: straight along 45° steps
    if (shift) {
      const step = Math.PI / 4;
      const angle = Math.round(Math.atan2(dy, dx) / step) * step;
      const length = Math.hypot(dx, dy);
      dx = Math.cos(angle) * length;
      dy = Math.sin(angle) * length;
    }
    d.obj.set({ x2: d.x + dx, y2: d.y + dy });
  } else {
    // Shift: a square
    if (shift) {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      dx = Math.sign(dx || 1) * side;
      dy = Math.sign(dy || 1) * side;
    }
    reshape(c, d, Math.min(d.x, d.x + dx), Math.min(d.y, d.y + dy), Math.abs(dx), Math.abs(dy));
  }
  d.obj.setCoords();
  c.requestRenderAll();
}

// the drag let go: the finished object, pickable
export function endDraw(c, d, unit) {
  // a click without a drag gives the usual size, centered on the click
  const tiny = Math.max(d.obj.getScaledWidth(), d.obj.getScaledHeight()) < unit * 0.01;
  if (tiny) {
    const s = unit * 0.3;
    if (d.kind === "line") d.obj.set({ x1: d.x - s * 0.75, y1: d.y, x2: d.x + s * 0.75, y2: d.y });
    else reshape(c, d, d.x - s / 2, d.y - s / 2, s, s);
  }
  const { obj } = d;
  obj.set({ selectable: true, evented: true });
  obj.setCoords();
  return obj;
}
