import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, SlideTextBox } from "../data";
import { carrySectionExtras, matchSectionsByLabel, mergeLyricsIntoSlides } from "./sectionMatching.ts";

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

const box = (id: string, text: string, y: number): SlideTextBox => ({ id, text, x: 10, y, w: 80, h: 10, fontSize: 6, align: "center", color: "#ffffff" });

test("mergeLyricsIntoSlides keeps a slide's design and puts new words in its boxes", () => {
  const designed: Section = {
    label: "Chorus", lines: ["My chains", "are gone"], lookId: "aurora", transition: { type: "fade", durationMs: 300 },
    textBoxes: [box("title", "My chains", 10), box("body", "are gone", 50)],
  };
  const [sameCount] = mergeLyricsIntoSlides([designed], [{ label: "Chorus", lines: ["My chains", "are gone now"] }]);
  assert.equal(sameCount.lookId, "aurora");
  assert.deepEqual(sameCount.textBoxes?.map((textBox) => textBox.text), ["My chains", "are gone now"]);
  assert.equal(sameCount.textBoxes?.[0], designed.textBoxes?.[0]);

  const [moreLines] = mergeLyricsIntoSlides([designed], [{ label: "Chorus", lines: ["My chains", "are gone", "I've been set free"] }]);
  assert.equal(moreLines.textBoxes, undefined);
  assert.equal(moreLines.lookId, "aurora");
});

test("mergeLyricsIntoSlides fills a one-box slide with any number of lines and takes chords from the lyrics", () => {
  const designed: Section = { label: "Verse 1", lines: ["Amazing grace"], textBoxes: [box("only", "Amazing grace", 30)] };
  const [merged] = mergeLyricsIntoSlides([designed], [
    { label: "Verse 1", lines: ["Amazing grace", "how sweet"], lineChords: [[{ at: 0, chord: "G" }], []] },
  ]);
  assert.equal(merged.textBoxes?.[0].text, "Amazing grace\nhow sweet");
  assert.deepEqual(merged.lineChords, [[{ at: 0, chord: "G" }], []]);
  const [added] = mergeLyricsIntoSlides([designed], [{ label: "Bridge", lines: ["New"] }]);
  assert.deepEqual(added, { label: "Bridge", lines: ["New"] });
});
