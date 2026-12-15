import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, SlideTextBox } from "../data";
import {
  BACKGROUND_STYLE_LOOKS, backgroundStylesOf, colorSchemeById, recolorBox, recolorSections, schemeOfSections, shapeColorsOf, themeColorRow,
} from "./themeColors.ts";

const office = colorSchemeById("office");
const green = colorSchemeById("green");
const box = (extra: Partial<SlideTextBox>): SlideTextBox => ({ id: "b", text: "Hi", x: 0, y: 0, w: 10, h: 10, fontSize: 5, align: "left", color: "#ffffff", ...extra });

test("recoloring swaps accents, their outline shades and light fills, and leaves other colors", () => {
  const shaped = box({ fill: "#4472C4", outlineColor: "#2f528f", runs: [{ start: 0, end: 1, color: "#ed7d31" }, { start: 1, end: 2, bold: true }] });
  const recolored = recolorBox(shaped, office, green);
  assert.equal(recolored.fill, green.accents[0]);
  assert.equal(recolored.outlineColor, shapeColorsOf(green)[0].dark);
  assert.equal(recolored.runs?.[0].color, green.accents[1]);
  assert.deepEqual(recolored.runs?.[1], { start: 1, end: 2, bold: true });
  assert.equal(recolored.color, "#ffffff");
  assert.equal("fill" in recolorBox(box({}), office, green), false);
});

test("recoloring tables reaches cell shading, cell colors and cell runs", () => {
  const table = box({ table: [["a"]], fill: "#4472c4", cellFills: [["#ffc000"]], cellStyles: [[{ color: "#70ad47" }]], cellRuns: [[[{ start: 0, end: 1, color: "#5b9bd5" }]]] });
  const recolored = recolorBox(table, office, green);
  assert.equal(recolored.cellFills?.[0][0], green.accents[3]);
  assert.equal(recolored.cellStyles?.[0][0].color, green.accents[5]);
  assert.equal(recolored.cellRuns?.[0][0][0].color, green.accents[4]);
});

test("slides take the new scheme, imported pages keep theirs, and background styles follow", () => {
  const sections: Section[] = [
    { label: "One", lines: [], textBoxes: [box({ fill: "#4472c4" })], lookId: "style-office-3" },
    { label: "Page", lines: [], lookId: "page-1", textBoxes: [box({ fill: "#4472c4" })] },
  ];
  const recolored = recolorSections(sections, green, (lookId) => lookId.startsWith("page-"));
  assert.equal(recolored[0].colorScheme, "green");
  assert.equal(recolored[0].textBoxes?.[0].fill, green.accents[0]);
  assert.equal(recolored[0].lookId, "style-green-3");
  assert.equal(recolored[1], sections[1]);
  assert.equal(schemeOfSections(recolored).id, "green");
  assert.equal(schemeOfSections([{ label: "", lines: [] }]).id, "office");
});

test("a scheme recolored twice goes back the way it came", () => {
  const start = [{ label: "One", lines: [], textBoxes: [box({ fill: "#ed7d31" })] }];
  const there = recolorSections(start, green, () => false);
  const back = recolorSections(there, office, () => false);
  assert.equal(back[0].textBoxes?.[0].fill, "#ed7d31");
});

test("each scheme has twelve background styles, the light ones marked light", () => {
  const styles = backgroundStylesOf(green);
  assert.equal(styles.length, 12);
  assert.deepEqual(styles.map((look) => look.id.split("-").pop()), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  assert.equal(styles[0].light, true);
  assert.equal(styles[3].light, undefined);
  assert.equal(new Set(BACKGROUND_STYLE_LOOKS.map((look) => look.id)).size, BACKGROUND_STYLE_LOOKS.length);
  assert.equal(themeColorRow(green).length, 10);
});
