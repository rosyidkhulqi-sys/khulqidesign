// Where a picture sits in a mockup's design area, shared by the Studio and
// the clean Premium export (export/cleanPremium.js), so both draw it alike.
import { makeCanvas } from "./imageTools";

// size in % of fitting whole (100), and an offset in % of the area from the
// center
export const PLACED = { s: 100, x: 0, y: 0 };

// a picture placed in a design area of the given shape: fitted whole and
// centered at 100%, then sized and moved, so a logo on a clear background
// sits on the surface itself
export function fitted(img, [w, h], { s: size = 100, x = 0, y = 0 } = PLACED) {
  const c = makeCanvas(w, h);
  const s = Math.min(w / img.width, h / img.height) * (size / 100);
  const dw = img.width * s;
  const dh = img.height * s;
  c.getContext("2d").drawImage(img, (w - dw) / 2 + (x / 100) * w, (h - dh) / 2 + (y / 100) * h, dw, dh);
  return c;
}

// a saved design: { src, s, x, y }, or an older plain data URL
export const savedOf = (d) => (typeof d === "string" ? { src: d, ...PLACED } : d);
