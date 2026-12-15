import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, SlideTextBox } from "../data";
import { masterOf, slideFromMaster } from "./slideMaster.ts";

const box = (text: string, fontSize: number, color: string, extra: Partial<SlideTextBox> = {}): SlideTextBox =>
  ({ id: text, text, x: 0, y: 0, w: 50, h: 20, fontSize, align: "left", color, ...extra });
const slide = (lookId: string | undefined, boxes: SlideTextBox[], colorScheme?: string): Section =>
  ({ label: "Slide", lines: [""], ...(lookId ? { lookId } : {}), ...(colorScheme ? { colorScheme } : {}), textBoxes: boxes });

test("the master is what most slides share", () => {
  const sections = [
    slide("navy", [box("Grace", 11, "#ffffff", { font: "playfair" }), box("Pastor Sam", 5.5, "#e3b448")], "gold"),
    slide("navy", [box("Point one", 8, "#ffffff", { font: "playfair" }), box("Saved by grace through faith, not by works", 5, "#dfe6f0", { font: "inter" })], "gold"),
    slide("navy", [box("Point two", 8, "#ffffff", { font: "playfair" }), box("A long quote in the title font, set in italics", 5, "#ffffff", { font: "playfair" }), box("Walk in it", 5, "#dfe6f0", { font: "inter" })], "gold"),
    slide("page-1", [], undefined),
    slide("dawn", [box("Closing", 8, "#111111")], "blue"),
  ];
  const master = masterOf(sections, "#ffffff", (lookId) => lookId.startsWith("page"));
  assert.equal(master.lookId, "navy");
  assert.equal(master.colorScheme, "gold");
  assert.deepEqual(master.title, { color: "#ffffff", font: "playfair" });
  assert.deepEqual(master.body, { color: "#dfe6f0", font: "inter" });
});

test("shapes, tables and pictures don't set the text, and a plain sermon gets the theme's text color", () => {
  const sections = [slide(undefined, [box("", 8, "#ff0000", { shape: "ellipse", fill: "#ff0000" }), box("", 4, "#00ff00", { table: [["a"]] })])];
  const master = masterOf(sections, "#1a1a1a");
  assert.equal(master.lookId, undefined);
  assert.deepEqual(master.title, { color: "#1a1a1a" });
  assert.deepEqual(master.body, { color: "#1a1a1a" });
});

test("a new slide takes the master's background, scheme and title and body text", () => {
  const master = { lookId: "navy", colorScheme: "gold", title: { color: "#ffffff", font: "playfair" as const }, body: { color: "#dfe6f0" } };
  const added = slideFromMaster("titleContent", "Slide 3", master);
  assert.equal(added.lookId, "navy");
  assert.equal(added.colorScheme, "gold");
  assert.deepEqual(added.textBoxes?.map((made) => [made.color, made.font ?? null, made.text]), [["#ffffff", "playfair", ""], ["#dfe6f0", null, ""]]);
  assert.equal(slideFromMaster("blank", "Slide 4", master).lookId, "navy");
});
