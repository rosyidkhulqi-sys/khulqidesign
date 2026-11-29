// A Premium account's download is clean: the Premium pictures on the page
// show watermarked previews while designing (anyone can try them), and for
// the export each is swapped for its clean file, then put back.
//   a Premium photo (kdStock): its original, through the download check
//   a Premium mockup (kdMockup): drawn again on its clean scene, with the
//   designs it was made with
// The database checks the plan and counts each as a download, as on the
// asset's own page. A free account's draft never comes here.
import { rescaled, targetsIn } from "./cleanTargets";
import { signAssetFile, signMockupBase } from "../../../lib/r2";
import { DOWNLOAD_REFUSALS } from "../../../lib/downloads";
import { loadKit, renderMockup } from "../../../lib/mockupRender";
import { mockupKitUrl } from "../../../data/mockupKits";
import { loadImage, makeCanvas } from "../mockup/imageTools";
import { fitted, savedOf } from "../mockup/placedDesign";

// big enough for a 3x export of a full page, small enough for every browser
// (and Fabric's filters) to handle
const MAX_SIDE = 4096;

const capped = (img) => {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const s = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = makeCanvas(w * s, h * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
};

// what the server's refusal means, in the site's words
const refusal = (e) => new Error(DOWNLOAD_REFUSALS[e.message]?.title ?? e.message ?? "A Premium picture couldn't be fetched.");

async function cleanPhoto({ asset, format }) {
  const { url } = await signAssetFile(asset, format).catch((e) => { throw refusal(e); });
  return capped(await loadImage(url));
}

async function cleanMockup(m) {
  const [{ kit, images }, base] = await Promise.all([
    loadKit(mockupKitUrl(m.code), loadImage, makeCanvas),
    signMockupBase(m.code).catch((e) => { throw refusal(e); }).then(({ url }) => loadImage(url)),
  ]);
  const designs = await Promise.all(kit.designs.map(async (d, n) => {
    const saved = m.designs?.[n] ? savedOf(m.designs[n]) : null;
    return saved ? fitted(await loadImage(saved.src), d.content, saved) : null;
  }));
  return capped(renderMockup({ kit, images: { ...images, base }, designs, makeCanvas }));
}

// the clean picture for each target, one request per asset; a failure says
// so plainly (e.premium), and nothing is downloaded
async function cleanFor(targets) {
  const asked = new Map();
  try {
    return await Promise.all(targets.map((o) => {
      const key = o.kdMockup ? `m:${o.kdMockup.code}:${JSON.stringify(o.kdMockup.designs ?? [])}` : `s:${o.kdStock.asset}`;
      if (!asked.has(key)) asked.set(key, o.kdMockup ? cleanMockup(o.kdMockup) : cleanPhoto(o.kdStock));
      return asked.get(key);
    }));
  } catch (e) {
    const failed = new Error(`A Premium picture in this design couldn't be fetched without its watermark (${e.message}). Nothing was downloaded; try again.`);
    failed.premium = true;
    throw failed;
  }
}

const KEPT = ["width", "height", "cropX", "cropY", "scaleX", "scaleY"];

/**
 * Runs run() (an export of the live canvas) with every Premium picture on it
 * clean, then puts the previews back. Throws, before anything is changed,
 * when a clean file can't be had (no Premium, daily limit, offline).
 */
export async function withCleanCanvas(canvas, run) {
  const targets = targetsIn(canvas.getObjects());
  if (!targets.length) return run();
  const clean = await cleanFor(targets);
  const before = targets.map((img) => ({ element: img.getElement(), ...Object.fromEntries(KEPT.map((k) => [k, img[k]])) }));
  const swap = (img, element, props) => {
    img.setElement(element);
    img.set({ ...props, dirty: true });
    img.setCoords();
    if (img.group) img.group.set("dirty", true);
  };
  targets.forEach((img, i) => {
    const old = before[i].element;
    swap(img, clean[i], rescaled(before[i], clean[i].width / (old.naturalWidth || old.width)));
  });
  canvas.renderAll();
  try {
    return await run();
  } finally {
    targets.forEach((img, i) => swap(img, before[i].element, Object.fromEntries(KEPT.map((k) => [k, before[i][k]]))));
    canvas.requestRenderAll();
  }
}

/**
 * The pages (Fabric JSON) with every Premium picture's src clean, for an
 * export drawn from JSON (the PDF). The pages passed in are left as they are.
 */
export async function cleanPages(pages) {
  const copy = structuredClone(pages);
  const targets = copy.flatMap((p) => targetsIn(p?.objects));
  if (!targets.length) return copy;
  const clean = await cleanFor(targets);
  await Promise.all(targets.map(async (o, i) => {
    // the preview's own size, as the JSON keeps only the shown part
    const shown = await loadImage(o.src);
    Object.assign(o, rescaled(o, clean[i].width / shown.naturalWidth));
    o.src = clean[i].toDataURL(o.kdMockup || !/png/i.test(o.kdStock?.format ?? "") ? "image/jpeg" : "image/png", 0.92);
  }));
  return copy;
}
