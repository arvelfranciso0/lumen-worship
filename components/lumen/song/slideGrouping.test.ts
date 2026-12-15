import { test } from "node:test";
import assert from "node:assert/strict";
import { groupSlides, sameGroupSlides } from "./slideGrouping.ts";

const SLIDES = ["Verse 1", "Verse 1", "Chorus", "Verse 2", "Chorus", "Bridge"].map((label) => ({ label }));

function summarize(groups: ReturnType<typeof groupSlides<{ label: string }>>) {
  return groups.map((group) => [group.label, group.items.map((item) => item.index)]);
}

test("by section groups consecutive slides with the same label", () => {
  assert.deepEqual(summarize(groupSlides(SLIDES, "section")), [
    ["Verse 1", [0, 1]],
    ["Chorus", [2]],
    ["Verse 2", [3]],
    ["Chorus", [4]],
    ["Bridge", [5]],
  ]);
});

test("by section type gathers each type in order of first appearance", () => {
  assert.deepEqual(summarize(groupSlides(SLIDES, "type")), [
    ["Verse", [0, 1, 3]],
    ["Chorus", [2, 4]],
    ["Bridge", [5]],
  ]);
});

test("no grouping keeps one list in song order", () => {
  assert.deepEqual(summarize(groupSlides(SLIDES, "none")), [["", [0, 1, 2, 3, 4, 5]]]);
});

test("unrecognized labels form their own type group", () => {
  const slides = [{ label: "Spoken word" }, { label: "Verse 1" }, { label: "Spoken word" }];
  assert.deepEqual(summarize(groupSlides(slides, "type")), [
    ["Spoken word", [0, 2]],
    ["Verse", [1]],
  ]);
});

test("a slide's group is every slide with its name, or its section type when grouped by type", () => {
  assert.deepEqual(sameGroupSlides(SLIDES, 2, "section"), { label: "Chorus", indexes: [2, 4] });
  assert.deepEqual(sameGroupSlides(SLIDES, 0, "none"), { label: "Verse 1", indexes: [0, 1] });
  assert.deepEqual(sameGroupSlides(SLIDES, 0, "type"), { label: "Verse", indexes: [0, 1, 3] });
  assert.deepEqual(sameGroupSlides(SLIDES, 9, "section"), { label: "", indexes: [] });
});
