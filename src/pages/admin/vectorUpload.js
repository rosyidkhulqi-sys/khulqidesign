// Everything the admin page does to turn an EPS + JPG pair into a published
// vector: pair files by name, read the JPG's IPTC/XMP metadata (the same the
// owner writes for Adobe Stock and Shutterstock), read the EPS artboard, make
// a 1600 px thumbnail and a 3000 px watermarked preview in the browser, upload 
// all four files to R2 and write the catalogue row.
import { decodeImage } from "../../lib/decodeImage";
import exifr from "exifr";
import { insertAsset } from "../../lib/insertAsset";
import { uploadToR2 } from "../../lib/r2";

const baseName = (name) => name.replace(/\.[^.]+$/, "");
const extOf = (name) => name.split(".").pop().toLowerCase();

// ZIP files (as VectorStock and the other stock sites take them) are opened
// in the browser: the EPS and JPG files inside join the loose ones, by their
// own names. Mac's __MACOSX copies and folders are skipped.
export async function unzipFiles(fileList) {
  const out = [];
  for (const file of fileList) {
    if (extOf(file.name) !== "zip") {
      out.push(file);
      continue;
    }
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(file);
    for (const entry of Object.values(zip.files)) {
      const name = entry.name.split("/").pop();
      if (entry.dir || entry.name.startsWith("__MACOSX/") || name.startsWith("._")) continue;
      if (!["eps", "jpg", "jpeg"].includes(extOf(name))) continue;
      const type = extOf(name) === "eps" ? "application/postscript" : "image/jpeg";
      out.push(new File([await entry.async("blob")], name, { type, lastModified: entry.date?.getTime() }));
    }
  }
  return out;
}

// EPS + JPG with the same name make one vector; anything else is reported
export function pairFiles(fileList) {
  const groups = new Map();
  for (const file of fileList) {
    const ext = extOf(file.name);
    if (!["eps", "jpg", "jpeg"].includes(ext)) continue;
    const base = baseName(file.name);
    const group = groups.get(base) ?? { base };
    if (ext === "eps") group.eps = file;
    else group.jpg = file;
    groups.set(base, group);
  }
  return [...groups.values()].sort((a, b) => a.base.localeCompare(b.base, undefined, { numeric: true }));
}

// exifr returns XMP text as a string, a { lang, value } object or an array
function text(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ");
  if (typeof value === "object") return text(value.value ?? Object.values(value)[0]);
  return String(value);
}

function list(value) {
  if (!value) return [];
  const items = Array.isArray(value) ? value : String(value).split(/[,;]/);
  return [...new Set(items.map((k) => text(k).toLowerCase()).filter(Boolean))];
}

// "Rooster Mascot Restaurant Logo Modern Food Branding. Vector Illustration"
// -> "Rooster mascot restaurant logo": short enough for a card
// words a short title shouldn't end on
const TRAILING = new Set(["with", "and", "for", "of", "the", "a", "an", "in", "on", "to", "or", "at", "by"]);

export function shortTitle(long) {
  const clean = long
    .replace(/\.?\s*vector illustration\.?\s*$/i, "")
    .split(/[,.;:]/)[0]
    .replace(/\s+/g, " ")
    .trim();
  const words = clean.split(" ").slice(0, 6);
  while (words.length > 1 && TRAILING.has(words[words.length - 1].toLowerCase())) words.pop();
  const short = words.join(" ").slice(0, 60).trim();
  return short ? short.charAt(0).toUpperCase() + short.slice(1).toLowerCase() : "";
}

// "logo, Logo , mark" as a clean list, for typed keyword fields
export const parseKeywords = (text) =>
  [...new Set(text.split(/[,;\n]/).map((k) => k.trim().toLowerCase()).filter(Boolean))];

export async function readMetadata(jpg) {
  const meta = (await exifr.parse(jpg, { iptc: true, xmp: true, tiff: false, exif: false })) ?? {};
  const longTitle = text(meta.title) || text(meta.ObjectName) || text(meta.Headline);
  const description = text(meta.description) || text(meta.Caption) || text(meta["Caption-Abstract"]);
  const keywords = list(meta.subject).length ? list(meta.subject) : list(meta.Keywords);
  // IPTC's digital source type, which Adobe, Midjourney and others write for
  // generative AI images ("trainedAlgorithmicMedia")
  const source = text(meta.DigitalSourceType ?? meta.digitalSourceType ?? "");
  const aiGenerated = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia/i.test(source);
  return { longTitle, description, keywords, aiGenerated };
}

// Which files of a pair were made in a CMYK document: an Illustrator EPS
// lists "%%DocumentProcessColors: Cyan Magenta Yellow Black" in its header
// (an RGB one doesn't), and a JPG's frame header counts 4 color channels.
// Only a sign for the admin row: the files still go up as they are.
async function epsIsCmyk(eps) {
  const head = await eps.slice(0, 65_536).text();
  return /%%DocumentProcessColors:[^\r\n]*(Cyan|Magenta|Yellow)/.test(head);
}
async function jpgIsCmyk(jpg) {
  const bytes = new Uint8Array(await jpg.slice(0, 262_144).arrayBuffer());
  for (let i = 2; i + 9 < bytes.length; ) {
    if (bytes[i] !== 0xff) return false;
    const marker = bytes[i + 1];
    // SOF0–SOF15, apart from DHT (C4), JPG (C8) and DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return bytes[i + 9] === 4;
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return false;
}
export async function cmykFiles({ eps, jpg }) {
  const [e, j] = await Promise.all([
    eps ? epsIsCmyk(eps).catch(() => false) : false,
    jpg ? jpgIsCmyk(jpg).catch(() => false) : false,
  ]);
  return [e && "EPS", j && "JPG"].filter(Boolean);
}

// "%%BoundingBox: 0 0 3000 3000" in the EPS header gives the artboard in pt
export async function readArtboard(eps) {
  const head = await eps.slice(0, 16_384).text();
  const match = head.match(/%%(?:HiRes)?BoundingBox:\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/);
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  return [Math.round(x2 - x1), Math.round(y2 - y1)];
}

// Tiled, as stock previews are, so no corner can be cropped out clean, but
// spaced out so the work can still be judged. Sized from the picture, so every
// asset looks alike. The trial previews draw the same mark with CSS
// (.asset-watermark).
export function drawWatermark(ctx, w, h) {
  const longSide = Math.max(w, h);
  const size = Math.max(11, Math.round(longSide / 27));
  const stepX = longSide * 0.467;
  const stepY = longSide * 0.35;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-25 * Math.PI) / 180);
  ctx.font = `700 ${size}px "DM Sans", system-ui, sans-serif`;
  // not in every browser; the mark just sits a little tighter without it
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(size / 6).toFixed(1)}px`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  // the soft dark edge is what keeps white letters visible on a white picture
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = Math.max(1, size / 11);
  const columns = Math.ceil(Math.hypot(w, h) / stepX);
  const rows = Math.ceil(Math.hypot(w, h) / stepY);
  for (let row = -rows; row <= rows; row++) {
    for (let col = -columns; col <= columns; col++) {
      ctx.fillText("KHULQIDESIGN", col * stepX, row * stepY);
    }
  }
  ctx.restore();
}

// a picture no longer than \`max\` px, optionally watermarked; JPEG, or WebP
// when asked and the browser can make it (it's about 70% lighter)
async function renderImage(bitmap, max, watermark, quality = 0.9, type = "image/jpeg", alpha = false) {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  // a transparent PNG keeps its transparency (WebP holds it); the rest
  // sit on white
  if (!alpha) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  // one big jump down leaves jagged edges: halve in steps first, each with
  // the browser's best smoothing, then draw the last step
  let source = bitmap;
  let sw = bitmap.width;
  let sh = bitmap.height;
  while (sw / 2 >= w * 1.5) {
    const half = document.createElement("canvas");
    half.width = Math.round(sw / 2);
    half.height = Math.round(sh / 2);
    const hctx = half.getContext("2d");
    hctx.imageSmoothingQuality = "high";
    hctx.drawImage(source, 0, 0, half.width, half.height);
    source = half;
    sw = half.width;
    sh = half.height;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  if (watermark) drawWatermark(ctx, w, h);
  let blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  // a browser without a WebP encoder (Safari) hands back a PNG: keep that
  // when the picture is transparent (JPEG would turn it black), else JPEG
  if (blob && blob.type !== type && !(alpha && blob.type === "image/png")) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  }
  if (!blob) throw new Error("This browser couldn't make the preview");
  return blob;
}

// whether any pixel is see-through; checked on a smaller copy (an edge that
// fades out still shows there). Most PNGs (AI pictures) cover the whole frame
function hasTransparency(bitmap) {
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

// Premium previews carry the watermark in their pixels; free ones don't
// alpha: keep transparency (a PNG), in WebP pictures
export async function makeImages(jpg, watermark, alpha = false) {
  const bitmap = await decodeImage(jpg);
  try {
    // a PNG without see-through parts gets light previews (WebP or JPEG), not
    // heavy PNG ones (Safari can't write WebP, so a "transparent" preview
    // there would be a 10 MB PNG)
    if (alpha) alpha = hasTransparency(bitmap);
    return {
      width: bitmap.width,
      height: bitmap.height,
      // a wide card on a big Retina screen is about 1000 px across;
      // 1400 stays sharp there, as the template pictures do
      thumb: await renderImage(bitmap, 1400, false, 0.85, "image/webp", alpha),
      preview: await renderImage(bitmap, 2800, watermark, 0.9, alpha ? "image/webp" : "image/jpeg", alpha),
    };
  } finally {
    bitmap.close();
  }
}

const slug = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "vector";

const newCode = () => `KD-VC-${String(Math.floor(1_000_000 + Math.random() * 9_000_000))}`;

// a file gzip-compressed in the browser: lossless, the buyer's download
// unpacks it back to the identical file (lib/downloads.js); EPS and the
// stock JPGs (heavy with metadata) shrink by about half
async function gzipped(file) {
  if (typeof CompressionStream !== "function") return null;
  return new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

// Upload one pair and publish it. onStep(label, progress 0..1) drives the UI.
export async function publishVector(item, onStep) {
  const images = await makeImages(item.jpg, item.license !== "free");
  const artboard = (await readArtboard(item.eps)) ?? [images.width, images.height];
  const [w, h] = artboard;
  // the originals are stored compressed ("….eps.gz"); a browser without
  // CompressionStream stores them as they are, which downloads handle too
  const [epsGz, jpgGz] = await Promise.all([gzipped(item.eps), gzipped(item.jpg)]);

  // a fresh public code; the unique index catches the rare clash
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newCode();
    const name = slug(item.title);
    const folder = `vectors/${code}`;
    const steps = [
      epsGz
        ? { bucket: "private", key: `${folder}/${name}.eps.gz`, file: epsGz, contentType: "application/gzip", label: "EPS" }
        : { bucket: "private", key: `${folder}/${name}.eps`, file: item.eps, contentType: "application/postscript", label: "EPS" },
      jpgGz
        ? { bucket: "private", key: `${folder}/${name}.jpg.gz`, file: jpgGz, contentType: "application/gzip", label: "JPG" }
        : { bucket: "private", key: `${folder}/${name}.jpg`, file: item.jpg, contentType: "image/jpeg", label: "JPG" },
      {
        bucket: "public",
        key: `${folder}/thumb.${images.thumb.type === "image/webp" ? "webp" : "jpg"}`,
        file: images.thumb,
        contentType: images.thumb.type,
        label: "Thumbnail",
      },
      { bucket: "public", key: `${folder}/preview.jpg`, file: images.preview, contentType: "image/jpeg", label: "Preview" },
    ];
    // all four files at once, one progress bar for them together
    const total = steps.reduce((sum, s) => sum + s.file.size, 0);
    const sent = steps.map(() => 0);
    await Promise.all(steps.map((step, i) => uploadToR2({
      ...step,
      onProgress: (p) => {
        sent[i] = p * step.file.size;
        onStep("Uploading", sent.reduce((a, b) => a + b, 0) / total);
      },
    })));

    onStep("Saving", 1);
    const error = await insertAsset({
      code,
      batch_id: item.batchId ?? null,
      source_name: item.base,
      type: "vector",
      status: "published",
      title: item.title,
      long_title: item.longTitle || null,
      description: item.description || null,
      keywords: item.keywords,
      category: item.category,
      // Editorial is sold as Premium, for editorial use only (news, articles,
      // education), as with photos
      license: item.license === "editorial" ? "premium" : item.license,
      editorial: item.license === "editorial",
      // made with generative AI (read from the JPG's metadata, or ticked)
      ai_generated: Boolean(item.aiGenerated),
      // ticked as a clean background: offered in Create's Background tab too
      use_in_create: item.category === "background-texture" && item.license !== "editorial" && Boolean(item.useInCreate),
      thumb_key: steps[2].key,
      preview_key: steps[3].key,
      files: [
        { format: "EPS", key: steps[0].key, bytes: item.eps.size, label: "Editable vector", width: w, height: h },
        { format: "JPG", key: steps[1].key, bytes: item.jpg.size, label: "High-resolution JPG", width: images.width, height: images.height },
      ],
      width: w,
      height: h,
      orientation: w === h ? "square" : w > h ? "landscape" : "portrait",
    });
    if (!error) return code;
    // 23505: unique violation on code; try another code
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Couldn't find a free asset code, try again");
}
