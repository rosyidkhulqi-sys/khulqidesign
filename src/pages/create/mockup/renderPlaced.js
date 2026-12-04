// A mockup on the page drawn again from what it remembers (kdMockup: its kit
// code, the designs on its areas, and the buyer's layer look), shared by the
// Studio, the dock's Layers and the clean Premium export, so all draw alike.
import { loadKit, renderMockup, tunedKit } from "../../../lib/mockupRender";
import { mockupKitUrl } from "../../../data/mockupKits";
import { loadImage, makeCanvas } from "./imageTools";
import { fitted, savedOf } from "./placedDesign";

// kits read once per visit; a PSD the person uploaded lives only here, for
// this visit (its kit is made in the browser and never leaves it)
const kits = new Map();
export const customKits = new Map();

export function kitFor(mockup) {
  if (customKits.has(mockup.code)) return Promise.resolve(customKits.get(mockup.code));
  if (mockup.custom) return Promise.reject(new Error("This mockup was made from a PSD or photo you uploaded earlier. Open it again to edit it."));
  if (!kits.has(mockup.code)) {
    kits.set(mockup.code, loadKit(mockupKitUrl(mockup.code), loadImage, makeCanvas).catch((e) => {
      kits.delete(mockup.code);
      throw e;
    }));
  }
  return kits.get(mockup.code);
}

/**
 * The mockup at the kit's full size, as a canvas. m: kdMockup; base: another
 * scene to draw on (the clean one, for a Premium download).
 */
export async function drawPlaced(m, { base } = {}) {
  const { kit, images } = await kitFor(m);
  const designs = await Promise.all(kit.designs.map(async (d, n) => {
    const saved = m.designs?.[n] ? savedOf(m.designs[n]) : null;
    return saved ? fitted(await loadImage(saved.src), d.content, saved) : null;
  }));
  return renderMockup({ kit: tunedKit(kit, m.look), images: base ? { ...images, base } : images, designs, makeCanvas });
}

// a canvas as a smaller data URL, the size a mockup is kept at on the page
export function shrunk(canvas, maxSide = 1600, type = "image/jpeg", quality = 0.88) {
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const c = makeCanvas(canvas.width * s, canvas.height * s);
  c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL(type, quality);
}
