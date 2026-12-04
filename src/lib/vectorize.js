// Picture → SVG on this device: the picture is drawn at most SIDE px on its
// long side and traced in a worker into flat color shapes (no outlines), with
// a viewBox so the result scales. Colors: how many flat colors; detail:
// "smooth" (fewer, rounder shapes), "balanced" or "fine" (small parts kept).
// Colors "line": line art, black lines on a transparent background, traced
// from a larger picture so fine pencil lines survive; weight: "light",
// "regular" or "bold" (how faint a line still counts).
const SIDE = 1000;
const LINE_SIDE = 1800;

// the tone below which a pixel is ink (0 black, 255 white)
const CUT = { light: 150, regular: 185, bold: 215 };

// detail: how small a part is kept, and a blur before tracing
const DETAIL = {
  smooth: { pathomit: 16, blurradius: 2, blurdelta: 20 },
  balanced: { pathomit: 8, blurradius: 0 },
  fine: { pathomit: 2, blurradius: 0 },
};

// Simplify (0-100), as Illustrator's Simplify: how far a curve may stray from
// the traced edge, 0.5px (every point, jagged) to 4px (few points, smooth);
// more strays shapes (a circle goes lumpy at 8). 33 is 1px, the old Balanced.
export const SIMPLIFY_DEFAULT = 33;
const tolerance = (simplify) => Math.round(0.5 * 8 ** (simplify / 100) * 100) / 100;

// the anchor points of a traced SVG (its line and curve segments)
export const pointsOf = (svg) => (svg.match(/[LQ] /g) || []).length;

let worker = null;
let next = 0;

// the picture's pixels for color tracing and, larger, for line art
export async function pictureData(file) {
  const bitmap = await createImageBitmap(file);
  const color = pixelsOf(bitmap, SIDE);
  const line = pixelsOf(bitmap, LINE_SIDE);
  bitmap.close();
  return { color, line };
}

function pixelsOf(bitmap, side) {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export function vectorize(pixels, { colors = 8, detail = "balanced", weight = "regular", simplify = SIMPLIFY_DEFAULT } = {}) {
  const line = colors === "line";
  const imageData = line ? pixels.line : pixels.color;
  worker ??= new Worker(new URL("./vectorizeWorker.js", import.meta.url), { type: "module" });
  const id = ++next;
  const options = {
    ...DETAIL[detail],
    ltres: tolerance(simplify),
    qtres: tolerance(simplify),
    numberofcolors: line ? 2 : colors,
    ...(line ? { lineArt: { cut: CUT[weight] } } : {}),
    colorquantcycles: 3,
    mincolorratio: 0,
    strokewidth: 0,
    linefilter: false,
    roundcoords: 1,
    viewbox: true,
    desc: false,
  };
  return new Promise((resolve, reject) => {
    const onMessage = ({ data }) => {
      if (data.id !== id) return;
      worker.removeEventListener("message", onMessage);
      if (data.error) reject(new Error(data.error));
      else resolve(data.svg);
    };
    worker.addEventListener("message", onMessage);
    worker.postMessage({ id, imageData, options });
  });
}
