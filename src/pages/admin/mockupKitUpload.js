// A mockup's Create kit, made on /admin from its PSD and its clean scene PNG
// (src/lib/mockupKit.js), so a new mockup can be filled in Create with no
// Python. The kit goes up with the mockup to public-files/mockups/<code>/kit/;
// for a Premium mockup the public base.jpg carries the watermark and the clean
// one sits at the same key in private-files, as the first nine kits do.
import { drawWatermark } from "./vectorUpload";
import { uploadToR2 } from "../../lib/r2";
import { mockupKitUrl } from "../../data/mockupKits";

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

// A published mockup's kit scene, again from its clean PNG, when its license
// changes: Premium shows a watermarked scene in Create and keeps the clean
// one private (for Premium downloads); Free shows the clean one. The scene
// goes to a new public name (pictures are cached by the CDN; kit.json, which
// names it, isn't), and kit.json is written again pointing at it.
export async function rebuildKitBase(code, pngFile, premium) {
  const base = mockupKitUrl(code);
  const res = await fetch(`${base}kit.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`This mockup's Create kit couldn't be read (${res.status}).`);
  const kit = await res.json();
  const [kw, kh] = kit.size;
  const scene = await createImageBitmap(pngFile);
  try {
    if (Math.abs(scene.width / scene.height - kw / kh) > 0.01) {
      throw new Error(`This PNG is ${scene.width}×${scene.height}, not the mockup's shape. Pick the clean scene PNG that was uploaded with it.`);
    }
    // halved in steps, then the last step, as the kit builder draws it
    let from = scene;
    let fw = scene.width;
    let fh = scene.height;
    while (fw / 2 >= kw && fh / 2 >= kh) {
      fw = Math.round(fw / 2);
      fh = Math.round(fh / 2);
      const half = makeCanvas(fw, fh);
      const hctx = half.getContext("2d");
      hctx.imageSmoothingQuality = "high";
      hctx.drawImage(from, 0, 0, fw, fh);
      from = half;
    }
    const clean = makeCanvas(kw, kh);
    const cctx = clean.getContext("2d");
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(from, 0, 0, kw, kh);
    const shown = makeCanvas(kw, kh);
    const sctx = shown.getContext("2d");
    sctx.drawImage(clean, 0, 0);
    if (premium) drawWatermark(sctx, kw, kh);
    const name = `base-${Date.now().toString(36)}.jpg`;
    const folder = `mockups/${code}/kit`;
    await uploadToR2({ bucket: "public", key: `${folder}/${name}`, file: await blobOf(shown, "image/jpeg", 0.88), contentType: "image/jpeg" });
    if (premium) await uploadToR2({ bucket: "private", key: `${folder}/base.jpg`, file: await blobOf(clean, "image/jpeg", 0.88), contentType: "image/jpeg" });
    const next = new Blob([JSON.stringify({ ...kit, base: name })], { type: "application/json" });
    await uploadToR2({ bucket: "public", key: `${folder}/kit.json`, file: next, contentType: "application/json" });
  } finally {
    scene.close?.();
  }
}
