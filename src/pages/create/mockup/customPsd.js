// A mockup from the person's own PSD (Pro): read in the browser with the
// same kit builder as the admin's (custom mode: every visible smart object is
// a design area, the scene comes from the layers under them). The kit stays
// in this visit's memory; nothing is uploaded. The result counts as a
// Premium item, as Pro Adjust does: free to try, a clean download needs
// Premium.
import { maskToAlpha } from "../../../lib/mockupRender";
import { customKits } from "./renderPlaced";
import { makeCanvas } from "./imageTools";

// what a browser tab can read comfortably
const MAX_BYTES = 600 * 1024 * 1024;

async function build(file) {
  const { buildKit } = await import("../../../lib/mockupKit");
  const { kit, files, problems } = await buildKit({ psdBytes: await file.arrayBuffer(), makeCanvas, custom: true });
  if (!kit.slots.length) throw new Error(problems[0] || "No smart object was found in this PSD.");
  const by = Object.fromEntries(files.map((f) => [f.name, f.canvas]));
  return {
    kit,
    images: {
      base: by["base.jpg"],
      masks: kit.slots.map((s) => maskToAlpha(by[s.mask], makeCanvas)),
      clips: kit.slots.map((s) => s.clips.map((c) => by[c.file])),
      samples: kit.designs.map((_, n) => by[`d${n}-sample.png`] ?? null),
      occluders: null,
    },
  };
}

/**
 * Starts reading a PSD and returns its mockup ({ code, title, premium,
 * custom }) at once; the Studio waits for the kit (kitFor). Throws for a
 * file that isn't a PSD or is too big.
 */
export function openCustomPsd(file) {
  if (!/\.(psd|psb)$/i.test(file.name)) throw new Error("Choose a Photoshop file (.psd or .psb).");
  if (file.size > MAX_BYTES) throw new Error("This PSD is over 600 MB, more than a browser tab can read. Save a smaller copy (flatten what isn't needed) and try again.");
  const code = `PSD-${Date.now().toString(36)}`;
  const job = build(file);
  customKits.set(code, job);
  job.catch(() => customKits.delete(code));
  return { code, title: file.name.replace(/\.(psd|psb)$/i, ""), premium: true, custom: true };
}
