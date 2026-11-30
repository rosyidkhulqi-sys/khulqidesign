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

// the rotate handle: a white dot with a small turning arrow in it
function renderRotate(ctx, left, top) {
  ctx.save();
  ctx.translate(left, top);
  ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  ctx.shadowBlur = 3;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(15, 17, 20, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = "#1d1f23";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 4, Math.PI * 0.15, Math.PI * 1.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4.2, -3.6);
  ctx.lineTo(4.4, 0.6);
  ctx.lineTo(0.6, -1);
  ctx.stroke();
  ctx.restore();
}

// the rotate pointer: a curved arrow, black with a white halo
// the rotate pointer, as Illustrator's: a gently curved arrow with a head at
// each end, bowed toward the corner it turns from, 18 px like the system's
// pointers. One for each of 8 directions (45° apart), made once.
const ROTATE_ARROW = '<path d="M6.5 17.5Q8.5 8.5 17.5 6.5"/><path d="M9.05 15.57L6.5 17.5 5.04 14.65"/><path d="M15.55 9.04L17.5 6.5 14.66 5.02"/>';
const ROTATE_CURSORS = Array.from({ length: 8 }, (_, i) => {
  // drawn bowed toward the top left (-135°); turned to face direction i × 45°
  const turn = i * 45 + 135;
  const draw = (stroke, width) => `<g transform="rotate(${turn} 12 12)" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${ROTATE_ARROW}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24">${draw("#ffffff", 4.4)}${draw("#111111", 1.9)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 9 9, crosshair`;
});
// the pointer for a control at x, y (−0.5…0.5) on an object, facing out from it
function rotateCursor(eventData, control, object) {
  if (object.lockRotation) return "not-allowed";
  const deg = (Math.atan2(control.y, control.x) * 180) / Math.PI + object.getTotalAngle();
  return ROTATE_CURSORS[(((Math.round(deg / 45) % 8) + 8) % 8)];
}
const ROTATE_CURSOR = ROTATE_CURSORS[6]; // facing up, for anything without a direction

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
  cursorStyleHandler: rotateCursor,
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
      control.cursorStyleHandler = rotateCursor;
      control.withConnection = false;
      control.y = 0.5;
      control.offsetY = 30;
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
