// Checks src/lib/mockupKit.js (the kit the admin builds in the browser)
// against a mockup folder: builds the kit from its PSD and PNG, compares
// kit.json with the Python kit beside it (kit/), and renders both kits with
// src/lib/mockupRender.js next to Photoshop's preview JPG.
//
// Needs @napi-rs/canvas (npm i --no-save in a scratch folder, run from there):
// node check-kit.mjs <repo> <mockup folder> [<out dir>]
import { createCanvas, ImageData, loadImage } from "@napi-rs/canvas";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [repo, folder, outDir] = process.argv.slice(2);
const { initializeCanvas } = await import(pathToFileURL(path.join(repo, "node_modules/ag-psd/dist/index.js")).href);
initializeCanvas((w, h) => createCanvas(w, h), (w, h) => new ImageData(w, h));
const { buildKit } = await import(pathToFileURL(path.join(repo, "src/lib/mockupKit.js")).href);
const { loadKit, renderMockup } = await import(pathToFileURL(path.join(repo, "src/lib/mockupRender.js")).href);

const makeCanvas = (w, h) => createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
const find = (ext) => path.join(folder, readdirSync(folder).find((f) => f.toLowerCase().endsWith(ext) && !f.startsWith(".")));
const label = path.basename(folder).slice(0, 2);

const t0 = performance.now();
const base = await loadImage(readFileSync(find(".png")));
const { kit, files, problems } = await buildKit({ psdBytes: readFileSync(find(".psd")), base, makeCanvas });
const t1 = performance.now();

// the JS kit on disk, as the admin will upload it
const out = outDir ?? path.join(folder, "kit-js");
mkdirSync(out, { recursive: true });
for (const f of files) writeFileSync(path.join(out, f.name), f.type === "jpeg" ? f.canvas.toBuffer("image/jpeg", 88) : f.canvas.toBuffer("image/png"));
writeFileSync(path.join(out, "kit.json"), JSON.stringify(kit, null, 1));

// kit.json against Python's
const py = JSON.parse(readFileSync(path.join(folder, "kit/kit.json"), "utf8"));
const diffs = [];
const near = (a, b, tol, what) => {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return diffs.push(`${what}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    return a.forEach((v, i) => near(v, b[i], tol, `${what}[${i}]`));
  }
  if (typeof a === "number" && typeof b === "number") {
    if (Math.abs(a - b) > tol) diffs.push(`${what}: ${a} vs ${b}`);
  } else if (a !== b) diffs.push(`${what}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
};
near(kit.size, py.size, 0, "size");
near(kit.designs.map((d) => d.name), py.designs.map((d) => d.name), 0, "designs");
near(kit.designs.map((d) => d.content), py.designs.map((d) => d.content), 0, "content");
near(kit.slots.length, py.slots.length, 0, "slots");
kit.slots.forEach((s, i) => {
  const p = py.slots[i] ?? {};
  for (const key of ["name", "design", "reflection", "blend"]) near(s[key], p[key], 0, `${i}.${key}`);
  near(s.opacity, p.opacity, 0.001, `${i}.opacity`);
  near(s.bounds, p.bounds, 1e-6, `${i}.bounds`);
  near(s.mesh, p.mesh, 1e-6, `${i}.mesh`);
  near(s.quad, p.quad, 0.01, `${i}.quad`);
  near(s.box, p.box, 0.01, `${i}.box`);
  near(s.clips.map((c) => [c.blend, c.opacity]), (p.clips ?? []).map((c) => [c.blend, c.opacity]), 0.001, `${i}.clips`);
});
near(Boolean(kit.occluders), Boolean(py.occluders), 0, "occluders");
if (kit.occluders && py.occluders) near(kit.occluders.box, py.occluders.box, 1, "occluders.box");

// both kits rendered with their samples, each against Photoshop's preview
const fromDisk = (dir) => loadKit(`${dir}/`, (p) => loadImage(readFileSync(p)), makeCanvas, async (p) => JSON.parse(readFileSync(p, "utf8")));
const ps = await loadImage(readFileSync(find(".jpg")));
const meanDiff = (canvas) => {
  const [w, h] = [canvas.width, canvas.height];
  const ref = makeCanvas(w, h);
  ref.getContext("2d").drawImage(ps, 0, 0, w, h);
  const a = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const b = ref.getContext("2d").getImageData(0, 0, w, h).data;
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return sum / ((a.length / 4) * 3);
};
const js = await fromDisk(out);
const jsRender = renderMockup({ ...js, makeCanvas });
const pyRender = renderMockup({ ...(await fromDisk(path.join(folder, "kit"))), makeCanvas });
writeFileSync(path.join(out, "check.jpg"), jsRender.toBuffer("image/jpeg", 85));

console.log(
  `${label}: built in ${Math.round(t1 - t0)} ms, ${kit.slots.length} slots; vs Photoshop: JS kit ${meanDiff(jsRender).toFixed(2)}, Python kit ${meanDiff(pyRender).toFixed(2)}; kit.json ${diffs.length ? `${diffs.length} differences` : "same"}${problems.length ? `; problems: ${problems.join(" | ")}` : ""}`,
);
for (const d of diffs.slice(0, 8)) console.log("   ", d);
