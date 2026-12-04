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

// the kit's long side, as our kits; on a phone 2000 (sharp enough to share,
// under half the memory, so an older phone's tab doesn't reload)
const maxSide = () =>
  typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 2000 : 3000;

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// a tone at a share of the sorted tones (0.9: brighter than 90% of the area)
const percentile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];

// a box blur of a tone map, three passes each way (close to a Gaussian)
function blurred(src, bw, bh, radius) {
  const n = bw * bh;
  const pass = (from, horizontal) => {
    const out = new Float32Array(n);
    const len = horizontal ? bw : bh;
    const lines = horizontal ? bh : bw;
    for (let l = 0; l < lines; l++) {
      const at = (k) => (horizontal ? l * bw + k : k * bw + l);
      let acc = 0;
      for (let k = -radius; k <= radius; k++) acc += from[at(Math.min(len - 1, Math.max(0, k)))];
      for (let k = 0; k < len; k++) {
        out[at(k)] = acc / (radius * 2 + 1);
        acc += from[at(Math.min(len - 1, k + radius + 1))] - from[at(Math.max(0, k - radius))];
      }
    }
    return out;
  };
  let lum = src;
  for (let t = 0; t < 3; t++) lum = pass(pass(lum, true), false);
  return lum;
}

// the area's tones (0-255), one per pixel
function tones(base, box) {
  const [bx, by, bw, bh] = box;
  const c = makeCanvas(bw, bh);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(base, bx, by, bw, bh, 0, 0, bw, bh);
  const px = ctx.getImageData(0, 0, bw, bh).data;
  const lum = new Float32Array(bw * bh);
  for (let i = 0, p = 0; p < lum.length; i += 4, p++) lum[p] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return lum;
}

// a gray canvas from a tone map
function grayCanvas(values, bw, bh) {
  const c = makeCanvas(bw, bh);
  const ctx = c.getContext("2d");
  const data = ctx.createImageData(bw, bh);
  const px = data.data;
  for (let i = 0, p = 0; p < values.length; i += 4, p++) {
    const v = Math.min(255, Math.max(0, Math.round(values[p])));
    px[i] = v;
    px[i + 1] = v;
    px[i + 2] = v;
    px[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// The highlights, as a pro lays them in Photoshop (Screen): only where the
// fabric is lighter than around it (the tops of folds, the sheen), so a dark
// or saturated design still catches the light
function highlights(base, box) {
  const [, , bw, bh] = box;
  const lum = tones(base, box);
  const soft = blurred(lum, bw, bh, Math.max(3, Math.round(Math.max(bw, bh) / 30)));
  const lift = new Float32Array(lum.length);
  for (let p = 0; p < lum.length; p++) lift[p] = Math.max(0, lum[p] - soft[p]);
  // stretched so the brightest 2% light up to about a quarter of white
  const top = Math.max(0.5, percentile(Float32Array.from(lift).sort(), 0.98));
  const gain = Math.min(30, 64 / top);
  for (let p = 0; p < lift.length; p++) lift[p] = Math.min(110, lift[p] * gain);
  return grayCanvas(lift, bw, bh);
}

// The photo's light and shade inside the area, for Multiply, stretched to the
// area's own range as a pro does with Levels: its usual tone becomes white and
// its darker folds a clear shade, so the soft folds of a white hoodie show on
// a strong red as plainly as the deep ones of a dark shirt
function shading(base, box) {
  const [, , bw, bh] = box;
  const lum = tones(base, box);
  const sorted = Float32Array.from(lum).sort();
  const white = Math.max(1, percentile(sorted, 0.85));
  const dark = percentile(sorted, 0.08);
  // the 8th percentile lands near 70% (no deeper than the photo itself goes)
  const depth = Math.max(1e-3, (white - dark) / white);
  const gain = Math.min(8, Math.max(1, 0.3 / depth));
  const out = new Float32Array(lum.length);
  for (let p = 0; p < lum.length; p++) {
    const shade = Math.max(0, 1 - gain * Math.max(0, (white - lum[p]) / white));
    out[p] = 255 * shade;
  }
  return grayCanvas(out, bw, bh);
}

// The displacement map: the area's tones, blurred (folds, not grain) and
// centered on mid gray, as a displacement map is made for Photoshop
function displacement(base, box) {
  const [, , bw, bh] = box;
  const n = bw * bh;
  const raw = tones(base, box);
  let sum = 0;
  for (let p = 0; p < n; p++) sum += raw[p];
  const lum = blurred(raw, bw, bh, Math.max(2, Math.round(Math.max(bw, bh) / 160)));
  // stretched to the area's own contrast, so soft folds count as much as
  // deep ones (a white hoodie bends a design as a dark one does)
  const mean = sum / n;
  let dev = 0;
  for (let p = 0; p < n; p++) dev += (lum[p] - mean) ** 2;
  const std = Math.max(2, Math.sqrt(dev / n));
  const out = new Float32Array(n);
  for (let p = 0; p < n; p++) out[p] = 128 + ((lum[p] - mean) / std) * 48;
  return grayCanvas(out, bw, bh);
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

// a point on a cubic Bezier through 4 control points
const cubic = (p, t) => {
  const s = 1 - t;
  const w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return [0, 1].map((a) => w[0] * p[0][a] + w[1] * p[1][a] + w[2] * p[2][a] + w[3] * p[3][a]);
};

// the outline of a warped area: its four Bezier edges, sampled
export function meshOutline(mesh, steps = 24) {
  const edges = [
    [mesh[0], mesh[1], mesh[2], mesh[3]],
    [mesh[3], mesh[7], mesh[11], mesh[15]],
    [mesh[15], mesh[14], mesh[13], mesh[12]],
    [mesh[12], mesh[8], mesh[4], mesh[0]],
  ];
  return edges.flatMap((e) => Array.from({ length: steps }, (_, i) => cubic(e, i / steps)));
}

/**
 * photo: an image or canvas; quad: its 4 corners in the photo's pixels, top
 * left, top right, bottom right, bottom left; look: "flat" | "fabric";
 * mesh: optional, a Warp, as Photoshop's: 16 Bezier control points (4 rows
 * of 4, top left first) in the photo's pixels, its corners the quad's.
 * Returns the mockup ({ code, title, premium, custom }) for the Studio.
 */
export function openPhotoMockup(photo, quad, { look = "flat", title = "My photo", mesh = null } = {}) {
  const k = Math.min(1, maxSide() / Math.max(photo.width, photo.height));
  const W = Math.round(photo.width * k);
  const H = Math.round(photo.height * k);
  const base = makeCanvas(W, H);
  base.getContext("2d").drawImage(photo, 0, 0, W, H);
  const q = quad.map(([x, y]) => [x * k, y * k]);
  const m = mesh?.map(([x, y]) => [x * k, y * k]) ?? null;

  // the design's own size: the area's mean width and height
  const cw = Math.max(16, Math.round((dist(q[0], q[1]) + dist(q[3], q[2])) / 2));
  const ch = Math.max(16, Math.round((dist(q[0], q[3]) + dist(q[1], q[2])) / 2));
  // a Bezier area lies inside its control points, so they bound it
  const outline = m ? meshOutline(m) : q;
  const all = m ?? q;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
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
  outline.forEach(([x, y], i) => (i ? mctx.lineTo(x - bx, y - by) : mctx.moveTo(x - bx, y - by)));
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
      ...(m
        ? {
          // a Warp: the mesh is in the kit's own pixels, so its map is plain
          bounds: [0, 0, W, H],
          mesh: m,
          quad: [0, 0, W, 0, W, H, 0, H],
        }
        : {
          // a flat 4x4 Bezier mesh: no bend, the quad gives the perspective
          bounds: [0, 0, cw, ch],
          mesh: Array.from({ length: 16 }, (_, n) => [((n % 4) / 3) * cw, (Math.floor(n / 4) / 3) * ch]),
          quad: q.flat(),
        }),
      box,
      blend: "normal",
      opacity: 1,
      mask: "s0-mask.png",
      clips: fabric
        ? [
          { file: "s0-c0.png", blend: "multiply", opacity: 1, name: "Shading" },
          { file: "s0-c1.png", blend: "screen", opacity: 1, name: "Highlights" },
        ]
        : [],
      // fabric bends the design along its folds (largest shift in px)
      displace: fabric ? Math.max(6, Math.round(Math.max(bw, bh) / 45)) : 0,
    }],
    occluders: null,
  };
  const images = {
    base,
    masks: [maskToAlpha(mask, makeCanvas)],
    clips: [fabric ? [shading(base, box), highlights(base, box)] : []],
    samples: [sample([cw, ch])],
    occluders: null,
    displace: [fabric ? displacement(base, box) : null],
  };

  const code = `PHOTO-${Date.now().toString(36)}`;
  customKits.set(code, Promise.resolve({ kit, images }));
  return { code, title, premium: true, custom: true };
}
