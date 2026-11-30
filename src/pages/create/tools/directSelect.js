// Direct Selection, as in Illustrator (A) and Figma (double-click a vector):
// a path's own points and curve handles in place of its bounding box. Drag a
// point to move it, a handle to bend the curve; the path's color, outline and
// place stay. Works on paths (Pen, Pencil, polygons, imported shapes) and
// straight-edged polygons; a polygon edited this way stops being a regular
// polygon, so its sides and corners sliders go.
import { controlsUtils, Path, Polygon, Polyline } from "fabric";

const ACCENT = "#5b8cff";

// what can show its points (not a mockup, frame or other built picture)
export const hasPoints = (o) =>
  Boolean(o) && !o.kdMockup && !o.kdFrame && !o.kdTable && !o.kdQr && (o instanceof Path || o instanceof Polygon || o instanceof Polyline);

const pointStyle = { controlFill: "#ffffff", controlStroke: ACCENT, sizeX: 9, sizeY: 9 };
const handleStyle = { controlFill: ACCENT, controlStroke: ACCENT, sizeX: 7, sizeY: 7 };

/** Shows obj's points instead of its box; false when it has none to show. */
export function editPoints(obj) {
  if (!hasPoints(obj)) return false;
  if (obj.kdPoints) return true;
  obj.kdPoints = { controls: obj.controls, hasBorders: obj.hasBorders, cornerStyle: obj.cornerStyle };
  obj.controls = obj instanceof Path
    ? controlsUtils.createPathControls(obj, { pointStyle, controlPointStyle: { ...handleStyle, connectionDashArray: [3, 3] } })
    : controlsUtils.createPolyControls(obj, pointStyle);
  obj.set({ hasBorders: false, cornerStyle: "circle", objectCaching: false });
  obj.setCoords();
  return true;
}

/** Back to the box and its handles. */
export function stopPoints(obj) {
  if (!obj?.kdPoints) return;
  const { controls, hasBorders, cornerStyle } = obj.kdPoints;
  delete obj.kdPoints;
  obj.controls = controls;
  obj.set({ hasBorders, cornerStyle, objectCaching: true, dirty: true });
  obj.setCoords();
}

// a point moved: a regular polygon isn't one any more
export function pointsChanged(obj) {
  if (obj?.kdPoints && obj.kdShape) delete obj.kdShape;
}
