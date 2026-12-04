// AI tools that run in the visitor's browser, so they cost nothing per use:
// no tokens, no GPU server. The models are open (commercial use allowed) and
// served from our CDN; the browser keeps them after the first download.
//
//   Remove background  Silueta, a U²-Net (Apache-2.0), 44 MB
//   Upscale 2x / 4x    Real-ESRGAN general x4v3, the compact model
//                      (BSD-3-Clause), 4.9 MB
//
// The models run in our own worker (aiWorker.js), so the page stays
// responsive while a model works. (onnxruntime's built-in proxy worker can't
// be used: in the production build it loads the whole site into the worker.)
import { PUBLIC_URL } from "./r2";
import { guidedFilter } from "./guidedFilter";

const CACHE = "kd-models-v1";

export const MODELS = {
  cutout: { url: `${PUBLIC_URL}/models/silueta.onnx`, mb: 44 },
  upscale: { url: `${PUBLIC_URL}/models/realesr-general-x4v3.onnx`, mb: 5 },
};

// one worker for every model; each call gets an id so answers find their way back
let worker = null;
let nextId = 0;
const waiting = new Map();
const sessions = {};
const MODEL_NOT_LOADED = "The AI model hasn't been loaded.";

function call(message, transfer = []) {
  if (!worker) {
    worker = new Worker(new URL("./aiWorker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const p = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) {
        if (data.error === MODEL_NOT_LOADED && p?.name) delete sessions[p.name];
        p?.reject(new Error(data.error));
      }
      else p?.resolve(data);
    };
    // the worker itself couldn't start: fail every call and start fresh next time
    worker.onerror = () => {
      for (const p of waiting.values()) p.reject(new Error("The AI tool couldn't start in this browser. Try reloading the page."));
      waiting.clear();
      worker.terminate();
      worker = null;
      for (const name of Object.keys(sessions)) delete sessions[name];
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve, reject, name: message.name });
    worker.postMessage({ ...message, id }, transfer);
  });
}

// the model bytes, from the browser's cache when we have them;
// onProgress(0..1) while downloading
async function modelBytes(url, onProgress) {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      onProgress?.(1);
      return new Uint8Array(await hit.arrayBuffer());
    }
  } catch {
    /* no Cache Storage (private window): download every time */
  }
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("The AI model couldn't be downloaded. Check your internet connection and try again.");
  }
  if (!res.ok) throw new Error(`The AI model couldn't be downloaded (error ${res.status}). Please try again later.`);
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress?.(got / total);
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  try {
    await cache?.put(url, new Response(bytes, { headers: { "Content-Type": "application/octet-stream" } }));
  } catch {
    /* cache full or blocked: fine, it just downloads again next time */
  }
  return bytes;
}

// loads a model into the worker once; resolves run(input, dims) -> { data, dims }
async function session(name, onProgress) {
  if (!sessions[name]) {
    sessions[name] = (async () => {
      const bytes = await modelBytes(MODELS[name].url, onProgress);
      await call({ type: "load", name, bytes }, [bytes.buffer]);
      // the input buffer moves to the worker, so callers make a new one each run
      return async (input, dims, retried = false) => {
        // Keep a small copy so a newly restarted worker can load the model and
        // retry the current tile without making the user restart the operation.
        const retryInput = input.slice();
        try {
          return await call({ type: "run", name, input, dims }, [input.buffer]);
        } catch (error) {
          if (retried || error.message !== MODEL_NOT_LOADED) throw error;
          delete sessions[name];
          const retry = await session(name, onProgress);
          return retry(retryInput, dims, true);
        }
      };
    })();
    // a failed load can be retried
    sessions[name].catch(() => delete sessions[name]);
  }
  return sessions[name];
}

const canvasOf = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

const toBlob = (canvas, type = "image/png", quality) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn't save the image"))), type, quality)
  );

// Fill every pixel with the closest confident background color from the
// model-sized image. The map is only 320 × 320, so this stays inexpensive.
function nearestBackgroundCanvas(pixels, alpha, size) {
  const count = size * size;
  const nearest = new Int32Array(count).fill(-1);
  const queue = new Uint32Array(count);
  let tail = 0;

  for (let i = 0; i < count; i++) {
    if (alpha[i] <= 8) {
      nearest[i] = i;
      queue[tail++] = i;
    }
  }
  if (!tail) return null;

  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    const x = i % size;
    const y = (i / size) | 0;
    const colorAt = nearest[i];
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= size) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= size) continue;
        const next = ny * size + nx;
        if (nearest[next] !== -1) continue;
        nearest[next] = colorAt;
        queue[tail++] = next;
      }
    }
  }

  const canvas = canvasOf(size, size);
  const context = canvas.getContext("2d");
  const data = context.createImageData(size, size);
  for (let i = 0; i < count; i++) {
    const source = nearest[i] * 4;
    const target = i * 4;
    data.data[target] = pixels[source];
    data.data[target + 1] = pixels[source + 1];
    data.data[target + 2] = pixels[source + 2];
    data.data[target + 3] = 255;
  }
  context.putImageData(data, 0, 0);
  return canvas;
}

const clampByte = (value) => Math.max(0, Math.min(255, value));

// big photos are scaled down first, so the browser doesn't run out of memory
async function bitmapOf(file, maxSide) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) return bitmap;
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const c = canvasOf(w, h);
  c.getContext("2d").drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return createImageBitmap(c);
}

// ------------------------------------------------------- remove background

// A logo or graphic on a plain background (the whole border one color, like
// cream or white) is cut by color instead of by the model: sharper edges than
// the model's 320 px map, and no model download. Only the background that
// touches the border goes (see borderReach); background-colored areas inside
// the subject stay. Returns the background color, or null for a photo.
function flatBackgroundOf(bitmap) {
  const side = 256;
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(8, Math.round(bitmap.width * scale));
  const h = Math.max(8, Math.round(bitmap.height * scale));
  const ctx = canvasOf(w, h).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const border = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 1 && x < w - 2 && y > 1 && y < h - 2) continue;
      const i = (y * w + x) * 4;
      if (data[i + 3] < 250) return null; // already transparent: leave it to the model
      border.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  const median = (c) => border.map((p) => p[c]).sort((a, b) => a - b)[border.length >> 1];
  const bg = [median(0), median(1), median(2)];
  const close = border.filter((p) => Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) < 24).length;
  return close / border.length >= 0.92 ? bg : null;
}

// A logo or flat vector, not a shaded illustration or photo: a few flat
// colors make up nearly all of it (sixteen color cells, each 8 levels a
// channel wide, cover 95%; a logo scores ~0.99, a shaded illustration ~0.7)
function flatGraphic(bitmap) {
  const side = 256;
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(8, Math.round(bitmap.width * scale));
  const h = Math.max(8, Math.round(bitmap.height * scale));
  const ctx = canvasOf(w, h).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const cells = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    cells.set(key, (cells.get(key) || 0) + 1);
  }
  const top = [...cells.values()].sort((a, b) => b - a).slice(0, 16).reduce((a, b) => a + b, 0);
  return top / (w * h) >= 0.95;
}

// alpha from the distance to the background color: up to NEAR it's background,
// from FAR it's subject, a soft edge in between. NEAR is wide enough for the
// slight shading and pale strips AI pictures often have along their edges
// (232-240 on a 254 white), which otherwise stay as an invisible frame and
// stop the cut being cropped to the subject.
const KEY_NEAR = 36;
const KEY_FAR = 64;
// a pixel counts toward the subject's crop from this alpha: fainter haze
// (a model's soft map, a last trace of background) doesn't widen the crop
const VISIBLE = 24;
// the map of background reached from the border is worked out at this size
const REACH_SIDE = 2048;
// Defringe: an AI picture's edge is a soft mix of subject and background
// several pixels wide. Measured against a fixed FAR, a half-white green edge
// pixel counts as solid and stays as a white line on a dark or colored
// background. So on the edge (EDGE_BAND map pixels past the background) a
// pixel's alpha is measured against the most solid subject color within
// EDGE_RADIUS pixels: half way to that color is half transparent, and its color
// is taken back to the subject's. Pixels further than EDGE_MAX from the
// background are solid anyway and skip the search.
const EDGE_BAND = 3;
const EDGE_RADIUS = 4;
const EDGE_MAX = 200;

// a mask grown by one pixel (4 neighbours)
function grow(mask, rw, rh) {
  const out = new Uint8Array(mask);
  for (let p = 0; p < rw * rh; p++) {
    if (!mask[p]) continue;
    const x = p % rw;
    if (x > 0) out[p - 1] = 1;
    if (x < rw - 1) out[p + 1] = 1;
    if (p >= rw) out[p - rw] = 1;
    if (p < rw * (rh - 1)) out[p + rw] = 1;
  }
  return out;
}

// Which background touches the border, as remove.bg and Photoshop's
// Contiguous wand see it: a fill from the edge through background-colored
// pixels only, so an outline stops it and the white of a highlight, a
// trophy's plaque or a logo's counter inside the subject stays. Grown by one
// pixel so the subject's soft edge is still cleaned. Returns { reach, band,
// rw, rh }: band is the reach grown a few pixels more, the subject's edge.
function borderReach(bitmap, bg) {
  const scale = Math.min(1, REACH_SIDE / Math.max(bitmap.width, bitmap.height));
  const rw = Math.max(1, Math.round(bitmap.width * scale));
  const rh = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvasOf(rw, rh).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, rw, rh);
  const { data } = ctx.getImageData(0, 0, rw, rh);
  const isBg = (p) => Math.hypot(data[p * 4] - bg[0], data[p * 4 + 1] - bg[1], data[p * 4 + 2] - bg[2]) < KEY_NEAR;
  const seen = new Uint8Array(rw * rh);
  const stack = [];
  const push = (p) => {
    if (!seen[p] && isBg(p)) {
      seen[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < rw; x++) {
    push(x);
    push((rh - 1) * rw + x);
  }
  for (let y = 0; y < rh; y++) {
    push(y * rw);
    push(y * rw + rw - 1);
  }
  while (stack.length) {
    const p = stack.pop();
    const x = p % rw;
    if (x > 0) push(p - 1);
    if (x < rw - 1) push(p + 1);
    if (p >= rw) push(p - rw);
    if (p < rw * (rh - 1)) push(p + rw);
  }
  const reach = grow(seen, rw, rh);
  // the subject's soft edge, a few pixels deep: there the edge is defringed
  let band = reach;
  for (let i = 0; i < EDGE_BAND; i++) band = grow(band, rw, rh);
  return { reach, band, rw, rh };
}

// clearEnclosed: also clear background-colored areas inside the subject (the
// counter of an O in a logo), as the Magic Wand without Contiguous does
async function keyOutBackground(bitmap, bg, onStep, cropToSubject, clearEnclosed) {
  const { width: w, height: h } = bitmap;
  const full = canvasOf(w, h);
  const output = full.getContext("2d", { willReadFrequently: true });
  output.drawImage(bitmap, 0, 0);
  const { reach, band, rw, rh } = clearEnclosed ? { reach: null, band: null, rw: 1, rh: 1 } : borderReach(bitmap, bg);
  bitmap.close();
  // the picture as it was, for looking at an edge pixel's neighbours
  const src = output.getImageData(0, 0, w, h).data;
  const distOf = (p) => Math.hypot(src[p * 4] - bg[0], src[p * 4 + 1] - bg[1], src[p * 4 + 2] - bg[2]);
  // the most solid subject color near (x, y): every other pixel of a square
  const solidNear = (x, y) => {
    let most = KEY_FAR;
    for (let dy = -EDGE_RADIUS; dy <= EDGE_RADIUS; dy += 2) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -EDGE_RADIUS; dx <= EDGE_RADIUS; dx += 2) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const dd = distOf(yy * w + xx);
        if (dd > most) most = dd;
      }
    }
    return most;
  };
  // pixels of background color left inside the subject: when there are some,
  // the page offers to clear them too
  let enclosed = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  const strip = 64;
  for (let y = 0; y < h; y += strip) {
    const rows = Math.min(strip, h - y);
    const img = output.getImageData(0, y, w, rows);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const pixel = i >> 2;
      const rx = (((pixel % w) * rw) / w) | 0;
      const ry = (((y + ((pixel / w) | 0)) * rh) / h) | 0;
      const x = pixel % w;
      const py = y + ((pixel / w) | 0);
      const cell = ry * rw + rx;
      const dist = Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);
      // the subject itself, or background color enclosed by it (a highlight,
      // a plaque): left as it is
      const kept = reach && (dist < KEY_NEAR ? !reach[cell] : !band[cell]);
      if (kept) {
        if (dist < KEY_NEAR) enclosed += 1;
        if (cropToSubject && d[i + 3] > VISIBLE) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, py);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, py);
        }
        continue;
      }
      const far = dist >= KEY_NEAR && dist < EDGE_MAX ? solidNear(x, py) : KEY_FAR;
      const a = Math.max(0, Math.min(1, (dist - KEY_NEAR) / (far - KEY_NEAR)));
      // an edge pixel mixes subject and background: take the background out
      if (a > 0 && a < 1) {
        for (let c = 0; c < 3; c++) d[i + c] = clampByte((d[i + c] - (1 - a) * bg[c]) / Math.max(a, 0.08));
      }
      d[i + 3] = Math.round(a * (d[i + 3] / 255) * 255);
      if (cropToSubject && d[i + 3] > VISIBLE) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, py);
      }
    }
    output.putImageData(img, 0, y);
    onStep?.("Cleaning image edges", (y + rows) / h);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  onStep?.("Done", 1);
  // more than a speck (0.05% of the picture) counts
  const enclosedAreas = enclosed > w * h * 0.0005;
  return finishCutout(full, w, h, cropToSubject, { minX, minY, maxX, maxY }, enclosedAreas);
}

// the cut as a PNG; for the editor, cropped to the subject with its bounds.
// enclosedAreas (flat backgrounds only): background color was kept inside the
// subject; it rides on the result (blob.enclosedAreas, or the object's field)
async function finishCutout(full, w, h, cropToSubject, { minX, minY, maxX, maxY }, enclosedAreas = false) {
  if (cropToSubject) {
    if (maxX < minX || maxY < minY) {
      throw new Error("No visible subject was found. Try another image.");
    }
    const bounds = { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1, sourceWidth: w, sourceHeight: h };
    const cropped = canvasOf(bounds.width, bounds.height);
    cropped.getContext("2d").drawImage(full, minX, minY, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
    return { blob: await toBlob(cropped), bounds, enclosedAreas };
  }
  const blob = await toBlob(full);
  blob.enclosedAreas = enclosedAreas;
  return blob;
}

const SIZE = 320;
// the model's soft edge band (its 0-1 subject share), refined by color on a
// plain background
const EDGE_LOW = 0.08;
const EDGE_HIGH = 0.92;
// from this share the model's call (subject) wins over the color
const EDGE_SUBJECT = 0.5;
// Refine edge on a photo: the model's 320 px map, blown up, is a blurry
// outline that cuts into a plate's rim and leaves a band of table around a
// tortilla. As matting tools do, the map is run through a guided filter at
// up to PHOTO_SIDE px (phones: less, for memory): it snaps to the photo's own
// color edges, then the soft band left is tightened (PHOTO_LOW and below
// clear, PHOTO_HIGH and above solid) so the edge is crisp without stair steps.
const PHOTO_LOW = 0.2;
const PHOTO_HIGH = 0.8;
const photoSide = () =>
  typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 1024 : 1536;

function photoMatte(bitmap, maskCanvas) {
  const k = Math.min(1, photoSide() / Math.max(bitmap.width, bitmap.height));
  const gw = Math.max(1, Math.round(bitmap.width * k));
  const gh = Math.max(1, Math.round(bitmap.height * k));
  const guide = canvasOf(gw, gh).getContext("2d", { willReadFrequently: true });
  guide.drawImage(bitmap, 0, 0, gw, gh);
  const rgba = guide.getImageData(0, 0, gw, gh).data;
  const out = canvasOf(gw, gh);
  const octx = out.getContext("2d", { willReadFrequently: true });
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(maskCanvas, 0, 0, gw, gh);
  const data = octx.getImageData(0, 0, gw, gh);
  const p = new Float32Array(gw * gh);
  for (let i = 0; i < p.length; i++) p[i] = data.data[i * 4 + 3] / 255;
  // the window spans the blown-up map's blur (about 2.5 map pixels)
  const r = Math.max(4, Math.round((Math.max(gw, gh) / SIZE) * 2.5));
  const q = guidedFilter(rgba, p, gw, gh, r, 1e-3);
  for (let i = 0; i < p.length; i++) {
    const t = Math.max(0, Math.min(1, (q[i] - PHOTO_LOW) / (PHOTO_HIGH - PHOTO_LOW)));
    data.data[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  octx.putImageData(data, 0, 0);
  return out;
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// onStep(label, 0..1). Resolves a PNG with a transparent background. When
// cropToSubject is set, also returns the visible subject bounds for the editor.
// options may be null: the AI page passes its (empty) tool option along
export async function removeBackground(file, onStep, options) {
  const cropToSubject = options?.cropToSubject ?? false;
  const clearEnclosed = options?.clearEnclosed ?? false;
  const bitmap = await bitmapOf(file, 4096);
  const { width: w, height: h } = bitmap;

  // a logo or graphic on a plain background: cut by color, no model needed.
  // "Clear enclosed areas too" hands it to the AI model instead, as
  // Photoshop's Remove Background does: it knows the subject's shape, so the
  // gap between legs goes and skin near the background's color stays (by
  // color alone the two can't be told apart)
  const flat = flatBackgroundOf(bitmap);
  // a logo or flat vector clears its enclosed areas by color too (the
  // counter of an O): it has no shaded skin or cloth to lose
  if (flat && (!clearEnclosed || flatGraphic(bitmap))) {
    onStep?.("Finding the subject", 0);
    return keyOutBackground(bitmap, flat, onStep, cropToSubject, clearEnclosed);
  }

  onStep?.("Loading the AI model", 0);
  const run = await session("cutout", (p) => onStep?.("Loading the AI model", p));
  onStep?.("Finding the subject", 0);

  // the model sees a 320 x 320 copy, normalized as it was trained
  const small = canvasOf(SIZE, SIZE).getContext("2d", { willReadFrequently: true });
  small.drawImage(bitmap, 0, 0, SIZE, SIZE);
  const px = small.getImageData(0, 0, SIZE, SIZE).data;
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  }
  const { data: mask } = await run(input, [1, 3, SIZE, SIZE]);

  // Normalize the model mask and keep the 320px alpha values for estimating
  // background colors along the subject edge.
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of mask) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const alpha = new Uint8ClampedArray(SIZE * SIZE);
  const maskCanvas = canvasOf(SIZE, SIZE);
  const mctx = maskCanvas.getContext("2d");
  const mdata = mctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const a = Math.round(Math.max(0, Math.min(1, (mask[i] - lo) / (hi - lo || 1))) * 255);
    alpha[i] = a;
    mdata.data[i * 4 + 3] = a;
  }
  mctx.putImageData(mdata, 0, 0);
  // a photo (no plain background to refine by): the map follows the photo's
  // own edges (see photoMatte)
  const matteCanvas = flat ? maskCanvas : photoMatte(bitmap, maskCanvas);

  const background = nearestBackgroundCanvas(px, alpha, SIZE);
  const full = canvasOf(w, h);
  const output = full.getContext("2d", { willReadFrequently: true });
  const stripHeight = 64;
  const sourceStrip = canvasOf(w, stripHeight);
  const sourceStripContext = sourceStrip.getContext("2d", { willReadFrequently: true });
  const maskStrip = canvasOf(w, stripHeight);
  const maskStripContext = maskStrip.getContext("2d", { willReadFrequently: true });
  maskStripContext.imageSmoothingEnabled = true;
  maskStripContext.imageSmoothingQuality = "high";
  const backgroundStrip = background ? canvasOf(w, stripHeight) : null;
  const backgroundStripContext = backgroundStrip?.getContext("2d", { willReadFrequently: true });
  if (backgroundStripContext) {
    backgroundStripContext.imageSmoothingEnabled = true;
    backgroundStripContext.imageSmoothingQuality = "high";
  }
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += stripHeight) {
    const rows = Math.min(stripHeight, h - y);
    sourceStripContext.clearRect(0, 0, w, stripHeight);
    sourceStripContext.drawImage(bitmap, 0, y, w, rows, 0, 0, w, rows);
    maskStripContext.clearRect(0, 0, w, stripHeight);
    maskStripContext.drawImage(matteCanvas, 0, 0, matteCanvas.width, matteCanvas.height, 0, -y, w, h);
    if (backgroundStripContext) {
      backgroundStripContext.clearRect(0, 0, w, stripHeight);
      backgroundStripContext.drawImage(background, 0, 0, SIZE, SIZE, 0, -y, w, h);
    }

    const source = sourceStripContext.getImageData(0, 0, w, rows);
    const matte = maskStripContext.getImageData(0, 0, w, rows);
    const bg = backgroundStripContext?.getImageData(0, 0, w, rows);

    for (let i = 0; i < source.data.length; i += 4) {
      const inputAlpha = source.data[i + 3] / 255;
      let maskAlpha = matte.data[i + 3] / 255;
      // Refine edge on a plain background: the model's map is 320 px, so
      // blown up its edge is a soft band several pixels wide. Inside that
      // band the background's known color decides instead, as the color cut
      // does: unlike the background is solid, like it is clear, so hair and
      // outlines come out crisp. Clearly subject or background stays as the
      // model says.
      if (flat && maskAlpha > EDGE_LOW && maskAlpha < EDGE_HIGH) {
        const dist = Math.hypot(source.data[i] - flat[0], source.data[i + 1] - flat[1], source.data[i + 2] - flat[2]);
        // where the model leans to subject it stays solid, so pale cloth near
        // the background's color (a white blouse on cream) isn't eaten; the
        // color only sharpens the band's outer, background side
        // (a narrow gap the model took as subject keeps a little background:
        // skin shaded through the background's very color can't be told from
        // it, and losing cloth or skin is worse)
        const a = maskAlpha >= EDGE_SUBJECT ? 1 : Math.max(0, Math.min(1, (dist - KEY_NEAR) / (KEY_FAR - KEY_NEAR)));
        if (a > 0 && a < 1) {
          for (let c = 0; c < 3; c++) source.data[i + c] = clampByte((source.data[i + c] - (1 - a) * flat[c]) / Math.max(a, 0.08));
        }
        source.data[i + 3] = Math.round(a * inputAlpha * 255);
        if (cropToSubject && source.data[i + 3] > VISIBLE) {
          const pixel = i >> 2;
          minX = Math.min(minX, pixel % w);
          minY = Math.min(minY, y + ((pixel / w) | 0));
          maxX = Math.max(maxX, pixel % w);
          maxY = Math.max(maxY, y + ((pixel / w) | 0));
        }
        continue;
      }
      if (flat) maskAlpha = maskAlpha >= EDGE_HIGH ? 1 : 0;
      const outputAlpha = maskAlpha * inputAlpha;

      // A soft edge pixel is a mix of the foreground and old background.
      // Estimate the clean foreground color so that old background color
      // doesn't remain as a white or colored fringe on transparency.
      if (bg && maskAlpha > 0.03 && maskAlpha < 0.98 && inputAlpha > 0) {
        const strength = Math.min(1, (0.98 - maskAlpha) / 0.62);
        const denominator = Math.max(maskAlpha, 0.08);
        const backgroundWeight = 1 - maskAlpha;
        for (let channel = 0; channel < 3; channel++) {
          const color = source.data[i + channel];
          const clean = clampByte((color - backgroundWeight * bg.data[i + channel]) / denominator);
          source.data[i + channel] = clampByte(color + (clean - color) * strength);
        }
      }
      source.data[i + 3] = Math.round(outputAlpha * 255);
      if (cropToSubject && source.data[i + 3] > VISIBLE) {
        const pixel = i >> 2;
        const x = pixel % w;
        const py = y + ((pixel / w) | 0);
        minX = Math.min(minX, x);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, py);
      }
    }

    output.putImageData(source, 0, y);
    onStep?.("Cleaning image edges", (y + rows) / h);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  bitmap.close();
  onStep?.("Done", 1);
  return finishCutout(full, w, h, cropToSubject, { minX, minY, maxX, maxY });
}

// ---------------------------------------------------------------- upscale

const OVERLAP = 8;
const MODEL_SCALE = 4;
export const UPSCALE_MAX_SIDE = 1024;

// Real-ESRGAN works on overlapping tiles, so no seams show.
// scale 2 or 4; onStep(label, 0..1). Resolves a PNG.
export async function upscale(file, onStep, scale = 2) {
  onStep?.("Loading the AI model", 0);
  const run = await session("upscale", (p) => onStep?.("Loading the AI model", p));

  // Larger tiles reduce worker round trips. The model, overlap context and
  // 4x inference stay the same; evenly spaced starts avoid a tiny final tile.
  const TILE = 192;
  const MODEL_OVERLAP = OVERLAP * 2;
  const bitmap = await bitmapOf(file, UPSCALE_MAX_SIDE);
  const { width: w, height: h } = bitmap;
  // pad small images up to one tile by repeating the edge
  const pw = Math.max(w, TILE);
  const ph = Math.max(h, TILE);
  const src = canvasOf(pw, ph).getContext("2d", { willReadFrequently: true });
  src.drawImage(bitmap, 0, 0);
  if (pw > w) src.drawImage(src.canvas, w - 1, 0, 1, h, w, 0, pw - w, h);
  if (ph > h) src.drawImage(src.canvas, 0, h - 1, pw, 1, 0, h, pw, ph - h);
  const pixels = src.getImageData(0, 0, pw, ph).data;
  const alpha = new Uint8ClampedArray(pw * ph);
  let hasAlpha = false;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = pixels[i * 4 + 3];
    if (alpha[i] < 255) hasAlpha = true;
  }
  bitmap.close();

  const S = MODEL_SCALE;
  const big = canvasOf(w * S, h * S);
  const bctx = big.getContext("2d");
  const step = TILE - MODEL_OVERLAP;
  const starts = (len) => {
    const span = len - TILE;
    if (span <= 0) return [0];
    const intervals = Math.ceil(span / step);
    return [...new Set(Array.from({ length: intervals + 1 }, (_, i) => Math.round((span * i) / intervals)))];
  };
  const xs = starts(pw);
  const ys = starts(ph);
  const total = xs.length * ys.length;
  let done = 0;

  for (let row = 0; row < ys.length; row++) {
    const y = ys[row];
    for (let col = 0; col < xs.length; col++) {
      const x = xs[col];
      // a fresh buffer per tile: the worker takes ownership of the last one
      const input = new Float32Array(3 * TILE * TILE);
      for (let ty = 0; ty < TILE; ty++) {
        for (let tx = 0; tx < TILE; tx++) {
          const si = ((y + ty) * pw + (x + tx)) * 4;
          const di = ty * TILE + tx;
          input[di] = pixels[si] / 255;
          input[TILE * TILE + di] = pixels[si + 1] / 255;
          input[2 * TILE * TILE + di] = pixels[si + 2] / 255;
        }
      }
      const { data: rec } = await run(input, [1, 3, TILE, TILE]);
      const TS = TILE * S;
      const tile = new ImageData(TS, TS);
      for (let i = 0; i < TS * TS; i++) {
        tile.data[i * 4] = Math.max(0, Math.min(255, rec[i] * 255));
        tile.data[i * 4 + 1] = Math.max(0, Math.min(255, rec[TS * TS + i] * 255));
        tile.data[i * 4 + 2] = Math.max(0, Math.min(255, rec[2 * TS * TS + i] * 255));
        tile.data[i * 4 + 3] = 255;
      }
      // Keep the image borders and join tiles halfway through their shared
      // context so seam pixels are never taken from right at a tile edge.
      const left = col === 0 ? 0 : Math.floor((xs[col - 1] + TILE + x) / 2);
      const right = col === xs.length - 1 ? pw : Math.floor((x + TILE + xs[col + 1]) / 2);
      const top = row === 0 ? 0 : Math.floor((ys[row - 1] + TILE + y) / 2);
      const bottom = row === ys.length - 1 ? ph : Math.floor((y + TILE + ys[row + 1]) / 2);
      const cx = left - x;
      const cy = top - y;
      const cw = right - left;
      const ch = bottom - top;
      bctx.putImageData(tile, x * S, y * S, cx * S, cy * S, cw * S, ch * S);
      done++;
      onStep?.("Upscaling", done / total);
    }
  }

  // Real-ESRGAN enhances RGB only. Preserve transparent PNG/WebP input by
  // resizing its alpha mask separately, then applying that mask to the result.
  if (hasAlpha) {
    const mask = canvasOf(pw, ph);
    const maskContext = mask.getContext("2d");
    const maskData = maskContext.createImageData(pw, ph);
    for (let i = 0; i < alpha.length; i++) {
      const at = i * 4;
      maskData.data[at] = 255;
      maskData.data[at + 1] = 255;
      maskData.data[at + 2] = 255;
      maskData.data[at + 3] = alpha[i];
    }
    maskContext.putImageData(maskData, 0, 0);

    const scaledMask = canvasOf(w * S, h * S);
    const scaledMaskContext = scaledMask.getContext("2d");
    scaledMaskContext.imageSmoothingEnabled = true;
    scaledMaskContext.imageSmoothingQuality = "high";
    scaledMaskContext.drawImage(mask, 0, 0, pw * S, ph * S);

    bctx.globalCompositeOperation = "destination-in";
    bctx.drawImage(scaledMask, 0, 0);
    bctx.globalCompositeOperation = "source-over";
  }

  if (scale === MODEL_SCALE) {
    onStep?.("Done", 1);
    return toBlob(big);
  }
  // 2x: the 4x result scaled down smoothly is sharper than a 2x model
  const out = canvasOf(w * scale, h * scale);
  const octx = out.getContext("2d");
  octx.imageSmoothingQuality = "high";
  octx.drawImage(big, 0, 0, out.width, out.height);
  onStep?.("Done", 1);
  return toBlob(out);
}
