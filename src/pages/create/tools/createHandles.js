// The selection handles in Create: small white dots at the corners, slim
// pills on the sides and a thin outline, as modern editors draw them, in
// place of fabric's hollow squares; just outside each corner, a zone that
// rotates. Imported once for its effect.
import { Control, controlsUtils, FabricObject, InteractiveFabricObject, Textbox, util } from "fabric";

const ACCENT = "#5b8cff";

Object.assign(InteractiveFabricObject.ownDefaults, {
  transparentCorners: false,
  cornerStyle: "circle",
  cornerSize: 11,
  touchCornerSize: 28,
  cornerColor: "#ffffff",
  cornerStrokeColor: "rgba(15, 17, 20, 0.28)",
  borderColor: ACCENT,
  borderScaleFactor: 1.5,
  padding: 2,
  // rotation clicks into 0°, 45°, 90°… when it comes within 5° of them
  snapAngle: 45,
  snapThreshold: 5,
});

// a short rounded bar along the edge, turned with the object
function renderPill(ctx, left, top, _style, object) {
  const along = this.x === 0 ? "x" : "y";
  const w = along === "x" ? 18 : 6;
  const h = along === "x" ? 6 : 18;
  ctx.save();
  ctx.translate(left, top);
  ctx.rotate(util.degreesToRadians(object.getTotalAngle()));
  ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  ctx.shadowBlur = 3;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(15, 17, 20, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.stroke();
  ctx.restore();
}

// the rotate handle: a white dot like the corners', a little larger for the
// turning arrow in it (the same arrow as the rotate pointer and the icon set)
const ROTATE_ARROW = typeof Path2D === "function"
  ? [new Path2D("M19 12a7 7 0 1 1-2.05-4.95"), new Path2D("M19.5 3.5v4.5H15")]
  : [];
const ROTATE_DOT = 8; // radius: 16 px across
function renderRotate(ctx, left, top) {
  ctx.save();
  ctx.translate(left, top);
  ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  ctx.shadowBlur = 3;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, ROTATE_DOT, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(15, 17, 20, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
  // the 24-unit arrow drawn 10 px wide, centered
  const k = 10 / 24;
  ctx.scale(k, k);
  ctx.translate(-12, -12);
  ctx.strokeStyle = "#1d1f23";
  ctx.lineWidth = 1.2 / k;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ROTATE_ARROW.forEach((path) => ctx.stroke(path));
  ctx.restore();
}

// the rotate pointer: a curved arrow, black with a white halo
const ROTATE_CURSOR = (() => {
  const arrow = '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19.5 3.5v4.5H15"/>';
  const draw = (stroke, width) => `<g fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${arrow}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${draw("#ffffff", 4)}${draw("#111111", 1.6)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, crosshair`;
})();

// just outside each corner, an unseen zone that rotates, as in Figma and
// Illustrator: an object in a corner of the page still has a corner to turn
// it by when the handle below is out of reach. Clear of the corner's own
// resize dot; not on touch screens, where a finger is wide (the handle below
// serves there).
const ROTATE_ZONE = 16;
const ROTATE_GAP = 15;
const rotateZone = (x, y) => Object.assign(new Control({
  x,
  y,
  offsetX: Math.sign(x) * ROTATE_GAP,
  offsetY: Math.sign(y) * ROTATE_GAP,
  sizeX: ROTATE_ZONE,
  sizeY: ROTATE_ZONE,
  touchSizeX: 0,
  touchSizeY: 0,
  cursorStyle: ROTATE_CURSOR,
  cursorStyleHandler: controlsUtils.rotationStyleHandler,
  actionHandler: controlsUtils.rotationWithSnapping,
  actionName: "rotate",
  render: () => {},
}), {
  // shown wherever the rotate handle is: a crop box or a frame's photo being
  // placed hides that handle, and these zones with it
  getVisibility(object) {
    return object.controls.mtr ? object.isControlVisible("mtr") : false;
  },
});

function restyle(controls) {
  for (const [key, control] of Object.entries(controls)) {
    if (["ml", "mr", "mt", "mb"].includes(key)) control.render = renderPill;
    // under the object, as in Canva: the toolbar above it would hide it
    if (key === "mtr") {
      control.render = renderRotate;
      control.cursorStyle = ROTATE_CURSOR;
      control.withConnection = false;
      control.y = 0.5;
      control.offsetY = 24;
      // its hit area matches the dot
      control.sizeX = ROTATE_DOT * 2 + 4;
      control.sizeY = ROTATE_DOT * 2 + 4;
    }
  }
  // a line has no corners to turn it by; everything with a rotate handle does
  if (controls.mtr && controls.tl) {
    Object.assign(controls, { rtl: rotateZone(-0.5, -0.5), rtr: rotateZone(0.5, -0.5), rbl: rotateZone(-0.5, 0.5), rbr: rotateZone(0.5, 0.5) });
  }
  return controls;
}

for (const Klass of [FabricObject, Textbox]) {
  const make = Klass.createControls;
  Klass.createControls = function createControls() {
    const result = make.call(this);
    restyle(result.controls);
    return result;
  };
}
