// A Premium account's export swaps Premium photos and mockups for clean
// files: the right pictures, and each keeps its size and crop on the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, Rect } from "fabric";
import { needsClean, rescaled, targetsIn } from "../src/pages/create/export/cleanTargets.js";

const photo = (extra = {}) => ({ type: "Image", kdPremium: true, kdStock: { asset: "a1", format: "JPG" }, ...extra });
const mockup = (extra = {}) => ({ type: "image", kdPremium: true, kdMockup: { code: "KD-MK-1234567", designs: [] }, ...extra });

test("Premium photos and mockups are swapped; free ones and Premium elements aren't", () => {
  assert.equal(needsClean(photo()), true);
  assert.equal(needsClean(mockup()), true);
  assert.equal(needsClean(photo({ kdPremium: undefined })), false, "a free photo is already clean");
  assert.equal(needsClean({ type: "image", kdPremium: true }), false, "a Premium element has no clean file to fetch");
  assert.equal(needsClean({ type: "path", kdPremium: true, kdStock: { asset: "x" } }), false);
});

test("found inside frames and groups, in page JSON", () => {
  const page = { objects: [photo({ src: "1" }), { type: "group", objects: [{ type: "rect" }, mockup({ src: "2" })] }, photo({ kdPremium: false })] };
  assert.deepEqual(targetsIn(page.objects).map((o) => o.src), ["1", "2"]);
});

test("found inside groups on the live canvas", () => {
  const inner = photo();
  const group = new Group([new Rect({ width: 10, height: 10 })]);
  group.getObjects = () => [new Rect(), inner];
  assert.deepEqual(targetsIn([group, new Rect()]), [inner]);
});

test("a bigger clean file shows the same part at the same size", () => {
  const before = { width: 800, height: 500, cropX: 100, cropY: 40, scaleX: 0.5, scaleY: 0.5 };
  const after = rescaled(before, 3.5);
  assert.equal(after.width * after.scaleX, before.width * before.scaleX);
  assert.equal(after.height * after.scaleY, before.height * before.scaleY);
  assert.equal(after.cropX / after.width, before.cropX / before.width);
  assert.equal(after.cropY / after.height, before.cropY / before.height);
});

test("no crop and no scale default sensibly", () => {
  assert.deepEqual(rescaled({ width: 100, height: 50 }, 2), { width: 200, height: 100, cropX: 0, cropY: 0, scaleX: 0.5, scaleY: 0.5 });
});
