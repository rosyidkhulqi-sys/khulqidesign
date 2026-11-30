// The admin's mockup kit builder: how it reads a PSD's layers. Checked on a
// made-up layer tree, so no PSD is needed (scripts/mockup-kit/check-kit.mjs
// checks real PSDs against the Python kits and Photoshop).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pyRound, readLayers } from "../src/lib/mockupKit.js";

const placed = (extra = {}) => ({ id: "x", width: 1000, height: 600, transform: [10, 20, 110, 20, 110, 80, 10, 80], ...extra });
const layer = (name, extra = {}) => ({ name, opacity: 1, blendMode: "normal", ...extra });

test("rounds halves to even, as kit.py's Python does", () => {
  assert.equal(pyRound(2.5), 2);
  assert.equal(pyRound(3.5), 4);
  assert.equal(pyRound(-1.5), -2);
  assert.equal(pyRound(2.6), 3);
  assert.equal(pyRound(0.70196, 3), 0.702);
  assert.equal(pyRound(1999.5), 2000);
});

test("finds design and reflection slots, not other smart objects", () => {
  const { slots } = readLayers({ children: [
    layer("Background"),
    layer("Logo", { placedLayer: placed() }),
    layer("Reflection - Mug", { placedLayer: placed() }),
    layer("Your Design - Mug", { placedLayer: placed() }),
  ] });
  assert.deepEqual(slots.map((s) => s.name), ["Reflection - Mug", "Your Design - Mug"]);
});

test("a slot takes its size, quad and a flat mesh when it has no warp", () => {
  const [s] = readLayers({ children: [layer("Your Design - Card", { placedLayer: placed() })] }).slots;
  assert.deepEqual(s.content, [1000, 600]);
  assert.deepEqual(s.bounds, [0, 0, 1000, 600]);
  assert.deepEqual(s.quad, [10, 20, 110, 20, 110, 80, 10, 80]);
  assert.equal(s.mesh.length, 16);
  assert.deepEqual(s.mesh[0], [0, 0]);
  assert.deepEqual(s.mesh[15], [1000, 600]);
});

test("a custom warp gives its own 16 points and bounds; perspective wins over the plain transform", () => {
  const meshPoints = Array.from({ length: 16 }, (_, i) => ({ x: i, y: i * 2 }));
  const [s] = readLayers({ children: [layer("Your Design - Bottle", {
    placedLayer: placed({
      nonAffineTransform: [1, 2, 3, 4, 5, 6, 7, 8],
      warp: { style: "custom", bounds: { left: { value: 5 }, top: { value: 6 }, right: { value: 900 }, bottom: { value: 500 } }, customEnvelopeWarp: { meshPoints } },
    }),
  })] }).slots;
  assert.deepEqual(s.bounds, [5, 6, 900, 500]);
  assert.deepEqual(s.mesh[3], [3, 6]);
  assert.deepEqual(s.quad, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("Shading and Gloss clipped right above it count, hidden ones and later layers don't", () => {
  const [s] = readLayers({ children: [
    layer("Your Design - Box", { placedLayer: placed() }),
    layer("Shading", { clipping: true, blendMode: "multiply" }),
    layer("Old gloss", { clipping: true, hidden: true }),
    layer("Gloss", { clipping: true, blendMode: "screen" }),
    layer("Table"),
    layer("Stray", { clipping: true }),
  ] }).slots;
  assert.deepEqual(s.clips.map((c) => c.name), ["Shading", "Gloss"]);
});

test("the groups around a slot dim it and lend their masks", () => {
  const masked = { mask: { defaultColor: 0 } };
  const { slots } = readLayers({ children: [
    layer("Reflections", { opacity: 179 / 255, ...masked, children: [
      layer("Inner", { opacity: 0.5, children: [layer("Reflection - Jar", { opacity: 0.8, placedLayer: placed() })] }),
    ] }),
  ] });
  const [s] = slots;
  assert.equal(s.opacity, pyRound(pyRound(0.8 * 0.5, 3) * (179 / 255), 3));
  // nearest group first, as kit.py walks up its parents
  assert.deepEqual(s.parents.map((p) => p.name), ["Inner", "Reflections"]);
});

test("multiply stays multiply; any other blend is drawn normal", () => {
  const { slots } = readLayers({ children: [
    layer("Your Design - A", { blendMode: "multiply", placedLayer: placed() }),
    layer("Your Design - B", { blendMode: "overlay", placedLayer: placed() }),
  ] });
  assert.deepEqual(slots.map((s) => s.blend), ["multiply", "normal"]);
});

test("visible Occluder pixel layers are found, in groups too", () => {
  const { occluders } = readLayers({ children: [
    layer("Occluder - handle"),
    layer("Occluder - old", { hidden: true }),
    layer("Front", { children: [layer("Occluder - straw")] }),
    layer("Occluder group", { children: [] }),
    layer("Occluder - smart", { placedLayer: placed() }),
  ] });
  assert.deepEqual(occluders.map((o) => o.name), ["Occluder - handle", "Occluder - straw"]);
});

test("a person's own PSD: every visible smart object is a design area, named after its layer", () => {
  const { slots, occluders } = readLayers({ children: [
    layer("Background"),
    layer("Place your design", { placedLayer: placed() }),
    layer("Shadows", { clipping: true, blendMode: "multiply" }),
    layer("Place your design", { placedLayer: placed() }),
    layer("Old version", { hidden: true, placedLayer: placed() }),
    layer("Hidden group", { hidden: true, children: [layer("Inside", { placedLayer: placed() })] }),
    layer("", { placedLayer: placed() }),
    layer("Occluder - cup"),
  ] }, { custom: true });
  assert.deepEqual(slots.map((s) => s.name), ["Your Design - Place your design", "Your Design - Place your design (2)", "Your Design - Area 3"]);
  assert.deepEqual(slots[0].clips.map((c) => c.name), ["Shadows"]);
  assert.equal(occluders.length, 0, "no occluders by name in someone else's PSD");
});
