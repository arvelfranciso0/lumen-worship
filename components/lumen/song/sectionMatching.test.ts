import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section } from "../data";
import { carrySectionExtras, matchSectionsByLabel } from "./sectionMatching.ts";

const section = (label: string, lines: string[], extras: Partial<Section> = {}): Section => ({ label, lines, ...extras });

test("matches the k-th occurrence of each label", () => {
  const previous = [section("Verse 1", ["a"]), section("Chorus", ["c"]), section("Verse 2", ["b"]), section("Chorus", ["c"])];
  const next = [section("Verse 1", ["a"]), section("Chorus", ["c"]), section("Verse 2", ["b"]), section("Chorus", ["c"])];
  assert.deepEqual(matchSectionsByLabel(previous, next), [0, 1, 2, 3]);
});

test("inserted sections get no match and do not shift the others", () => {
  const previous = [section("Verse 1", ["a"]), section("Chorus", ["c"])];
  const next = [section("Intro", ["i"]), section("Verse 1", ["a"]), section("Chorus", ["c"])];
  assert.deepEqual(matchSectionsByLabel(previous, next), [null, 0, 1]);
});

test("removed sections are dropped from the mapping", () => {
  const previous = [section("Verse 1", ["a"]), section("Bridge", ["b"]), section("Chorus", ["c"])];
  const next = [section("Verse 1", ["a"]), section("Chorus", ["c"])];
  assert.deepEqual(matchSectionsByLabel(previous, next), [0, 2]);
});

test("carries background and note, and keeps highlights only for unchanged lines", () => {
  const highlights = [[{ start: 0, end: 1, color: "#ff0" }]];
  const previous = [
    section("Verse 1", ["same"], { lookId: "navy", note: "slow", lineHighlights: highlights }),
    section("Chorus", ["old words"], { lookId: "ember", lineHighlights: highlights }),
  ];
  const next = [section("Verse 1", ["same"]), section("Chorus", ["new words"]), section("Tag", ["t"])];
  const carried = carrySectionExtras(previous, next, matchSectionsByLabel(previous, next));
  assert.deepEqual(carried, [
    section("Verse 1", ["same"], { lookId: "navy", note: "slow", lineHighlights: highlights }),
    section("Chorus", ["new words"], { lookId: "ember" }),
    section("Tag", ["t"]),
  ]);
});
