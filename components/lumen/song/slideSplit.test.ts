import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, SlideTextBox } from "../data";
import { canSplitSection, splitSection } from "./slideSplit.ts";

const BOX: SlideTextBox = {
  id: "box-1", text: "Bless the Lord\nO my soul\nWorship His holy name\nSing like never before",
  x: 10, y: 20, w: 80, h: 60, fontSize: 8, align: "center", bold: false, italic: false, color: "#ffffff",
  runs: [{ start: 15, end: 24, bold: true }, { start: 25, end: 46, italic: true }],
  paragraphs: [{}, {}, { align: "left" }, {}],
};

test("a plain slide splits its lines and chords and keeps its design", () => {
  const section: Section = {
    label: "Chorus", lines: ["one", "two", "three"], lineChords: [[{ at: 0, chord: "G" }], [], [{ at: 0, chord: "C" }]],
    lookId: "aurora", note: "slow", transition: { type: "fade", durationMs: 600 },
  };
  const halves = splitSection(section);
  assert.ok(halves);
  const [first, second] = halves;
  assert.deepEqual(first.lines, ["one", "two"]);
  assert.deepEqual(second.lines, ["three"]);
  assert.deepEqual(second.lineChords, [[{ at: 0, chord: "C" }]]);
  assert.equal(second.lookId, "aurora");
  assert.deepEqual(second.transition, section.transition);
  assert.equal(splitSection(section, 1)?.[0].lines.length, 1);
});

test("a one-line slide can't be split", () => {
  const section: Section = { label: "Tag", lines: ["Amen"] };
  assert.equal(canSplitSection(section), false);
  assert.equal(splitSection(section), null);
});

test("a designed slide splits its lyrics box, keeping formatting and the other boxes", () => {
  const title: SlideTextBox = { ...BOX, id: "box-title", text: "Chorus", runs: undefined, paragraphs: undefined };
  const section: Section = {
    label: "Chorus", lines: [], textBoxes: [title, BOX], lookId: "aurora",
    animations: [{ id: "anim-1", boxId: "box-1", kind: "entrance", effect: "fade", start: "click", durationMs: 500, delayMs: 0 }],
  };
  assert.equal(canSplitSection(section), true);
  const [first, second] = splitSection(section) ?? [];
  assert.ok(first && second);

  const firstBox = first.textBoxes?.find((box) => box.id === "box-1");
  assert.equal(firstBox?.text, "Bless the Lord\nO my soul");
  assert.deepEqual(firstBox?.runs, [{ start: 15, end: 24, bold: true }]);
  assert.deepEqual(first.lines, ["Chorus", "Bless the Lord", "O my soul"]);

  const secondBox = second.textBoxes?.find((box) => box.text.startsWith("Worship"));
  assert.equal(secondBox?.text, "Worship His holy name\nSing like never before");
  assert.deepEqual(secondBox?.runs, [{ start: 0, end: 21, italic: true }]);
  assert.deepEqual(secondBox?.paragraphs, [{ align: "left" }]);
  assert.notEqual(secondBox?.id, "box-1");
  assert.equal(second.textBoxes?.length, 2);
  assert.equal(second.animations?.[0].boxId, secondBox?.id);
  assert.equal(second.lookId, "aurora");
});
