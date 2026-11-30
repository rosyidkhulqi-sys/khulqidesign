// Which pictures a Premium export swaps for clean files (cleanPremium.js),
// and how a swapped picture keeps its place: plain logic, tested on its own.
import { Group } from "fabric";

const isImage = (o) => /^image$/i.test(o?.type ?? "");

// a Premium photo (kdStock) or a Premium mockup (kdMockup) picture; a mockup
// from the person's own PSD has no watermark to take off
export const needsClean = (o) => isImage(o) && Boolean(o.kdPremium) && Boolean(o.kdStock?.asset || (o.kdMockup?.code && !o.kdMockup.custom));

// the pictures to swap: on the live canvas (Fabric objects) or in page JSON,
// inside frames and groups too
export function targetsIn(objects, out = []) {
  for (const o of objects ?? []) {
    if (needsClean(o)) out.push(o);
    const inner = o instanceof Group ? o.getObjects() : o.objects;
    if (Array.isArray(inner)) targetsIn(inner, out);
  }
  return out;
}

// a picture's size and crop for a new element `ratio` times as big, so it
// shows the same part at the same size on the page
export const rescaled = (o, ratio) => ({
  width: o.width * ratio,
  height: o.height * ratio,
  cropX: (o.cropX ?? 0) * ratio,
  cropY: (o.cropY ?? 0) * ratio,
  scaleX: (o.scaleX ?? 1) / ratio,
  scaleY: (o.scaleY ?? 1) / ratio,
});
