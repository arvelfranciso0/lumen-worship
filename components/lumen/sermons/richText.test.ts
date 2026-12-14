import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjustForEdit, changeCase, cleanParagraphs, cleanRuns, listMarkers, normalizeRuns, paragraphSpan, reformatParagraphs, replaceRange,
  restyleAll, restyleRange, segmentsOf, stepSizeInPoints, styleOver, summarizeStyle, wordAround, type RichValue,
} from "./richText.ts";

const base = { bold: false, italic: false, color: "#ffffff", fontSize: 8 };

test("bolding part of the text makes one run, and only that part shows bold", () => {
  const runs = restyleRange(undefined, 11, base, 6, 11, (shown) => ({ ...shown, bold: true }));
  assert.deepEqual(runs, [{ bold: true, start: 6, end: 11 }]);
  const value: RichValue = { text: "Amazing grace", runs };
  assert.equal(summarizeStyle(value, base, 6, 11).bold, true);
  assert.equal(summarizeStyle(value, base, 0, 11).bold, false);
});

test("unbolding the middle of a bold run splits it, and neighbours with the same style join", () => {
  const bold = restyleRange(undefined, 10, base, 0, 10, (shown) => ({ ...shown, bold: true }));
  const split = restyleRange(bold, 10, base, 3, 6, (shown) => ({ ...shown, bold: false }));
  assert.deepEqual(split, [{ bold: true, start: 0, end: 3 }, { bold: true, start: 6, end: 10 }]);
  assert.deepEqual(restyleRange(split, 10, base, 3, 6, (shown) => ({ ...shown, bold: true })), [{ bold: true, start: 0, end: 10 }]);
});

test("a style equal to the box's is not kept in a run", () => {
  assert.deepEqual(styleOver({ ...base, bold: false, color: "#FFFFFF" }, base), {});
  assert.equal(normalizeRuns([{ start: 0, end: 4 }], 10), undefined);
});

test("restyling all of the text moves the change to the box and drops it from runs", () => {
  const runs = [{ bold: true, start: 0, end: 4 }, { color: "#ff0000", start: 4, end: 8 }];
  const result = restyleAll(runs, 10, base, (shown) => ({ ...shown, bold: true }));
  assert.equal(result.base.bold, true);
  assert.deepEqual(result.runs, [{ color: "#ff0000", start: 4, end: 8 }]);
  const bigger = restyleAll([{ fontSize: 10, start: 0, end: 2 }], 4, base, (shown) => ({ ...shown, fontSize: (shown.fontSize ?? 8) * 2 }));
  assert.deepEqual(bigger, { base: { ...base, fontSize: 16 }, runs: [{ fontSize: 20, start: 0, end: 2 }] });
});

test("typed letters take the style of the letter before them; deleting shrinks the run", () => {
  const value: RichValue = { text: "Lord", runs: [{ bold: true, start: 0, end: 4 }] };
  const typed = adjustForEdit(value, "Lords", null, 5);
  assert.deepEqual(typed.runs, [{ bold: true, start: 0, end: 5 }]);
  const before = adjustForEdit(value, "Our Lord", null, 4);
  assert.deepEqual(before.runs, [{ bold: true, start: 0, end: 8 }]);
  const plainFirst = adjustForEdit({ text: "a Lord", runs: [{ bold: true, start: 2, end: 6 }] }, "ab Lord", null, 2);
  assert.deepEqual(plainFirst.runs, [{ bold: true, start: 3, end: 7 }]);
  assert.deepEqual(adjustForEdit(value, "Lr", null, 1).runs, [{ bold: true, start: 0, end: 2 }]);
});

test("repeated letters use the caret to find where the typing went", () => {
  const value: RichValue = { text: "aa", runs: [{ bold: true, start: 1, end: 2 }] };
  assert.deepEqual(adjustForEdit(value, "aaa", null, 1).runs, [{ bold: true, start: 2, end: 3 }]);
  assert.deepEqual(adjustForEdit(value, "aaa", null, 3).runs, [{ bold: true, start: 1, end: 3 }]);
});

test("a pending style goes to the typed letters only", () => {
  const typed = adjustForEdit({ text: "Hi " }, "Hi you", { italic: true }, 6);
  assert.deepEqual(typed.runs, [{ italic: true, start: 3, end: 6 }]);
});

test("Enter copies the line's format to the new line; joining lines keeps the first one's", () => {
  const value: RichValue = { text: "One\nTwo", paragraphs: [{ bullet: "disc" }, { align: "right" }] };
  const split = adjustForEdit(value, "One\n\nTwo", null, 4);
  assert.deepEqual(split.paragraphs, [{ bullet: "disc" }, { bullet: "disc" }, { align: "right" }]);
  const joined = adjustForEdit(value, "OneTwo", null, 3);
  assert.deepEqual(joined.paragraphs, [{ bullet: "disc" }]);
});

test("replacing a selection takes its first letter's style", () => {
  const value: RichValue = { text: "Holy God", runs: [{ color: "#ff0000", start: 5, end: 8 }] };
  const replaced = replaceRange(value, 5, 8, "Lord");
  assert.equal(replaced.text, "Holy Lord");
  assert.deepEqual(replaced.runs, [{ color: "#ff0000", start: 5, end: 9 }]);
  const withBreak = replaceRange({ text: "ab", paragraphs: [{ bullet: "number" }] }, 1, 1, "\n");
  assert.deepEqual(withBreak.paragraphs, [{ bullet: "number" }, { bullet: "number" }]);
});

test("segments cover the range with and without runs", () => {
  assert.deepEqual(segmentsOf([{ bold: true, start: 2, end: 4 }], 0, 6), [
    { start: 0, end: 2, style: {} }, { start: 2, end: 4, style: { bold: true } }, { start: 4, end: 6, style: {} },
  ]);
});

test("a caret inside a word picks the word; at its edge or between words it picks nothing", () => {
  assert.deepEqual(wordAround("Amazing grace", 3), { start: 0, end: 7 });
  assert.equal(wordAround("Amazing grace", 7), null);
  assert.equal(wordAround("Amazing grace", 0), null);
});

test("the ribbon shows a value only when the selection agrees; a caret shows the letter before it", () => {
  const value: RichValue = { text: "ab\ncd", runs: [{ fontSize: 12, start: 0, end: 2 }] };
  assert.equal(summarizeStyle(value, base, 0, 2).fontSize, 12);
  assert.equal(summarizeStyle(value, base, 0, 5).fontSize, undefined);
  assert.equal(summarizeStyle(value, base, 2, 2).fontSize, 12);
  assert.equal(summarizeStyle(value, base, 3, 3).fontSize, 8);
});

test("lines touched by a selection, and changing their format", () => {
  assert.deepEqual(paragraphSpan("a\nb\nc", 2, 4), { first: 1, last: 2 });
  assert.deepEqual(reformatParagraphs({ text: "a\nb\nc" }, 1, 2, (format) => ({ ...format, bullet: "disc" })), [{}, { bullet: "disc" }, { bullet: "disc" }]);
  assert.equal(reformatParagraphs({ text: "a\nb", paragraphs: [{ bullet: "disc" }] }, 0, 1, () => ({})), undefined);
});

test("numbering counts per level and restarts after a plain line", () => {
  assert.deepEqual(listMarkers([
    { bullet: "number" }, { bullet: "number" }, { bullet: "lowerLetter", level: 1 }, { bullet: "lowerLetter", level: 1 },
    { bullet: "number" }, {}, { bullet: "upperRoman" }, { bullet: "disc" },
  ]), ["1.", "2.", "a.", "b.", "3.", "", "I.", "•"]);
});

test("change case keeps the length and touches only the selection", () => {
  assert.equal(changeCase("amazing grace. how sweet", 0, 24, "sentence"), "Amazing grace. How sweet");
  assert.equal(changeCase("amazing grace", 0, 13, "title"), "Amazing Grace");
  assert.equal(changeCase("Amazing Grace", 8, 13, "upper"), "Amazing GRACE");
  assert.equal(changeCase("Amazing", 0, 7, "toggle"), "aMAZING");
  assert.equal(changeCase("straße", 0, 6, "upper").length, 6);
});

test("font sizes step through PowerPoint's list in points", () => {
  const eighteen = 18 / 5.4;
  assert.equal(Math.round(stepSizeInPoints(eighteen, 1, 1, 40) * 5.4), 20);
  assert.equal(Math.round(stepSizeInPoints(eighteen, -1, 1, 40) * 5.4), 16);
  assert.equal(stepSizeInPoints(40, 1, 1, 40), 40);
});

test("runs and paragraphs from a file keep only valid values", () => {
  assert.deepEqual(cleanRuns([{ start: 0, end: 3, bold: true, color: "red" }, { start: 2, end: 99, italic: "yes" }, "x"], 5), [{ bold: true, start: 0, end: 3 }]);
  assert.deepEqual(cleanParagraphs([{ bullet: "disc", level: 3 }, { bullet: "nope", align: "justify" }], 2), [{ bullet: "disc", level: 3 }, { align: "justify" }]);
});
