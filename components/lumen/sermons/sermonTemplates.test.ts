import { test } from "node:test";
import assert from "node:assert/strict";
import { SERMON_TEMPLATE_LABELS, SERMON_TEMPLATES, sermonTemplateSlides } from "./sermonTemplates.ts";
import { LOOKS } from "../sampleLooks.ts";
import { MOTION_LOOKS } from "../media/motionBackgrounds.ts";
import { BACKGROUND_STYLE_LOOKS } from "./themeColors.ts";
import { DESIGNED_TEMPLATES } from "./designedTemplates.ts";
import { verseSize } from "./templateParts.ts";

const DETAILS = { title: "Grace Upon Grace", preacher: "Pastor Sam", date: "2026-12-14", series: "Advent" };

test("a blank sermon is one title slide in the default color", () => {
  const slides = sermonTemplateSlides(null, DETAILS, "#1a1a1a");
  assert.equal(slides.length, 1);
  assert.equal(slides[0].lookId, undefined);
  assert.deepEqual(slides[0].lines, ["Grace Upon Grace", "Pastor Sam"]);
  assert.ok(slides[0].textBoxes?.every((box) => box.color === "#1a1a1a"));
});

test("every template makes designed slides with the sermon's title first", () => {
  for (const template of SERMON_TEMPLATES) {
    const slides = sermonTemplateSlides(template.id, DETAILS, "#ffffff");
    assert.ok(slides.length >= 5, template.id);
    assert.ok(slides.every((section) => section.lookId && section.textBoxes && section.textBoxes.length > 0), template.id);
    assert.ok(slides[0].lines.includes("Grace Upon Grace"), template.id);
    const boxIds = slides.flatMap((section) => section.textBoxes!.map((box) => box.id));
    assert.equal(new Set(boxIds).size, boxIds.length, template.id);
    for (const box of slides.flatMap((section) => section.textBoxes!)) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 100.01 && box.y + box.h <= 100.01, template.id + " box inside the slide");
    }
  }
});

test("the series template heads its title slide with the series name", () => {
  const slides = sermonTemplateSlides("series", DETAILS, "#ffffff");
  assert.equal(slides[0].lines[0], "ADVENT");
});

test("table slides mirror their cells into the box text", () => {
  const table = sermonTemplateSlides("welcome", DETAILS, "#ffffff").flatMap((section) => section.textBoxes!).find((box) => box.table);
  assert.ok(table);
  assert.equal(table.text, "Day | Event | Time");
});

test("labelled list items start bold", () => {
  const context = sermonTemplateSlides("study", DETAILS, "#ffffff").find((section) => section.label === "Context")!;
  const list = context.textBoxes!.find((box) => box.text.startsWith("Author:"))!;
  assert.deepEqual(list.runs?.[0], { start: 0, end: 7, bold: true });
});

test("template ids are unique", () => {
  const ids = SERMON_TEMPLATES.map((template) => template.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("designed templates draw their layouts with shapes", () => {
  for (const template of DESIGNED_TEMPLATES) {
    const slides = sermonTemplateSlides(template.id, DETAILS, "#ffffff");
    assert.ok(slides[0].textBoxes!.some((box) => box.shape && box.shape !== "rect"), template.id + " title has a shape");
  }
});

test("long verses get a smaller size", () => {
  assert.equal(verseSize("x".repeat(250), 5), 4.25);
  assert.equal(verseSize("x".repeat(120), 5), 5);
});

test("every label has at least ten templates, and every template has a label", () => {
  for (const label of SERMON_TEMPLATE_LABELS) {
    assert.ok(SERMON_TEMPLATES.filter((template) => template.label === label).length >= 10, label);
  }
  assert.ok(SERMON_TEMPLATES.every((template) => SERMON_TEMPLATE_LABELS.includes(template.label)));
});

test("every template's backgrounds are built-in looks", () => {
  const known = new Set([...LOOKS, ...MOTION_LOOKS, ...BACKGROUND_STYLE_LOOKS].map((look) => look.id));
  for (const template of SERMON_TEMPLATES) {
    for (const section of sermonTemplateSlides(template.id, DETAILS, "#ffffff")) assert.ok(known.has(section.lookId!), template.id + " " + section.lookId);
  }
});
