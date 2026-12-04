// Picture → SVG on this device: the picture is drawn at most SIDE px on its
// long side and traced in a worker into flat color shapes (no outlines), with
// a viewBox so the result scales. Colors: how many flat colors; detail:
// "smooth" (fewer, rounder shapes), "balanced" or "fine" (small parts kept).
const SIDE = 1000;

const DETAIL = {
  smooth: { ltres: 2, qtres: 2, pathomit: 16, blurradius: 2, blurdelta: 20 },
  balanced: { ltres: 1, qtres: 1, pathomit: 8, blurradius: 0 },
  fine: { ltres: 0.5, qtres: 0.5, pathomit: 2, blurradius: 0 },
};

let worker = null;
let next = 0;

export async function pictureData(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return ctx.getImageData(0, 0, w, h);
}

export function vectorize(imageData, { colors = 8, detail = "balanced" } = {}) {
  worker ??= new Worker(new URL("./vectorizeWorker.js", import.meta.url), { type: "module" });
  const id = ++next;
  const options = {
    ...DETAIL[detail],
    numberofcolors: colors,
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
