// What a brand guideline is made from, read from the logo the person made:
// the logo as a picture (trimmed, on clear), its colors, its fonts and the
// brand's name. The logo is the selected element, or the open page without
// its background.
import { Color, Group, Textbox } from "fabric";
import { pageImage } from "../mockup/pageImage";
import { loadImage, makeCanvas } from "../mockup/imageTools";

const hexOf = (value) => {
  if (typeof value !== "string" || !value || value === "none" || value === "transparent") return null;
  try {
    const c = new Color(value);
    if (c.getAlpha() < 0.5) return null;
    return `#${c.toHex().toLowerCase()}`;
  } catch {
    return null;
  }
};

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distance = (a, b) => Math.hypot(...rgbOf(a).map((v, i) => v - rgbOf(b)[i]));

// the colors used by a design's objects (JSON or Fabric), most used first
function vectorColors(objects) {
  const counts = new Map();
  const walk = (list = []) => list.forEach((o) => {
    [o.fill, o.stroke].forEach((v) => {
      const hex = hexOf(v);
      if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
    });
    const inner = o instanceof Group ? o.getObjects() : o.objects;
    if (Array.isArray(inner)) walk(inner);
  });
  walk(objects);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
}

// the main colors of a picture (for a logo that's a photo or a drawing)
function pictureColors(img) {
  const c = makeCanvas(Math.min(160, img.width), Math.min(160, (img.height * Math.min(160, img.width)) / img.width));
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const counts = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const key = [px[i], px[i + 1], px[i + 2]].map((v) => Math.round(v / 24) * 24).map((v) => Math.min(255, v).toString(16).padStart(2, "0")).join("");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => `#${key}`);
}

// a few colors, each clearly different from the others
function distinct(colors, limit) {
  const out = [];
  for (const hex of colors) {
    if (out.every((h) => distance(h, hex) > 48)) out.push(hex);
    if (out.length === limit) break;
  }
  return out;
}

// the texts in a design's objects (JSON or Fabric), with their font and size
function textsOf(objects) {
  const out = [];
  const walk = (list = []) => list.forEach((o) => {
    const isText = o instanceof Textbox || /text/i.test(o.type ?? "");
    if (isText && typeof o.text === "string" && o.text.trim()) {
      const scale = Math.abs(o.scaleY ?? 1);
      out.push({ text: o.text.trim(), font: o.fontFamily, size: (o.fontSize ?? 0) * scale, weight: o.fontWeight });
    }
    const inner = o instanceof Group ? o.getObjects() : o.objects;
    if (Array.isArray(inner)) walk(inner);
  });
  walk(objects);
  return out;
}

/**
 * obj: the selected element, or null for the page; page: the open page's
 * JSON; board: its size; fallbackName: the design's name.
 * Resolves { logo (PNG data URL, trimmed), width, height, colors, fonts, name }.
 */
export async function brandSource({ obj, page, board, fallbackName }) {
  let logo;
  let objects;
  if (obj) {
    const longSide = Math.max(obj.getScaledWidth(), obj.getScaledHeight()) || 1;
    logo = obj.toDataURL({ format: "png", multiplier: Math.min(4, 2000 / longSide) });
    objects = obj instanceof Group ? obj.getObjects() : [obj];
  } else {
    logo = await pageImage(page, board, 2000, { background: false });
    objects = page.objects ?? [];
  }
  const img = await loadImage(logo);
  const vector = vectorColors(objects);
  const colors = distinct([...vector, ...pictureColors(img)], 4);
  const texts = textsOf(objects);
  const fonts = [...new Set(texts.sort((a, b) => b.size - a.size).map((t) => t.font).filter(Boolean))].slice(0, 2);
  // a logo that's a picture has no text to read: the design's name if it was
  // given one, else a placeholder to fill in
  const named = fallbackName && !/^untitled/i.test(fallbackName) ? fallbackName.replace(/\s+(logo|brand guidelines)$/i, "") : "";
  const name = texts[0]?.text.split("\n")[0] || named || "[Brand name]";
  return { logo, width: img.width, height: img.height, colors, fonts: fonts.length ? fonts : ["Inter"], name };
}
