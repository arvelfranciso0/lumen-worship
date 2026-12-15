import { test } from "node:test";
import assert from "node:assert/strict";
import { snapBox } from "./slideGuides.ts";

test("a box dragged near the middle snaps to it and shows the center line and equal gaps", () => {
  const result = snapBox({ x: 20.6, y: 10, w: 60, h: 20 }, []);
  assert.equal(result.x, 20);
  assert.deepEqual(result.lines, [{ axis: "vertical", at: 50, from: 0, to: 100 }]);
  assert.deepEqual(result.gaps.map((gap) => [gap.from, gap.to]), [[0, 20], [80, 100]]);
});

test("a box snaps to another box's left edge and the guide spans both boxes", () => {
  const other = { x: 12, y: 60, w: 30, h: 20 };
  const result = snapBox({ x: 12.7, y: 10, w: 20, h: 10 }, [other]);
  assert.equal(result.x, 12);
  assert.deepEqual(result.lines, [{ axis: "vertical", at: 12, from: 10, to: 80 }]);
});

test("nothing near: the box stays where it was dragged with no guides", () => {
  const result = snapBox({ x: 5.3, y: 7.4, w: 20, h: 10 }, []);
  assert.deepEqual([result.x, result.y, result.lines.length, result.gaps.length], [5.3, 7.4, 0, 0]);
});

test("with snapping off a box only shows lines it already meets", () => {
  const off = snapBox({ x: 20.6, y: 40, w: 60, h: 20 }, [], false);
  assert.equal(off.x, 20.6);
  assert.deepEqual(off.lines.map((line) => line.axis), ["horizontal"]);
  assert.equal(off.gaps.length, 2);
});
