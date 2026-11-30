// Create's keyboard shortcuts: the keys that must keep working as Create grows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleShortcut, TOOL_KEYS } from "../src/pages/create/tools/createShortcuts.js";

// a key event as the browser sends it, on the page or on a field
const key = (k, opts = {}) => ({
  key: k,
  code: opts.code ?? "",
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  target: { tagName: opts.tag ?? "BODY", type: opts.type },
  prevented: false,
  preventDefault() {
    this.prevented = true;
  },
  ...opts,
});

// what the editor offers, with every call written down
function editor(over = {}) {
  const calls = [];
  const note = (name) => (...args) => calls.push([name, ...args]);
  const k = {
    obj: null,
    locked: () => false,
    cropping: false,
    tool: "select",
    frameAdjusting: false,
    hasClipboard: false,
    calls,
  };
  for (const name of ["finishCrop", "pickTool", "endFrameAdjust", "render", "arrange", "undo", "redo", "duplicate", "copy", "cut", "paste", "selectAll", "zoomStep", "fitZoom", "nudge", "deselect", "remove"]) k[name] = note(name);
  return Object.assign(k, over);
}

const shape = () => ({ flipX: false, flipY: false, set(p) { Object.assign(this, p); }, setCoords() {} });

test("tool letters pick their tool", () => {
  for (const [letter, tool] of Object.entries(TOOL_KEYS)) {
    const k = editor();
    handleShortcut(key(letter), k);
    assert.deepEqual(k.calls, [["pickTool", tool]]);
  }
});

test("⌘Z undoes, ⌘⇧Z and ⌘Y redo", () => {
  const k = editor();
  handleShortcut(key("z", { metaKey: true }), k);
  handleShortcut(key("z", { metaKey: true, shiftKey: true }), k);
  handleShortcut(key("y", { ctrlKey: true }), k);
  assert.deepEqual(k.calls, [["undo"], ["redo"], ["redo"]]);
});

test("⌘Z still works right after a slider or checkbox was used", () => {
  for (const type of ["range", "checkbox", "color"]) {
    const k = editor();
    handleShortcut(key("z", { metaKey: true, tag: "INPUT", type }), k);
    assert.deepEqual(k.calls, [["undo"]], type);
  }
});

test("fields people type in keep every key", () => {
  for (const [tag, type] of [["INPUT", "text"], ["INPUT", "number"], ["TEXTAREA"], ["SELECT"]]) {
    const k = editor({ obj: shape() });
    handleShortcut(key("z", { metaKey: true, tag, type }), k);
    handleShortcut(key("Backspace", { tag, type }), k);
    handleShortcut(key("t", { tag, type }), k);
    assert.deepEqual(k.calls, [], `${tag} ${type ?? ""}`);
  }
});

test("arrows and Delete on a slider stay with the slider", () => {
  const k = editor({ obj: shape() });
  handleShortcut(key("ArrowLeft", { tag: "INPUT", type: "range" }), k);
  handleShortcut(key("Delete", { tag: "INPUT", type: "range" }), k);
  assert.deepEqual(k.calls, []);
});

test("editing a text keeps every key", () => {
  const k = editor({ obj: { ...shape(), isEditing: true } });
  handleShortcut(key("Backspace"), k);
  handleShortcut(key("t"), k);
  assert.deepEqual(k.calls, []);
});

test("arrows nudge by 1, Shift by 10", () => {
  const k = editor({ obj: shape() });
  handleShortcut(key("ArrowRight"), k);
  handleShortcut(key("ArrowUp", { shiftKey: true }), k);
  assert.deepEqual(k.calls, [["nudge", 1, 0], ["nudge", 0, -10]]);
});

test("⌘] and ⌘[ arrange, with Shift to the front or back", () => {
  const k = editor({ obj: shape() });
  handleShortcut(key("]", { metaKey: true, code: "BracketRight" }), k);
  handleShortcut(key("[", { metaKey: true, code: "BracketLeft" }), k);
  handleShortcut(key("}", { metaKey: true, shiftKey: true, code: "BracketRight" }), k);
  handleShortcut(key("{", { metaKey: true, shiftKey: true, code: "BracketLeft" }), k);
  assert.deepEqual(k.calls, [["arrange", "forward"], ["arrange", "backward"], ["arrange", "front"], ["arrange", "back"]]);
});

test("Shift+H and Shift+V flip, but not a locked object", () => {
  const obj = shape();
  const k = editor({ obj });
  handleShortcut(key("H", { shiftKey: true }), k);
  handleShortcut(key("V", { shiftKey: true }), k);
  assert.equal(obj.flipX, true);
  assert.equal(obj.flipY, true);

  const fixed = shape();
  handleShortcut(key("H", { shiftKey: true }), editor({ obj: fixed, locked: () => true }));
  assert.equal(fixed.flipX, false);
});

test("Delete removes the selection, and nothing when none is selected", () => {
  const k = editor({ obj: shape() });
  handleShortcut(key("Delete"), k);
  const empty = editor();
  handleShortcut(key("Backspace"), empty);
  assert.deepEqual(k.calls, [["remove"]]);
  assert.deepEqual(empty.calls, []);
});

test("Escape: back to Select from a drawing tool, else lets go", () => {
  const drawing = editor({ tool: "shape", obj: shape() });
  handleShortcut(key("Escape"), drawing);
  const selected = editor({ obj: shape() });
  handleShortcut(key("Escape"), selected);
  assert.deepEqual(drawing.calls, [["pickTool", "select"]]);
  assert.deepEqual(selected.calls, [["deselect"]]);
});

test("while cropping only Enter and Escape count", () => {
  const k = editor({ cropping: true, obj: shape() });
  handleShortcut(key("Enter"), k);
  handleShortcut(key("Escape"), k);
  handleShortcut(key("Delete"), k);
  assert.deepEqual(k.calls, [["finishCrop", true], ["finishCrop", false]]);
});

test("⌘V pastes only Create's own copy, else the browser pastes", () => {
  const own = editor({ hasClipboard: true });
  const event = key("v", { metaKey: true });
  handleShortcut(event, own);
  assert.deepEqual(own.calls, [["paste"]]);
  assert.equal(event.prevented, true);

  const browser = editor();
  const outside = key("v", { metaKey: true });
  handleShortcut(outside, browser);
  assert.deepEqual(browser.calls, []);
  assert.equal(outside.prevented, false);
});

test("⌘ + − 0 zoom the page, not the browser", () => {
  const k = editor();
  handleShortcut(key("=", { metaKey: true }), k);
  handleShortcut(key("-", { metaKey: true }), k);
  handleShortcut(key("0", { metaKey: true }), k);
  assert.deepEqual(k.calls, [["zoomStep", 1], ["zoomStep", -1], ["fitZoom"]]);
});

test("with the Pen drawing, ⌘Z takes a point back instead of undoing the design", () => {
  const k = editor({ tool: "pen", penUndo: () => true });
  handleShortcut(key("z", { metaKey: true }), k);
  assert.deepEqual(k.calls, []);
  const idle = editor({ tool: "pen", penUndo: () => false });
  handleShortcut(key("z", { metaKey: true }), idle);
  assert.deepEqual(idle.calls, [["undo"]], "no line in progress: the usual undo");
});
