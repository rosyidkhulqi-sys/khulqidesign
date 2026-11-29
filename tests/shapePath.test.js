// Shape tool polygons: the path keeps its box whatever the sides and corners.
import { test } from "node:test";
import assert from "node:assert/strict";
import { regularPolygonPath } from "../src/pages/create/tools/shapePath.js";

// the box the drawn outline spans: curves are sampled, as a control point
// may sit outside the shape
function box(path) {
  const pts = [];
  let at = [0, 0];
  for (const [, type, rest] of path.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const n = rest.trim() ? rest.trim().split(/\s+/).map(Number) : [];
    if (type === "Q") {
      for (let t = 0; t <= 1; t += 0.05) {
        const s = 1 - t;
        pts.push([s * s * at[0] + 2 * s * t * n[0] + t * t * n[2], s * s * at[1] + 2 * s * t * n[1] + t * t * n[3]]);
      }
      at = [n[2], n[3]];
    } else if (n.length) {
      at = [n[0], n[1]];
      pts.push(at);
    }
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

const close = (a, b, what) => assert.ok(Math.abs(a - b) < 0.5, `${what}: ${a} vs ${b}`);

test("a sharp triangle is three lines inside its box", () => {
  const path = regularPolygonPath(100, 80, 3);
  assert.equal((path.match(/L/g) ?? []).length, 2);
  assert.match(path, /^M .* Z$/);
  const b = box(path);
  close(b.minX, 0, "left");
  close(b.maxX, 100, "right");
  close(b.minY, 0, "top");
  close(b.maxY, 80, "bottom");
});

test("rounding the corners keeps the same box", () => {
  for (const sides of [3, 5, 6, 8]) {
    for (const radius of [0, 5, 20, 999]) {
      const b = box(regularPolygonPath(200, 120, sides, radius));
      close(b.minX, 0, `${sides}/${radius} left`);
      close(b.minY, 0, `${sides}/${radius} top`);
      close(b.maxX, 200, `${sides}/${radius} right`);
      close(b.maxY, 120, `${sides}/${radius} bottom`);
    }
  }
});

test("rounded corners are curves, one per side", () => {
  const path = regularPolygonPath(100, 100, 6, 10);
  assert.equal((path.match(/Q/g) ?? []).length, 6);
});

test("sides are kept between 3 and 20", () => {
  assert.equal((regularPolygonPath(100, 100, 1).match(/L/g) ?? []).length, 2);
  assert.equal((regularPolygonPath(100, 100, 50).match(/L/g) ?? []).length, 19);
  assert.equal((regularPolygonPath(100, 100, Number.NaN).match(/L/g) ?? []).length, 2);
});

test("no NaN in any path", () => {
  for (const sides of [3, 4, 7, 20]) assert.doesNotMatch(regularPolygonPath(10, 10, sides, 3), /NaN|Infinity/);
});
