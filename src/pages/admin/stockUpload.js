// Photos and mockups on /admin. A photo is one JPG or PNG (transparent PNGs
// keep their transparency in the previews): the full-size original
// is what's sold. A mockup is a PSD with a JPG of the same name: the PSD is
// sold, the JPG shows it; with its clean scene PNG it also gets a Create kit
// (mockupKitUpload.js). Both get a sharp thumbnail and a preview
// (watermarked when Premium), and their title, description and keywords from
// the JPG's metadata, as vectors do.
import { insertAsset } from "../../lib/insertAsset";
import { supabase } from "../../lib/supabaseClient";
import { uploadToR2 } from "../../lib/r2";
import { makeImages } from "./vectorUpload";
import { kitUploads } from "./mockupKitUpload";

const baseName = (name) => name.replace(/\.[^.]+$/, "");
const extOf = (name) => name.split(".").pop().toLowerCase();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file";

export const STOCK = {
  photo: { prefix: "PH", folder: "photos", accept: ".jpg,.jpeg,.png", noun: ["photo", "photos"] },
  mockup: { prefix: "MK", folder: "mockups", accept: ".psd,.jpg,.jpeg,.png", noun: ["mockup", "mockups"] },
};

// the dropped files as items: each JPG a photo, or PSD + JPG pairs a mockup
// (with the clean scene PNG of the same name, it also gets a Create kit)
export function groupFiles(kind, fileList) {
  const groups = new Map();
  for (const file of fileList) {
    const ext = extOf(file.name);
    if (!["jpg", "jpeg", "png", "psd"].includes(ext) || (kind === "photo" && ext === "psd")) continue;
    const base = baseName(file.name);
    const g = groups.get(base) ?? { base };
    if (ext === "psd") g.psd = file;
    else if (kind === "mockup" && ext === "png") g.scene = file;
    else g.jpg = file;
    groups.set(base, g);
  }
  return [...groups.values()].sort((a, b) => a.base.localeCompare(b.base, undefined, { numeric: true }));
}

// which of these file names are already on the site, as { base: code }: the
// same file uploaded twice would be two assets (older photos kept their
// extension in source_name, so both spellings count)
export async function findExisting(kind, bases) {
  if (!bases.length) return {};
  const names = bases.flatMap((b) => [b, `${b}.jpg`, `${b}.jpeg`, `${b}.png`]);
  const found = {};
  for (let i = 0; i < names.length; i += 200) {
    const { data, error } = await supabase.from("assets").select("code, source_name").eq("type", kind).in("source_name", names.slice(i, i + 200));
    if (error) throw error;
    for (const row of data ?? []) found[row.source_name.replace(/\.(jpe?g|png)$/i, "")] = row.code;
  }
  return found;
}

// what an item still lacks before it can go up
export const missingFile = (kind, item) => (!item.jpg ? "JPG" : kind === "mockup" && !item.psd ? "PSD" : null);

async function gzipped(file) {
  if (typeof CompressionStream !== "function") return null;
  return new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

export async function publishStock(kind, item, onStep) {
  const { prefix, folder: root } = STOCK[kind];
  const png = extOf(item.jpg.name) === "png";
  const images = await makeImages(item.jpg, item.license !== "free", png);
  const w = images.width;
  const h = images.height;
  // a PSD is stored compressed (lossless; downloads unpack it), a JPG as it is
  const psdGz = kind === "mockup" ? await gzipped(item.psd) : null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = `KD-${prefix}-${String(Math.floor(1_000_000 + Math.random() * 9_000_000))}`;
    const name = slug(item.title);
    const folder = `${root}/${code}`;
    const original = kind === "photo"
      ? { bucket: "private", key: `${folder}/${name}.${png ? "png" : "jpg"}`, file: item.jpg, contentType: png ? "image/png" : "image/jpeg" }
      : psdGz
        ? { bucket: "private", key: `${folder}/${name}.psd.gz`, file: psdGz, contentType: "application/gzip" }
        : { bucket: "private", key: `${folder}/${name}.psd`, file: item.psd, contentType: "image/vnd.adobe.photoshop" };
    const steps = [
      original,
      { bucket: "public", key: `${folder}/thumb.${{ "image/webp": "webp", "image/png": "png" }[images.thumb.type] ?? "jpg"}`, file: images.thumb, contentType: images.thumb.type },
      { bucket: "public", key: `${folder}/preview.${{ "image/webp": "webp", "image/png": "png" }[images.preview.type] ?? "jpg"}`, file: images.preview, contentType: images.preview.type },
    ];
    // the Create kit, when one was made: kit.json goes up last, so Create
    // never finds a kit with missing pieces
    const kit = kind === "mockup" && item.kit ? kitUploads(folder, item.kit, item.license !== "free") : [];
    const lastSteps = kit.filter((s) => s.last);
    const all = [...steps, ...kit.filter((s) => !s.last), ...lastSteps];
    const total = all.reduce((sum, s) => sum + s.file.size, 0);
    const sent = all.map(() => 0);
    const send = (step) => {
      const i = all.indexOf(step);
      return uploadToR2({
        ...step,
        onProgress: (p) => {
          sent[i] = p * step.file.size;
          const done = sent.reduce((a, b) => a + b, 0) / total;
          // every byte is sent: what's left is R2 confirming, not uploading
          onStep(done >= 0.999 ? "Finishing" : "Uploading", done);
        },
      });
    };
    await Promise.all(all.filter((s) => !s.last).map(send));
    await Promise.all(lastSteps.map(send));

    onStep("Saving", 1);
    const file = kind === "photo"
      ? { format: png ? "PNG" : "JPG", key: original.key, bytes: item.jpg.size, label: png ? "Full-size PNG" : "Full-size JPG", width: w, height: h }
      : { format: "PSD", key: original.key, bytes: item.psd.size, label: "Layered PSD", width: w, height: h };
    const error = await insertAsset({
      code,
      batch_id: item.batchId ?? null,
      source_name: item.base,
      type: kind,
      status: "published",
      title: item.title,
      long_title: item.longTitle || null,
      description: item.description || null,
      keywords: item.keywords,
      category: item.category,
      // Editorial is sold as Premium, for editorial use only
      license: item.license === "editorial" ? "premium" : item.license,
      ai_generated: Boolean(item.aiGenerated),
      editorial: kind === "photo" && item.license === "editorial",
      thumb_key: steps[1].key,
      preview_key: steps[2].key,
      files: [file],
      width: w,
      height: h,
      orientation: w === h ? "square" : w > h ? "landscape" : "portrait",
      // filled in Create (Elements → Mockups)
      ...(kit.length ? { has_kit: true } : {}),
    });
    if (!error) return code;
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Couldn't find a free asset code, try again");
}
