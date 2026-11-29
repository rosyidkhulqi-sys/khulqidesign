// A mockup's Create kit, made on /admin from its PSD and its clean scene PNG
// (src/lib/mockupKit.js), so a new mockup can be filled in Create with no
// Python. The kit goes up with the mockup to public-files/mockups/<code>/kit/;
// for a Premium mockup the public base.jpg carries the watermark and the clean
// one sits at the same key in private-files, as the first nine kits do.
import { drawWatermark } from "./vectorUpload";

const makeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

const blobOf = (canvas, type, quality) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This browser couldn't save the kit"))), type, quality));

/**
 * Builds the kit. Resolves { kit, files: [{ name, blob }], base: { clean,
 * marked }, preview (a data URL of the kit drawn with the PSD's own demo
 * designs), areas, problems }. step(text) reports progress.
 */
export async function prepareKit(psdFile, pngFile, step = () => {}) {
  const [{ buildKit }, { renderMockup, maskToAlpha }] = await Promise.all([
    import("../../lib/mockupKit"),
    import("../../lib/mockupRender"),
  ]);
  const scene = await createImageBitmap(pngFile);
  try {
    const { kit, files, problems } = await buildKit({ psdBytes: await psdFile.arrayBuffer(), base: scene, makeCanvas, step });
    step("Checking the kit");
    const byName = Object.fromEntries(files.map((f) => [f.name, f.canvas]));

    // the kit drawn as Create will draw it, to look at before publishing
    const drawn = renderMockup({
      kit,
      makeCanvas,
      images: {
        base: byName["base.jpg"],
        masks: kit.slots.map((s) => maskToAlpha(byName[s.mask], makeCanvas)),
        clips: kit.slots.map((s) => s.clips.map((c) => byName[c.file])),
        samples: kit.designs.map((_, n) => byName[`d${n}-sample.png`]),
        occluders: kit.occluders ? byName[kit.occluders.file] : null,
      },
    });
    // a data URL, not a blob link: it can't be revoked or refused by the
    // browser, and at 1400 px it stays light
    const s = Math.min(1, 1400 / drawn.width);
    const small = makeCanvas(drawn.width * s, drawn.height * s);
    small.getContext("2d").drawImage(drawn, 0, 0, small.width, small.height);
    const preview = small.toDataURL("image/jpeg", 0.85);

    // the base twice: clean, and watermarked for a Premium mockup's public kit
    const baseCanvas = byName["base.jpg"];
    const clean = await blobOf(baseCanvas, "image/jpeg", 0.88);
    const markedCanvas = makeCanvas(baseCanvas.width, baseCanvas.height);
    const mctx = markedCanvas.getContext("2d");
    mctx.drawImage(baseCanvas, 0, 0);
    drawWatermark(mctx, markedCanvas.width, markedCanvas.height);
    const marked = await blobOf(markedCanvas, "image/jpeg", 0.88);

    const rest = [];
    for (const f of files) {
      if (f.name === "base.jpg") continue;
      rest.push({ name: f.name, blob: await blobOf(f.canvas, "image/png") });
    }
    const areas = kit.slots.filter((s) => !s.reflection).length;
    return { kit, files: rest, base: { clean, marked }, preview, areas, problems };
  } finally {
    scene.close?.();
  }
}

// what goes to R2 for a mockup's kit, given its folder (mockups/<code>)
export function kitUploads(folder, prepared, premium) {
  const at = (name) => `${folder}/kit/${name}`;
  return [
    ...prepared.files.map((f) => ({ bucket: "public", key: at(f.name), file: f.blob, contentType: "image/png" })),
    { bucket: "public", key: at("base.jpg"), file: premium ? prepared.base.marked : prepared.base.clean, contentType: "image/jpeg" },
    ...(premium ? [{ bucket: "private", key: at("base.jpg"), file: prepared.base.clean, contentType: "image/jpeg" }] : []),
    // last: a kit is only read once its kit.json is there
    { bucket: "public", key: at("kit.json"), file: new Blob([JSON.stringify(prepared.kit)], { type: "application/json" }), contentType: "application/json", last: true },
  ];
}
