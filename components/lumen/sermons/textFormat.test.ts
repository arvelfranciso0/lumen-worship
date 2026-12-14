import { test } from "node:test";
import assert from "node:assert/strict";
import type { SlideTextBox } from "../data.ts";
import {
  alignWholeBox, caseTextRange, formatTextRange, formatWholeBox, paragraphSummary, rangeFormat, wholeBoxFormat, withRichValue,
} from "./textFormat.ts";

const box = (extra: Partial<SlideTextBox> = {}): SlideTextBox => ({
  id: "b", text: "Hello world", x: 0, y: 0, w: 50, h: 20, fontSize: 6, align: "center", color: "#ffffff", ...extra,
});

test("bold on part of the text makes a run, not a bold box", () => {
  const result = formatTextRange(box(), null, 6, 11, (shown) => ({ ...shown, bold: true }));
  assert.equal(result.bold, undefined);
  assert.deepEqual(result.runs, [{ bold: true, start: 6, end: 11 }]);
  assert.equal(rangeFormat(result, null, 6, 11).bold, true);
  assert.equal(rangeFormat(result, null, 0, 11).bold, false);
});

test("formatting all of the text changes the box and drops runs that now match it", () => {
  const partly = formatTextRange(box(), null, 0, 5, (shown) => ({ ...shown, italic: true }));
  const whole = formatWholeBox(partly, null, (shown) => ({ ...shown, italic: true }));
  assert.equal(whole.italic, true);
  assert.equal(whole.runs, undefined);
  assert.equal(wholeBoxFormat(whole, null).italic, true);
});

test("a range format with base set clears runs back to the box", () => {
  const partly = formatTextRange(box(), null, 0, 5, (shown) => ({ ...shown, bold: true, color: "#ff0000" }));
  const cleared = formatTextRange(partly, null, 0, 3, (shown, base) => ({ ...(base ?? {}), fontSize: shown.fontSize }));
  assert.deepEqual(cleared.runs, [{ bold: true, color: "#ff0000", start: 3, end: 5 }]);
});

test("table cells keep their own runs and case changes keep runs in place", () => {
  const table = box({ text: "", table: [["one two", "three"], ["", ""]] });
  const styled = formatTextRange(table, { row: 0, column: 0 }, 4, 7, (shown) => ({ ...shown, underline: true }));
  assert.deepEqual(styled.cellRuns?.[0]?.[0], [{ underline: true, start: 4, end: 7 }]);
  const upper = caseTextRange(styled, { row: 0, column: 0 }, 0, 7, "upper");
  assert.equal(upper.table?.[0]?.[0], "ONE TWO");
  assert.deepEqual(upper.cellRuns?.[0]?.[0], [{ underline: true, start: 4, end: 7 }]);
  const plain = withRichValue(upper, { row: 0, column: 0 }, { text: "x" });
  assert.equal(plain.cellRuns, undefined);
});

test("aligning a whole box removes line alignments", () => {
  const lines = box({ text: "a\nb", paragraphs: [{ align: "left" }, { align: "right", bullet: "disc" }] });
  const aligned = alignWholeBox(lines, "justify");
  assert.equal(aligned.align, "justify");
  assert.deepEqual(aligned.paragraphs, [{}, { bullet: "disc" }]);
  assert.equal(paragraphSummary(aligned, { first: 1, last: 1 }).bullet, "disc");
  assert.equal(paragraphSummary(aligned, null).bullet, undefined);
});
