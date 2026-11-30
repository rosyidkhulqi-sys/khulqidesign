// Direct Selection: a path shows its points, then its box comes back as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Path, Polygon, Rect } from "fabric";
import { editPoints, hasPoints, pointsChanged, stopPoints } from "../src/pages/create/tools/directSelect.js";

const curve = () => new Path("M 0 0 C 20 -30 60 -30 80 0 L 80 50 Z");

test("paths and polygons have points; boxes, mockups and frames don't", () => {
  assert.equal(hasPoints(curve()), true);
  assert.equal(hasPoints(new Polygon([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 8 }])), true);
  assert.equal(hasPoints(new Rect({ width: 10, height: 10 })), false);
  const mock = curve();
  mock.kdMockup = { code: "KD-MK-1" };
  assert.equal(hasPoints(mock), false);
  assert.equal(hasPoints(null), false);
});

test("editing shows a control per point and curve handle, without the box", () => {
  const p = curve();
  const box = p.controls;
  assert.equal(editPoints(p), true);
  assert.notEqual(p.controls, box);
  // M, C (point + 2 handles), L: 5 controls
  assert.equal(Object.keys(p.controls).length, 5);
  assert.equal(p.hasBorders, false);
});

test("stopping brings back the very same box and handles", () => {
  const p = curve();
  const box = p.controls;
  const borders = p.hasBorders;
  editPoints(p);
  stopPoints(p);
  assert.equal(p.controls, box);
  assert.equal(p.hasBorders, borders);
  assert.equal(p.kdPoints, undefined);
  stopPoints(p); // twice is harmless
  assert.equal(p.controls, box);
});

test("a regular polygon whose points moved is no longer regular", () => {
  const p = curve();
  p.kdShape = { sides: 6, corner: 0, w: 80, h: 50 };
  pointsChanged(p);
  assert.ok(p.kdShape, "not while its box shows");
  editPoints(p);
  pointsChanged(p);
  assert.equal(p.kdShape, undefined);
});

test("nothing about editing is saved with the design", () => {
  const p = curve();
  editPoints(p);
  assert.equal("kdPoints" in p.toObject(), false);
  assert.equal("controls" in p.toObject(), false);
});
