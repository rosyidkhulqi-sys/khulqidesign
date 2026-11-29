// Adjust's Premium line: which settings make a picture a Premium item.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adjustFilters, basicOnly, BASIC, isProAdjust, PRESETS, PRO } from "../src/pages/create/photo/photoAdjust.js";

test("no settings, or only free ones, are not Premium", () => {
  assert.equal(isProAdjust(undefined), false);
  assert.equal(isProAdjust(null), false);
  assert.equal(isProAdjust({}), false);
  assert.equal(isProAdjust({ brightness: 30, contrast: -20, saturation: 10 }), false);
});

test("a Premium slider set to 0 is not Premium", () => {
  assert.equal(isProAdjust({ temperature: 0, sharpen: 0, blur: 0 }), false);
});

test("every Premium slider and every preset makes it Premium", () => {
  for (const [name] of PRO) assert.equal(isProAdjust({ [name]: 10 }), true, name);
  for (const [id, , values] of PRESETS) assert.equal(isProAdjust({ ...values, preset: id }), true, id);
});

test("taking out the Premium part keeps only the free sliders", () => {
  assert.deepEqual(basicOnly({ brightness: 20, contrast: 0, temperature: 40, blur: 5, preset: "warm", mono: "gray" }), { brightness: 20 });
  assert.equal(isProAdjust(basicOnly({ saturation: 12, sharpen: 30, preset: "vivid" })), false);
  assert.deepEqual(basicOnly(undefined), {});
});

test("free and Premium sliders don't overlap", () => {
  const free = new Set(BASIC.map(([key]) => key));
  for (const [key] of PRO) assert.equal(free.has(key), false, key);
});

test("filters: none for the original, one per slider that moved", () => {
  assert.equal(adjustFilters({}).length, 0);
  assert.equal(adjustFilters({ brightness: 0 }).length, 0);
  assert.equal(adjustFilters({ brightness: 20 }).length, 1);
  assert.ok(adjustFilters({ brightness: 20, contrast: 10, saturation: -10 }).length >= 3);
});
