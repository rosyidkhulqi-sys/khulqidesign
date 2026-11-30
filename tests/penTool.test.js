// The Pen tool: corners, curves, closing and ending, without a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { penBack, penDown, penFinish, penMove, penPathData, penUp } from "../src/pages/create/tools/penTool.js";

// a canvas at zoom 1 that only counts what's on it
function canvas() {
  const objects = new Set();
  return { objects, getZoom: () => 1, add: (o) => objects.add(o), remove: (o) => objects.delete(o), requestRenderAll() {} };
}

// a click (press and let go at the same spot)
function click(c, pen, x, y, shift = false) {
  const r = penDown(c, pen, { x, y }, shift);
  if (!r.done) penUp(c, r.pen);
  return r;
}

test("clicks make corner points joined by straight segments", () => {
  assert.equal(penPathData([{ x: 0, y: 0 }, { x: 10, y: 0 }]), "M 0 0 C 0 0 10 0 10 0");
});

test("a drag makes a smooth point with mirrored handles", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = penDown(c, pen, { x: 100, y: 0 }, false));
  penMove(c, pen, { x: 130, y: 40 }, false);
  penUp(c, pen);
  const a = pen.anchors[1];
  assert.deepEqual(a.hout, { x: 130, y: 40 });
  assert.deepEqual(a.hin, { x: 70, y: -40 });
});

test("clicking the first point closes the shape; it gets a fill", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 0));
  ({ pen } = click(c, pen, 100, 100));
  const r = penDown(c, pen, { x: 8, y: 6 }, false);
  assert.equal(r.done, undefined, "the press starts closing");
  assert.equal(penUp(c, r.pen), "closed", "letting go closes it");
  const path = penFinish(c, r.pen, true, 1000);
  assert.equal(path.fill, "#000000");
  assert.equal(c.objects.size, 0, "the preview is gone");
});

test("near the first point the cursor is pulled onto it", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 0));
  ({ pen } = click(c, pen, 100, 100));
  penMove(c, pen, { x: 10, y: 8 }, false);
  assert.equal(pen.nearStart, true);
  penMove(c, pen, { x: 40, y: 40 }, false);
  assert.equal(pen.nearStart, false);
});

test("a drag on the first point bends the closing curve", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 0));
  ({ pen } = click(c, pen, 100, 100));
  ({ pen } = penDown(c, pen, { x: 2, y: 2 }, false));
  penMove(c, pen, { x: -30, y: 20 }, false);
  assert.equal(penUp(c, pen), "closed");
  assert.deepEqual(pen.anchors[0].hout, { x: -30, y: 20 });
  assert.deepEqual(pen.anchors[0].hin, { x: 30, y: -20 });
  assert.match(penFinish(c, pen, true, 1000).path.map((cmd) => cmd[0]).join(""), /Z$/);
});

test("with only two points the first one doesn't close", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 0));
  penMove(c, pen, { x: 3, y: 3 }, false);
  assert.equal(pen.nearStart, false);
});

test("clicking the last point again (a double-click) ends an open line; it gets a stroke", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 50));
  const r = penDown(c, pen, { x: 101, y: 51 }, false);
  assert.equal(r.done, "open");
  const path = penFinish(c, r.pen, false, 1000);
  assert.equal(path.fill, null);
  assert.equal(path.stroke, "#000000");
  assert.equal(pen.anchors.length, 2);
});

test("Shift keeps a new point at 45° steps from the last", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 8, true));
  const b = pen.anchors[1];
  assert.ok(Math.abs(b.y) < 1e-9);
  assert.ok(Math.abs(b.x - Math.hypot(100, 8)) < 1e-9);
});

test("one point alone is no path", () => {
  const c = canvas();
  const { pen } = click(c, null, 5, 5);
  assert.equal(penFinish(c, pen, false, 1000), null);
});

test("the preview is never saved with the design", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 50, 50));
  penMove(c, pen, { x: 90, y: 10 }, false);
  assert.ok(c.objects.size > 0);
  for (const o of c.objects) assert.equal(o.excludeFromExport, true);
});

test("⌘Z takes the last point back, and the preview goes with the last one", () => {
  const c = canvas();
  let { pen } = click(c, null, 0, 0);
  ({ pen } = click(c, pen, 100, 0));
  ({ pen } = click(c, pen, 100, 100));
  assert.equal(penBack(c, pen), 2);
  assert.deepEqual(pen.anchors.map((a) => [a.x, a.y]), [[0, 0], [100, 0]]);
  assert.equal(penBack(c, pen), 1);
  assert.equal(penBack(c, pen), 0);
  assert.equal(c.objects.size, 0);
});
