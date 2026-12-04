// Traces a picture into an SVG off the main thread (imagetracerjs, public
// domain), so the page stays responsive on a big picture.
import ImageTracer from "imagetracerjs";

const INK = { r: 0, g: 0, b: 0, a: 255 };
const PAPER = { r: 255, g: 255, b: 255, a: 255 };

// Line art, as Illustrator's Image Trace does it: the picture becomes pure
// black on white (a light blur first, so a faint pencil line stays one line
// instead of dashes); a darker tone than `cut` counts as ink
function inked(imageData, cut) {
  const { width: w, height: h, data } = imageData;
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0, p = 0; p < n; i += 4, p++) {
    const a = data[i + 3] / 255; // see-through counts as paper
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = lum * a + 255 * (1 - a);
  }
  // a 3x3 blur, darkest neighbour weighted in, so thin lines join up
  const out = new ImageData(w, h);
  const px = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let min = 255;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const v = gray[yy * w + Math.min(w - 1, Math.max(0, x + dx))];
          sum += v;
          count++;
          if (v < min) min = v;
        }
      }
      const tone = 0.5 * gray[y * w + x] + 0.3 * (sum / count) + 0.2 * min;
      const ink = tone < cut;
      const i = (y * w + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = ink ? 0 : 255;
      px[i + 3] = 255;
    }
  }
  return out;
}

function trace(imageData, options) {
  if (!options.lineArt) return ImageTracer.imagedataToSVG(imageData, options);
  const { lineArt, ...rest } = options;
  const data = ImageTracer.imagedataToTracedata(inked(imageData, lineArt.cut), {
    ...rest,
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
