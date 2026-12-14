import { test } from "node:test";
import assert from "node:assert/strict";
import type { SlideTextBox } from "../data";
import {
  canGroup, canUngroup, groupBoxes, groupMemberIds, scaleIntoBounds, selectedGroupId, ungroupBoxes, withNewGroupIds,
  withoutLoneGroups, withWholeGroups,
} from "./slideGroups.ts";

const box = (id: string, extra: Partial<SlideTextBox> = {}): SlideTextBox => ({
  id, text: id, x: 10, y: 10, w: 20, h: 10, fontSize: 5, align: "left", color: "#ffffff", ...extra,
});

test("grouping stacks the boxes together where the topmost one was", () => {
  const boxes = [box("a"), box("b"), box("c"), box("d")];
  const result = groupBoxes(boxes, ["a", "c"]);
  assert.deepEqual(result.boxes.map((each) => each.id), ["b", "a", "c", "d"]);
  const groupId = result.boxes[1].groupId;
  assert.ok(groupId);
  assert.equal(result.boxes[2].groupId, groupId);
  assert.equal(result.boxes[0].groupId, undefined);
  assert.deepEqual(groupMemberIds(result.boxes, "c"), ["a", "c"]);
});

test("grouping a group with another box takes the whole group in", () => {
  const boxes = [box("a", { groupId: "g1" }), box("b", { groupId: "g1" }), box("c")];
  assert.deepEqual(withWholeGroups(boxes, ["a", "c"]), ["a", "b", "c"]);
  const result = groupBoxes(boxes, ["a", "c"]);
  assert.equal(new Set(result.boxes.map((each) => each.groupId)).size, 1);
  assert.notEqual(result.boxes[0].groupId, "g1");
});

test("group and ungroup are offered only when they'd change something", () => {
  const boxes = [box("a", { groupId: "g1" }), box("b", { groupId: "g1" }), box("c")];
  assert.equal(canGroup(boxes, ["a", "b"]), false);
  assert.equal(canGroup(boxes, ["c"]), false);
  assert.equal(canGroup(boxes, ["a", "c"]), true);
  assert.equal(canUngroup(boxes, ["c"]), false);
  assert.equal(canUngroup(boxes, ["a"]), true);
  assert.equal(selectedGroupId(boxes, ["a", "b"]), "g1");
  assert.equal(selectedGroupId(boxes, ["a"]), null);
});

test("ungrouping frees every box of the group", () => {
  const boxes = [box("a", { groupId: "g1" }), box("b", { groupId: "g1" }), box("c", { groupId: "g2" }), box("d", { groupId: "g2" })];
  const result = ungroupBoxes(boxes, ["b"]);
  assert.deepEqual(result.memberIds, ["a", "b"]);
  assert.deepEqual(result.boxes.map((each) => each.groupId), [undefined, undefined, "g2", "g2"]);
  assert.equal("groupId" in result.boxes[0], false);
});

test("a group left with one box is no group", () => {
  const boxes = [box("a", { groupId: "g1" }), box("b")];
  assert.deepEqual(groupMemberIds(boxes, "a"), ["a"]);
  assert.equal(withoutLoneGroups(boxes)[0].groupId, undefined);
});

test("copies get a group of their own", () => {
  const copies = withNewGroupIds([box("a", { groupId: "g1" }), box("b", { groupId: "g1" }), box("c", { groupId: "g2" })]);
  assert.ok(copies[0].groupId && copies[0].groupId !== "g1");
  assert.equal(copies[0].groupId, copies[1].groupId);
  assert.equal(copies[2].groupId, undefined);
});

test("a group stretches with each box keeping its place", () => {
  const scaled = scaleIntoBounds(box("a", { x: 20, y: 20, w: 10, h: 10 }), { x: 10, y: 10, w: 40, h: 20 }, { x: 10, y: 10, w: 80, h: 40 });
  assert.deepEqual([scaled.x, scaled.y, scaled.w, scaled.h], [30, 30, 20, 20]);
});
