import { test } from "node:test";
import assert from "node:assert/strict";
import { audienceChoicesOf, audienceDisplayIdsOf, migrateOutputDisplayId, planPresentStageScreens } from "./presentPlan.ts";

const displays = [
  { id: 1, label: "Laptop", width: 1920, height: 1080, x: 0, y: 0, isPrimary: true },
  { id: 2, label: "Projector", width: 1280, height: 720, x: 1920, y: 0, isPrimary: false },
  { id: 3, label: "Stage TV", width: 1920, height: 1080, x: 3200, y: 0, isPrimary: false },
  { id: 4, label: "Floor monitor", width: 1920, height: 1080, x: 5120, y: 0, isPrimary: false },
];
const screen = (id: string, displayId: number | null | undefined, extra = {}) => ({
  id, key: "k".repeat(32), name: "Screen " + id, background: "#000000", elements: [], displayId, ...extra,
});

test("present opens each stage screen on its own monitor", () => {
  const plan = planPresentStageScreens([screen("a", 3), screen("b", 4), screen("c", null)], displays, [2], []);
  assert.deepEqual(plan.open, [
    { screenId: "a", title: "Screen a", displayId: 3 },
    { screenId: "b", title: "Screen b", displayId: 4 },
  ]);
  assert.deepEqual(plan.skipped, [{ screenId: "c", reason: "unassigned" }]);
});

test("present never covers the audience or a screen already there, but may use this computer's screen", () => {
  const plan = planPresentStageScreens(
    [screen("audience", 2), screen("laptop", 1), screen("first", 3), screen("second", 3), screen("busy", 4)],
    displays, [2], [{ screenId: "other", displayId: 4 }],
  );
  assert.deepEqual(plan.open.map((entry) => entry.screenId), ["laptop", "first"]);
  assert.deepEqual(plan.skipped, [
    { screenId: "audience", reason: "in-use" },
    { screenId: "second", reason: "in-use" },
    { screenId: "busy", reason: "in-use" },
  ]);
});

test("present skips screens turned off, already open, unassigned or unplugged", () => {
  const plan = planPresentStageScreens(
    [screen("off", 3, { withPresent: false }), screen("open", 3), screen("unset", undefined), screen("gone", 99)],
    displays, [], [{ screenId: "open", displayId: 3 }],
  );
  assert.deepEqual(plan.open, []);
  assert.deepEqual(plan.skipped, [
    { screenId: "unset", reason: "unassigned" },
    { screenId: "gone", reason: "unplugged" },
  ]);
});

test("present never covers any of the audience's monitors", () => {
  const plan = planPresentStageScreens([screen("left", 2), screen("right", 3), screen("band", 4)], displays, [2, 3], []);
  assert.deepEqual(plan.open.map((entry) => entry.screenId), ["band"]);
  assert.deepEqual(plan.skipped, [
    { screenId: "left", reason: "in-use" },
    { screenId: "right", reason: "in-use" },
  ]);
});

test("the audience's monitors count as soon as they are chosen, and only while plugged in", () => {
  assert.deepEqual(audienceDisplayIdsOf([3, 2], { displays }), [3, 2]);
  assert.deepEqual(audienceDisplayIdsOf([2, 99], { displays }), [2]);
  assert.deepEqual(audienceDisplayIdsOf([], { displays }), []);
  assert.deepEqual(audienceDisplayIdsOf(null, { displays }), [2]);
  assert.deepEqual(audienceDisplayIdsOf(null, { displays: displays.slice(0, 1) }), [1]);
  assert.deepEqual(audienceChoicesOf([2, 99], displays), [2, 99]);
});

test("the older single-monitor setting carries over", () => {
  assert.deepEqual(migrateOutputDisplayId(3), [3]);
  assert.deepEqual(migrateOutputDisplayId("none"), []);
  assert.equal(migrateOutputDisplayId("auto"), null);
  assert.equal(migrateOutputDisplayId("window"), null);
  assert.equal(migrateOutputDisplayId(undefined), null);
});

test("present never opens a livestream overlay or full slide on a monitor; they live in OBS", () => {
  const plan = planPresentStageScreens(
    [screen("stream", 3, { kind: "overlay" as const }), screen("slide", 3, { kind: "slide" as const }), screen("band", 4)], displays, [2], [],
  );
  assert.deepEqual(plan.open.map((entry) => entry.screenId), ["band"]);
  assert.deepEqual(plan.skipped, []);
});
