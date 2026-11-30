// Builds a mockup kit from a mockup PSD in the browser: the same kit as
// scripts/mockup-kit/kit.py (which it replaces for uploads), read with ag-psd.
// See scripts/mockup-kit/README.md for the PSD rules and the kit's files.
//
// From the PSD: every "Your Design - X" and "Reflection - X" smart object (its
// content size, 4x4 Bezier warp mesh, the quad its bounds map to, blend,
// opacity with its groups', and its mask with its groups' masks), the visible
// Shading / Gloss layers clipped to it, the visible "Occluder" layers, and
// each design's own demo content as its sample. The base is the clean scene
// (the mockup folder's PNG), handed in as a picture.
//
// It needs no browser: the caller hands in makeCanvas(w, h) (in Node also
// ag-psd's initializeCanvas), so the same code is checked in tests.
import { readPsd } from "ag-psd";
import { slotGrid } from "./mockupRender.js";

export const KIT_WIDTH = 2800; // sharp in Create, light to download

// Python's round(): halves go to the even neighbour (so kits match kit.py's)
export function pyRound(v, digits = 0) {
  const f = 10 ** digits;
  const x = v * f;
  const r = Math.round(x);
  const half = Math.abs(x - Math.trunc(x)) === 0.5;
  return (half && r % 2 !== 0 ? r - 1 : r) / f;
}

const DESIGN = "Your Design - ";
const REFLECTION = "Reflection - ";
const unit = (u) => (typeof u === "number" ? u : u?.value ?? 0);

// one slot's geometry from its smart object, in document pixels
function slotOf(layer) {
  const p = layer.placedLayer;
  const W = p.width;
  const H = p.height;
  const quad = [...(p.nonAffineTransform ?? p.transform)];
  const warp = p.warp;
  const b = warp?.bounds;
  const bounds = b ? [unit(b.left), unit(b.top), unit(b.right), unit(b.bottom)] : [0, 0, W, H];
  let mesh;
  const points = warp?.style === "custom" ? warp.customEnvelopeWarp?.meshPoints : null;
  if (points?.length === 16) {
    mesh = points.map((m) => [m.x, m.y]);
  } else {
    const [x0, y0, x1, y1] = bounds;
    mesh = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) mesh.push([x0 + ((x1 - x0) * c) / 3, y0 + ((y1 - y0) * r) / 3]);
  }
  return {
    name: layer.name,
    content: [W, H],
    bounds,
    quad,
    mesh,
    blend: layer.blendMode === "multiply" ? "multiply" : "normal",
    opacity: pyRound(layer.opacity ?? 1, 3),
  };
}

const isPixel = (l) => !l.children && !l.placedLayer && !l.text && !l.adjustment;

// the slots and occluders, in the PSD's order (bottom first, a group before
// what it holds), as kit.py reads them
export function readLayers(psd) {
  const slots = [];
  const occluders = [];
  const walk = (list, parents) => list.forEach((layer, index) => {
    const name = layer.name ?? "";
    if (layer.placedLayer && (name.startsWith(DESIGN) || name.startsWith(REFLECTION))) {
      const s = slotOf(layer);
      s.layer = layer;
      // groups around it count too: their opacity and masks
      s.parents = [...parents].reverse();
      for (const p of s.parents) s.opacity = pyRound(s.opacity * (p.opacity ?? 1), 3);
      // the layers clipped to it are the clipping ones right above it
      s.clips = [];
      for (let k = index + 1; k < list.length && list[k].clipping; k++) if (!list[k].hidden) s.clips.push(list[k]);
      slots.push(s);
    } else if (isPixel(layer) && name.startsWith("Occluder") && !layer.hidden) {
      occluders.push(layer);
    }
    if (layer.children) walk(layer.children, [...parents, layer]);
  });
  walk(psd.children ?? [], []);
  return { slots, occluders };
}

/* ---------- pixels ---------- */

const area = (box) => [box[2] - box[0], box[3] - box[1]];

// a layer's (and its groups') masks multiplied, inside box, 0..1
function maskIn(layers, box) {
  const [x0, y0] = box;
  const [w, h] = area(box);
  const m = new Float32Array(w * h).fill(1);
  for (const layer of layers) {
    const mask = layer.mask;
    if (!mask) continue;
    const fill = (mask.defaultColor ?? 0) / 255;
    const id = mask.imageData;
    const mw = id?.width ?? 0;
    const mh = id?.height ?? 0;
    for (let y = 0; y < h; y++) {
      const my = y0 + y - (mask.top ?? 0);
      for (let x = 0; x < w; x++) {
        const mx = x0 + x - (mask.left ?? 0);
        const v = id && mx >= 0 && my >= 0 && mx < mw && my < mh ? id.data[(my * mw + mx) * 4] / 255 : fill;
        m[y * w + x] *= v;
      }
    }
  }
  return m;
}

// a layer's pixels inside box as straight RGBA 0..1
function pixelsIn(layer, box) {
  const [x0, y0] = box;
  const [w, h] = area(box);
  const out = new Float32Array(w * h * 4);
  const id = layer.imageData;
  if (!id) return out;
  const lw = id.width;
  const lh = id.height;
  for (let y = 0; y < h; y++) {
    const ly = y0 + y - (layer.top ?? 0);
    if (ly < 0 || ly >= lh) continue;
    for (let x = 0; x < w; x++) {
      const lx = x0 + x - (layer.left ?? 0);
      if (lx < 0 || lx >= lw) continue;
      const s = (ly * lw + lx) * 4;
      const d = (y * w + x) * 4;
      out[d] = id.data[s] / 255;
      out[d + 1] = id.data[s + 1] / 255;
      out[d + 2] = id.data[s + 2] / 255;
      out[d + 3] = id.data[s + 3] / 255;
    }
  }
  return out;
}

// float pixels (0..1) on a canvas: gray (one value per pixel) or RGBA
function toCanvas(values, w, h, makeCanvas, gray = false) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const data = ctx.createImageData(w, h);
  const px = data.data;
  for (let i = 0; i < w * h; i++) {
    if (gray) {
      const v = Math.round(Math.min(1, Math.max(0, values[i])) * 255);
      px[i * 4] = v;
      px[i * 4 + 1] = v;
      px[i * 4 + 2] = v;
      px[i * 4 + 3] = 255;
    } else {
      for (let k = 0; k < 4; k++) px[i * 4 + k] = Math.round(Math.min(1, Math.max(0, values[i * 4 + k])) * 255);
    }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

// a picture or canvas drawn at a new size, smoothly
function resized(src, w, h, makeCanvas) {
  // big steps down in halves, so fine lines don't alias
  let from = src;
  let fw = src.width;
  let fh = src.height;
  while (fw / 2 >= w && fh / 2 >= h) {
    fw = Math.round(fw / 2);
    fh = Math.round(fh / 2);
    const half = makeCanvas(fw, fh);
    const hctx = half.getContext("2d");
    hctx.imageSmoothingEnabled = true;
    hctx.imageSmoothingQuality = "high";
    hctx.drawImage(from, 0, 0, fw, fh);
    from = half;
  }
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, w, h);
  return c;
}

// a smart object's own content (the PSD's demo design) as a canvas
function sampleOf(psd, layer, makeCanvas) {
  const file = (psd.linkedFiles ?? []).find((f) => f.id === layer.placedLayer.id);
  if (!file?.data) return null;
  try {
    const inner = readPsd(file.data, { useImageData: true, skipThumbnail: true, skipLayerImageData: true, skipLinkedFilesData: true });
    const id = inner.imageData;
    if (!id) return null;
    const c = makeCanvas(id.width, id.height);
    const ctx = c.getContext("2d");
    const data = ctx.createImageData(id.width, id.height);
    data.data.set(id.data);
    ctx.putImageData(data, 0, 0);
    return c;
  } catch {
    return null;
  }
}

/**
 * psdBytes: the PSD file (ArrayBuffer or Uint8Array); base: the clean scene
 * (an image or canvas); makeCanvas(w, h); step(text) reports progress.
 * Resolves { kit (kit.json), files: [{ name, canvas, type: "png" | "jpeg" }],
 * problems: [text] } — problems are what keeps the kit from being right.
 */
export async function buildKit({ psdBytes, base, makeCanvas, step = () => {} }) {
  const problems = [];
  step("Reading the PSD");
  // a frame between steps, so the page can show progress
  const pause = () => new Promise((r) => setTimeout(r, 0));
  await pause();
  const psd = readPsd(psdBytes, { useImageData: true, skipThumbnail: true, skipCompositeImageData: true });
  const size = [psd.width, psd.height];
  const { slots, occluders } = readLayers(psd);
  if (!slots.some((s) => s.name.startsWith(DESIGN))) problems.push(`No smart object named "${DESIGN}…" was found.`);
  if (Math.abs(base.width / base.height - size[0] / size[1]) > 0.01) problems.push(`The scene picture (${base.width}×${base.height}) isn't the PSD's shape (${size[0]}×${size[1]}).`);

  const k = KIT_WIDTH / size[0];
  const kw = pyRound(size[0] * k);
  const kh = pyRound(size[1] * k);
  const files = [];
  files.push({ name: "base.jpg", canvas: resized(base, kw, kh, makeCanvas), type: "jpeg" });

  const designs = [];
  const designId = {};
  for (const s of slots) {
    const name = s.name.split(" - ").slice(1).join(" - ");
    if (s.name.startsWith(DESIGN)) {
      designId[name] = designs.length;
      designs.push({ name, content: s.content });
    }
  }
  for (const s of slots) {
    const name = s.name.split(" - ").slice(1).join(" - ");
    if (s.name.startsWith(REFLECTION) && designId[name] === undefined) problems.push(`"${s.name}" has no "${DESIGN}${name}" to show.`);
  }

  const kitSlots = [];
  for (const [i, s] of slots.entries()) {
    step(`Placing ${s.name}`);
    await pause();
    const name = s.name.split(" - ").slice(1).join(" - ");
    const pts = slotGrid(s, 8);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const box = [
      Math.max(Math.floor(Math.min(...xs)) - 2, 0),
      Math.max(Math.floor(Math.min(...ys)) - 2, 0),
      Math.min(Math.ceil(Math.max(...xs)) + 2, size[0]),
      Math.min(Math.ceil(Math.max(...ys)) + 2, size[1]),
    ];
    const [cw, ch] = area(box);
    if (cw <= 0 || ch <= 0) {
      problems.push(`"${s.name}" lies outside the picture.`);
      continue;
    }
    const bw = Math.max(1, pyRound(cw * k));
    const bh = Math.max(1, pyRound(ch * k));
    const mask = maskIn([s.layer, ...s.parents], box);
    files.push({ name: `s${i}-mask.png`, canvas: resized(toCanvas(mask, cw, ch, makeCanvas, true), bw, bh, makeCanvas), type: "png" });
    const clips = s.clips.map((c, j) => {
      const file = `s${i}-c${j}.png`;
      files.push({ name: file, canvas: resized(toCanvas(pixelsIn(c, box), cw, ch, makeCanvas), bw, bh, makeCanvas), type: "png" });
      const mode = c.blendMode;
      return { file, name: c.name || undefined, blend: mode === "multiply" || mode === "screen" ? mode : "normal", opacity: pyRound(c.opacity ?? 1, 3) };
    });
    if (s.name.startsWith(DESIGN)) {
      const sample = sampleOf(psd, s.layer, makeCanvas);
      if (sample) files.push({ name: `d${designId[name]}-sample.png`, canvas: sample, type: "png" });
      else problems.push(`"${s.name}" has no demo design inside to use as its sample.`);
    }
    kitSlots.push({
      name: s.name,
      design: designId[name] ?? 0,
      reflection: s.name.startsWith(REFLECTION),
      bounds: s.bounds,
      mesh: s.mesh,
      quad: s.quad.map((v) => pyRound(v * k, 2)),
      box: [pyRound(box[0] * k, 2), pyRound(box[1] * k, 2), bw, bh],
      blend: s.blend,
      opacity: s.opacity,
      mask: `s${i}-mask.png`,
      clips,
    });
  }

  let occ = null;
  if (occluders.length) {
    step("Drawing the occluders");
    await pause();
    // every occluder over the others, then cut to what they cover
    const all = [
      Math.max(0, Math.min(...occluders.map((o) => o.left ?? 0))),
      Math.max(0, Math.min(...occluders.map((o) => o.top ?? 0))),
      Math.min(size[0], Math.max(...occluders.map((o) => o.right ?? 0))),
      Math.min(size[1], Math.max(...occluders.map((o) => o.bottom ?? 0))),
    ];
    const [aw, ah] = area(all);
    const full = new Float32Array(Math.max(0, aw * ah * 4));
    for (const o of occluders) {
      const L = pixelsIn(o, all);
      const op = o.opacity ?? 1;
      for (let p = 0; p < aw * ah; p++) {
        const a = L[p * 4 + 3] * op;
        if (!a) continue;
        for (let c = 0; c < 3; c++) full[p * 4 + c] = full[p * 4 + c] * (1 - a) + L[p * 4 + c] * a;
        full[p * 4 + 3] = full[p * 4 + 3] * (1 - a) + a;
      }
    }
    let ox0 = aw;
    let oy0 = ah;
    let ox1 = -1;
    let oy1 = -1;
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        if (full[(y * aw + x) * 4 + 3] > 0) {
          ox0 = Math.min(ox0, x);
          oy0 = Math.min(oy0, y);
          ox1 = Math.max(ox1, x);
          oy1 = Math.max(oy1, y);
        }
      }
    }
    if (ox1 >= 0) {
      const pw = ox1 - ox0 + 1;
      const ph = oy1 - oy0 + 1;
      const part = new Float32Array(pw * ph * 4);
      for (let y = 0; y < ph; y++) {
        for (let x = 0; x < pw; x++) {
          const s = ((y + oy0) * aw + x + ox0) * 4;
          const d = (y * pw + x) * 4;
          const a = full[s + 3];
          for (let c = 0; c < 3; c++) part[d + c] = a > 0 ? full[s + c] / Math.max(a, 1e-6) : 0;
          part[d + 3] = a;
        }
      }
      const ow = Math.max(1, pyRound(pw * k));
      const oh = Math.max(1, pyRound(ph * k));
      files.push({ name: "occluders.png", canvas: resized(toCanvas(part, pw, ph, makeCanvas), ow, oh, makeCanvas), type: "png" });
      occ = { file: "occluders.png", box: [pyRound((all[0] + ox0) * k, 2), pyRound((all[1] + oy0) * k, 2), ow, oh] };
    }
  }

  const kit = { v: 1, size: [kw, kh], base: "base.jpg", designs, slots: kitSlots, occluders: occ };
  return { kit, files, problems };
}
