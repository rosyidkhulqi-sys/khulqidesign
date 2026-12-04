// A mockup from the person's own photo (a shirt, a wall, a box): the four
// corners they mark become one design area, put on in perspective by the same
// renderer as our PSD kits (lib/mockupRender). "Fabric & paper" also lays the
// photo's light and shade over the design (Multiply), so folds and grain show
// through. Made in the browser and kept in this visit's memory, as a custom
// PSD is; nothing is uploaded. Like a custom PSD it is Pro: free to try, a
// clean download needs Premium.
import { maskToAlpha } from "../../../lib/mockupRender";
import { customKits } from "./renderPlaced";
import { makeCanvas } from "./imageTools";

// the kit's long side, as our kits
const MAX_SIDE = 3000;

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// the photo's light and shade inside the area, brightened so its usual tone
// is white: Multiply then darkens only folds, shadows and grain
function shading(base, box) {
  const [bx, by, bw, bh] = box;
  const c = makeCanvas(bw, bh);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(base, bx, by, bw, bh, 0, 0, bw, bh);
  const data = ctx.getImageData(0, 0, bw, bh);
  const px = data.data;
  const lum = new Uint8ClampedArray(px.length / 4);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    lum[p] = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    hist[lum[p]]++;
  }
  // the 90th percentile tone becomes white
  let seen = 0;
  let white = 255;
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen >= lum.length * 0.9) {
      white = Math.max(1, v);
      break;
    }
  }
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const v = Math.min(255, Math.round((lum[p] * 255) / white));
    px[i] = v;
    px[i + 1] = v;
    px[i + 2] = v;
    px[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// a quiet stand-in design until the person's own goes on
function sample([w, h]) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#e5233a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${Math.round(Math.min(w, h) / 6)}px DM Sans, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Your design", w / 2, h / 2);
  return c;
}

/**
 * photo: an image or canvas; quad: its 4 corners in the photo's pixels, top
 * left, top right, bottom right, bottom left; look: "flat" | "fabric".
 * Returns the mockup ({ code, title, premium, custom }) for the Studio.
 */
export function openPhotoMockup(photo, quad, { look = "flat", title = "My photo" } = {}) {
  const k = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
  const W = Math.round(photo.width * k);
  const H = Math.round(photo.height * k);
  const base = makeCanvas(W, H);
  base.getContext("2d").drawImage(photo, 0, 0, W, H);
  const q = quad.map(([x, y]) => [x * k, y * k]);

  // the design's own size: the area's mean width and height
  const cw = Math.max(16, Math.round((dist(q[0], q[1]) + dist(q[3], q[2])) / 2));
  const ch = Math.max(16, Math.round((dist(q[0], q[3]) + dist(q[1], q[2])) / 2));
  const xs = q.map((p) => p[0]);
  const ys = q.map((p) => p[1]);
  const bx = Math.max(0, Math.floor(Math.min(...xs)));
  const by = Math.max(0, Math.floor(Math.min(...ys)));
  const bw = Math.max(1, Math.min(W, Math.ceil(Math.max(...xs))) - bx);
  const bh = Math.max(1, Math.min(H, Math.ceil(Math.max(...ys))) - by);
  const box = [bx, by, bw, bh];

  // the area as a white shape on black, in the box's pixels
  const mask = makeCanvas(bw, bh);
  const mctx = mask.getContext("2d");
  mctx.fillStyle = "#000";
  mctx.fillRect(0, 0, bw, bh);
  mctx.fillStyle = "#fff";
  mctx.beginPath();
  q.forEach(([x, y], i) => (i ? mctx.lineTo(x - bx, y - by) : mctx.moveTo(x - bx, y - by)));
  mctx.closePath();
  mctx.fill();

  const fabric = look === "fabric";
  const kit = {
    v: 1,
    size: [W, H],
    base: "base.jpg",
    designs: [{ name: "Design", content: [cw, ch] }],
    slots: [{
      design: 0,
      bounds: [0, 0, cw, ch],
      // a flat 4x4 Bezier mesh: no bend, the quad gives the perspective
      mesh: Array.from({ length: 16 }, (_, n) => [((n % 4) / 3) * cw, (Math.floor(n / 4) / 3) * ch]),
      quad: q.flat(),
      box,
      blend: "normal",
      opacity: 1,
      mask: "s0-mask.png",
      clips: fabric ? [{ file: "s0-c0.png", blend: "multiply", opacity: 1, name: "Fabric & paper" }] : [],
    }],
    occluders: null,
  };
  const images = {
    base,
    masks: [maskToAlpha(mask, makeCanvas)],
    clips: [fabric ? [shading(base, box)] : []],
    samples: [sample([cw, ch])],
    occluders: null,
  };

  const code = `PHOTO-${Date.now().toString(36)}`;
  customKits.set(code, Promise.resolve({ kit, images }));
  return { code, title, premium: true, custom: true };
}
