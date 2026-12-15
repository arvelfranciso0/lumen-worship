import { test } from "node:test";
import assert from "node:assert/strict";
import {
  designFromPlain, linesFromTextBoxes, newTextBox, nextBoxTop, resizeBoxFrom, slideFromLayout, textBoxesFromLines, textPieces,
} from "./slideDesign.ts";

test("a plain slide becomes one centered box holding all its lines", () => {
  const [box] = textBoxesFromLines(["Hope that holds", "Hebrews 6:19"]);
  assert.equal(box.text, "Hope that holds\nHebrews 6:19");
  assert.equal(box.align, "center");
  assert.equal(textBoxesFromLines([""]).length, 1);
});

test("a designed slide's words read top to bottom, then left to right", () => {
  const lines = linesFromTextBoxes([
    newTextBox({ text: "Footer", y: 80 }),
    newTextBox({ text: "Right", x: 60, y: 10 }),
    newTextBox({ text: "Left\nsecond line  ", x: 5, y: 10 }),
    newTextBox({ text: "   ", y: 50 }),
  ]);
  assert.deepEqual(lines, ["Left", "second line", "Right", "Footer"]);
  assert.deepEqual(linesFromTextBoxes([]), [""]);
  assert.deepEqual(linesFromTextBoxes([newTextBox({ text: "Words" }), newTextBox({ text: "" }), newTextBox({ text: "\u200b" })]), ["Words"]);
});

test("new boxes get their own ids", () => {
  assert.notEqual(newTextBox().id, newTextBox().id);
});

test("words in double brackets are blanks, numbered in order", () => {
  assert.deepEqual(textPieces("Saved by [[grace]] through [[faith]]"), [
    { text: "Saved by ", blankIndex: null, start: 0 },
    { text: "grace", blankIndex: 0, start: 11 },
    { text: " through ", blankIndex: null, start: 18 },
    { text: "faith", blankIndex: 1, start: 29 },
  ]);
  assert.deepEqual(textPieces("[Chorus] [[ ]]x"), [
    { text: "[Chorus] ", blankIndex: null, start: 0 }, { text: " ", blankIndex: 0, start: 11 }, { text: "x", blankIndex: null, start: 14 },
  ]);
  assert.deepEqual(textPieces(""), []);
});

test("stage screens and search get blanks filled in", () => {
  assert.deepEqual(linesFromTextBoxes([newTextBox({ text: "Saved by [[grace]]" })]), ["Saved by grace"]);
  assert.deepEqual(linesFromTextBoxes([newTextBox({ text: "one\u000btwo\nthree" })]), ["one", "two", "three"]);
});

test("a plain slide's box hugs its text, and new boxes go underneath", () => {
  const [box] = textBoxesFromLines(["One line"]);
  assert.equal(box.h, 17);
  assert.equal(box.y, 42);
  assert.equal(nextBoxTop([box], 16), 61);
  assert.equal(nextBoxTop([newTextBox({ y: 70, h: 20 })], 16), 44);
  assert.equal(nextBoxTop([], 16), 42);
});

test("a box resizes from any edge and stays on the slide", () => {
  const box = newTextBox({ x: 20, y: 20, w: 40, h: 20 });
  assert.deepEqual(pick(resizeBoxFrom(box, { left: true }, -5, 0)), { x: 15, y: 20, w: 45, h: 20 });
  assert.deepEqual(pick(resizeBoxFrom(box, { top: true, right: true }, 10, 5)), { x: 20, y: 25, w: 50, h: 15 });
  assert.deepEqual(pick(resizeBoxFrom(box, { left: true }, 80, 0)), { x: 56, y: 20, w: 4, h: 20 });
  assert.deepEqual(pick(resizeBoxFrom(box, { bottom: true, right: true }, 90, 90)), { x: 20, y: 20, w: 80, h: 80 });
});

function pick(box: { x: number; y: number; w: number; h: number }) {
  return { x: box.x, y: box.y, w: box.w, h: box.h };
}

test("a new slide's layout gives empty boxes with placeholders", () => {
  const slide = slideFromLayout("title", "Title");
  assert.equal(slide.textBoxes?.length, 2);
  assert.equal(slide.textBoxes?.[0].placeholder, "Click to add title");
  assert.ok(slide.textBoxes?.every((box) => box.text === ""));
  assert.deepEqual(slideFromLayout("blank", "Blank").textBoxes, []);
});

test("a plain verse slide turns into a text box plus its reference line", () => {
  const boxes = designFromPlain({ label: "John 3:16", lines: ["For God so loved the world"], caption: "John 3:16 KJV" });
  assert.deepEqual(boxes.map((box) => box.text), ["For God so loved the world", "John 3:16 KJV"]);
  assert.deepEqual(designFromPlain({ label: "", lines: [""] }), []);
});
