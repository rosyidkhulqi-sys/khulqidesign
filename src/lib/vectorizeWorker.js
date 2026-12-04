// Traces a picture into an SVG off the main thread (imagetracerjs, public
// domain), so the page stays responsive on a big picture.
import ImageTracer from "imagetracerjs";

const INK = { r: 0, g: 0, b: 0, a: 255 };
const PAPER = { r: 255, g: 255, b: 255, a: 255 };

// a box blur of a tone map, `passes` times each way (3 is close to a Gaussian)
function blur(src, w, h, radius, passes) {
  if (radius < 1) return src;
  let a = src;
  const size = radius * 2 + 1;
  for (let t = 0; t < passes; t++) {
    for (const horizontal of [true, false]) {
      const out = new Float32Array(w * h);
      const len = horizontal ? w : h;
      const lines = horizontal ? h : w;
      for (let l = 0; l < lines; l++) {
        const at = (k) => (horizontal ? l * w + k : k * w + l);
        let acc = 0;
        for (let k = -radius; k <= radius; k++) acc += a[at(Math.min(len - 1, Math.max(0, k)))];
        for (let k = 0; k < len; k++) {
          out[at(k)] = acc / size;
          acc += a[at(Math.min(len - 1, k + radius + 1))] - a[at(Math.max(0, k - radius))];
        }
      }
      a = out;
    }
  }
  return a;
}

// the ink pixels' groups smaller than minArea are cleared (paper specks, dust)
function despeckle(ink, w, h, minArea) {
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const group = new Int32Array(w * h);
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start] || seen[start]) continue;
    let top = 0;
    let size = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const p = stack[--top];
      group[size++] = p;
      const x = p % w;
      const y = (p - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (ink[q] && !seen[q]) {
            seen[q] = 1;
            stack[top++] = q;
          }
        }
      }
    }
    if (size < minArea) for (let i = 0; i < size; i++) ink[group[i]] = 0;
  }
}

// Line art, as Illustrator's Image Trace does it, from a scan or a phone
// photo: the paper's own light is evened out (a shadow or a cream page is not
// ink), a darker tone than `cut` (of white) counts as ink, the strokes' edges
// are rounded so the traced lines flow instead of stepping, and specks go
function inked(imageData, { cut, soften, speck }) {
  const { width: w, height: h, data } = imageData;
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0, p = 0; p < n; i += 4, p++) {
    const a = data[i + 3] / 255; // see-through counts as paper
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = lum * a + 255 * (1 - a);
  }
  // the paper: the brightest tone nearby (ink lifted out), widely blurred
  const r = Math.max(4, Math.round(Math.max(w, h) / 60));
  const step = Math.max(1, Math.round(r / 2));
  const bright = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let max = 0;
      for (let dy = -r; dy <= r; dy += step) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx += step) {
          const v = gray[yy * w + Math.min(w - 1, Math.max(0, x + dx))];
          if (v > max) max = v;
        }
      }
      bright[y * w + x] = max;
    }
  }
  const paper = blur(bright, w, h, r, 2);
  const even = new Float32Array(n);
  for (let p = 0; p < n; p++) even[p] = Math.min(255, (255 * gray[p]) / Math.max(1, paper[p]));
  // ink: darker than `cut`, the darkest neighbour weighted in so a faint
  // pencil line stays one line instead of dashes
  const ink = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let min = 255;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const v = even[yy * w + Math.min(w - 1, Math.max(0, x + dx))];
          sum += v;
          if (v < min) min = v;
        }
      }
      const p = y * w + x;
      ink[p] = 0.5 * even[p] + 0.3 * (sum / 9) + 0.2 * min < cut ? 1 : 0;
    }
  }
  // smoother edges: a stroke's ragged edge (a pen on paper, a phone photo) is
  // blurred and cut at half, so it rounds off; a truly thin line (a pencil
  // line, hatching), little ink around it, is kept as it is
  if (soften > 0) {
    const mask = Float32Array.from(ink);
    const near = blur(mask, w, h, soften, 2);
    const around = blur(mask, w, h, soften * 2, 2);
    for (let p = 0; p < n; p++) ink[p] = near[p] >= 0.5 || (ink[p] && around[p] < 0.25) ? 1 : 0;
  }
  despeckle(ink, w, h, speck);
  const out = new ImageData(w, h);
  const px = out.data;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    px[i] = px[i + 1] = px[i + 2] = ink[p] ? 0 : 255;
    px[i + 3] = 255;
  }
  return out;
}

// Smooth, as Illustrator's Smooth: the traced outlines (before curves are
// fitted) are evened out, so a hand's wobble and a pixel's step become one
// clean bend. `reach`: how far along the outline (in points, about px) a
// bump is evened against, so a wider reach takes out longer wobbles. Taubin's
// way: a pass toward the neighbours, then one back a touch further, so a line
// doesn't shrink or thin as plain averaging does
function smoothed(paths, reach) {
  if (!reach) return paths;
  const step = (pts, d, f) => pts.map((p, i) => {
    const a = pts[(i - d + pts.length) % pts.length];
    const b = pts[(i + d) % pts.length];
    return { x: p.x + f * ((a.x + b.x) / 2 - p.x), y: p.y + f * ((a.y + b.y) / 2 - p.y) };
  });
  return paths.map((path) => {
    const n = path.points.length;
    const d = Math.min(reach, Math.floor(n / 6)); // a small shape, gently
    if (d < 1) return path;
    let pts = path.points;
    for (let r = 0; r < 4; r++) pts = step(step(pts, d, 0.5), d, -0.53);
    const points = pts.map((p, i) => {
      const q = pts[(i + 1) % n];
      return { x: p.x, y: p.y, linesegment: ImageTracer.getdirection(p.x, p.y, q.x, q.y) };
    });
    return { ...path, points };
  });
}

// imagetracer's own steps, with Smooth between finding the outlines and
// fitting the curves
function tracedata(imageData, options) {
  const o = ImageTracer.checkoptions(options);
  const ii = ImageTracer.colorquantization(imageData, o);
  const layers = ii.palette.map((_, c) => ImageTracer.batchtracepaths(
    smoothed(ImageTracer.internodes(ImageTracer.pathscan(ImageTracer.layeringstep(ii, c), o.pathomit), o), o.smooth || 0),
    o.ltres,
    o.qtres,
  ));
  return { layers, palette: ii.palette, width: ii.array[0].length - 2, height: ii.array.length - 2 };
}

function trace(imageData, options) {
  if (!options.lineArt) return ImageTracer.getsvgstring(tracedata(imageData, options), options);
  const { lineArt, ...rest } = options;
  const data = tracedata(inked(imageData, lineArt), {
    ...rest,
    rightangleenhance: false, // curves flow; no forced square corners
    pal: [INK, PAPER],
    colorquantcycles: 1,
    blurradius: 0,
  });
  // only the ink is kept: the paper becomes transparent
  data.layers[1] = [];
  return ImageTracer.getsvgstring(data, rest);
}

self.onmessage = ({ data: { id, imageData, options } }) => {
  try {
    self.postMessage({ id, svg: trace(imageData, options) });
  } catch (e) {
    self.postMessage({ id, error: e.message || "The picture couldn't be traced." });
  }
};
