import { test } from "node:test";
import assert from "node:assert/strict";
import { newTextBox } from "./slideDesign.ts";
import { alignBoxes, newTableBox, tableText, textOn } from "./slideShapes.ts";

test("alignBoxes lines one box up with the slide and several with their outline", () => {
  const first = newTextBox({ id: "a", x: 10, y: 10, w: 20, h: 10 });
  const second = newTextBox({ id: "b", x: 40, y: 30, w: 30, h: 20 });
  assert.equal(alignBoxes([first], ["a"], "right")[0].x, 80);
  assert.equal(alignBoxes([first], ["a"], "middle")[0].y, 45);
  const aligned = alignBoxes([first, second], ["a", "b"], "bottom");
  assert.deepEqual(aligned.map((box) => box.y), [40, 30]);
});

test("tables mirror their cells as text, one row a line", () => {
  assert.equal(tableText([["Point", "Verse"], ["Hope", ""], ["", ""]]), "Point | Verse\nHope");
  const table = newTableBox(3, 4, "#ffffff");
  assert.equal(table.table?.length, 3);
  assert.equal(table.table?.[0].length, 4);
});

test("textOn picks dark text on light fills", () => {
  assert.equal(textOn("#ffc000"), "#1a1a1a");
  assert.equal(textOn("#4472c4"), "#ffffff");
});
