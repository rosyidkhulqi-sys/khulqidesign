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
// (of the paper, evened out to white): Light leaves out ruled lines and faint
// marks, Bold keeps a faint pencil line
const CUT = { light: 140, regular: 175, bold: 210 };

// line art per detail: how far edges are softened (px) and the smallest group
// of ink kept, as a share of the picture (a speck of dust goes)
const LINE_DETAIL = {
  simple: { soften: 2, speck: 8e-5 },
  balanced: { soften: 1, speck: 3e-5 },
  fine: { soften: 1, speck: 1e-5 },
};

// Smooth (0-100), as Illustrator's Smooth: how far along an outline a wobble
// is evened out, none to 32px (a hand-drawn circle comes out round; a square
// rounds its corners). Simplify only takes points away; Smooth changes shape.
export const SMOOTH_DEFAULT = 20;
const reachOf = (smooth) => Math.round((smooth / 100) * 32);

// detail: how small a part is kept, and a blur before tracing
const DETAIL = {
  simple: { pathomit: 16, blurradius: 2, blurdelta: 20 },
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

export function vectorize(pixels, {
  colors = 8, detail = "balanced", weight = "regular", simplify = SIMPLIFY_DEFAULT, smooth = SMOOTH_DEFAULT,
} = {}) {
  if (!DETAIL[detail]) detail = "balanced"; // a name kept from before
  const line = colors === "line";
  const imageData = line ? pixels.line : pixels.color;
  worker ??= new Worker(new URL("./vectorizeWorker.js", import.meta.url), { type: "module" });
  const id = ++next;
  const options = {
    ...DETAIL[detail],
    smooth: reachOf(smooth),
    ltres: tolerance(simplify),
    qtres: tolerance(simplify),
    numberofcolors: line ? 2 : colors,
    ...(line
      ? {
        lineArt: {
          cut: CUT[weight],
          soften: LINE_DETAIL[detail].soften,
          speck: Math.round(LINE_DETAIL[detail].speck * imageData.width * imageData.height),
        },
      }
      : {}),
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
