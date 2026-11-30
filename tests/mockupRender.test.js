// The mockup renderer's geometry: where a design lands on the scene.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clipLabel, homography, slotGrid, tunedKit } from "../src/lib/mockupRender.js";

const project = (H, [x, y]) => {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
};

const near = (a, b, what) => {
  assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6, `${what}: ${a} vs ${b}`);
};

test("the same 4 points give the identity", () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const H = homography(sq, sq);
  near(project(H, [3, 7]), [3, 7], "point");
});

test("each corner lands on its target, also in perspective", () => {
  const src = [[0, 0], [800, 0], [800, 600], [0, 600]];
  const dst = [[120, 80], [700, 140], [660, 590], [90, 520]];
  const H = homography(src, dst);
  src.forEach((p, i) => near(project(H, p), dst[i], `corner ${i}`));
});

test("a plain move and scale stays a move and scale", () => {
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[50, 20], [250, 20], [250, 120], [50, 120]]);
  near(project(H, [0.5, 0.5]), [150, 70], "middle");
});

// a slot whose warp mesh is flat: the 4x4 Bezier points evenly over the bounds
function flatSlot(bounds, quad) {
  const [x0, y0, x1, y1] = bounds;
  const mesh = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) mesh.push([x0 + ((x1 - x0) * c) / 3, y0 + ((y1 - y0) * r) / 3]);
  return { bounds, quad, mesh };
}

test("a flat slot's grid runs corner to corner of its quad", () => {
  const quad = [100, 50, 500, 80, 480, 400, 120, 380];
  const n = 8;
  const pts = slotGrid(flatSlot([0, 0, 1000, 800], quad), n);
  assert.equal(pts.length, (n + 1) * (n + 1));
  near(pts[0], [100, 50], "top left");
  near(pts[n], [500, 80], "top right");
  near(pts[pts.length - 1], [480, 400], "bottom right");
  near(pts[pts.length - 1 - n], [120, 380], "bottom left");
});

test("no point of a grid is NaN", () => {
  const pts = slotGrid(flatSlot([0, 0, 300, 300], [0, 0, 300, 10, 290, 300, 5, 290]), 24);
  assert.ok(pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
});

// the buyer's layer look (Studio and dock Layers)

const lookKit = () => ({
  slots: [
    { design: 0, reflection: false, opacity: 1, clips: [{ blend: "multiply", opacity: 0.6 }, { blend: "screen", opacity: 0.38, name: "Gloss streaks" }] },
    { design: 0, reflection: true, opacity: 0.7, clips: [] },
  ],
  occluders: { file: "occluders.png" },
});

test("no look leaves the kit as it is", () => {
  const kit = lookKit();
  assert.equal(tunedKit(kit, null), kit);
});

test("a hidden layer keeps its place at opacity 0; a new opacity replaces the kit's", () => {
  const t = tunedKit(lookKit(), { clips: { "0-0": { on: false }, "0-1": { op: 0.9 } } });
  assert.equal(t.slots[0].clips.length, 2);
  assert.equal(t.slots[0].clips[0].opacity, 0);
  assert.equal(t.slots[0].clips[1].opacity, 0.9);
  assert.equal(t.slots[0].opacity, 1, "a design area itself isn't dimmed");
});

test("reflections and the objects in front can be hidden", () => {
  const t = tunedKit(lookKit(), { slots: { 1: { on: false } }, front: false });
  assert.equal(t.slots[1].opacity, 0);
  assert.equal(t.occluders, null);
  assert.equal(tunedKit(lookKit(), { slots: { 1: { op: 0.3 } } }).slots[1].opacity, 0.3);
});

test("the kit passed in is never changed", () => {
  const kit = lookKit();
  tunedKit(kit, { clips: { "0-0": { on: false } }, front: false });
  assert.equal(kit.slots[0].clips[0].opacity, 0.6);
  assert.ok(kit.occluders);
});

test("layers are named by their PSD name, else by what they do", () => {
  assert.equal(clipLabel({ blend: "multiply" }), "Shading");
  assert.equal(clipLabel({ blend: "screen" }), "Gloss");
  assert.equal(clipLabel({ blend: "screen", name: "Gloss streaks" }), "Gloss streaks");
});
