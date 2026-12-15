import { test } from "node:test";
import assert from "node:assert/strict";
import { newTableBox } from "./slideShapes.ts";
import {
  cellFormatBox, clearTableCells, deleteTableColumn, deleteTableRow, fitTableRows, insertTableColumn, insertTableRow, isCoveredCell,
  mergeTableCells, resizeTrack, shadeTableCells, splitColumnAt, splitRowAt, splitTableCell, splitTableCellInto, styleTableCells,
  tableCellLook, tableMinSize,
} from "./slideTables.ts";
import { tableText } from "./slideShapes.ts";

const filled = () => {
  const box = newTableBox(2, 2, "#ffffff");
  return { ...box, table: [["A", "B"], ["C", "D"]] };
};

test("rows and columns go in and out, keeping the cells and text in step", () => {
  const withRow = insertTableRow(filled(), 1);
  assert.deepEqual(withRow.table, [["A", "B"], ["", ""], ["C", "D"]]);
  assert.ok(withRow.h > filled().h);
  const withColumn = insertTableColumn(filled(), 0);
  assert.deepEqual(withColumn.table, [["", "A", "B"], ["", "C", "D"]]);
  assert.equal(withColumn.w, filled().w);
  assert.deepEqual(deleteTableRow(filled(), 0)?.table, [["C", "D"]]);
  assert.equal(deleteTableRow(deleteTableRow(filled(), 0)!, 0), null);
  assert.deepEqual(deleteTableColumn(filled(), 1)?.table, [["A"], ["C"]]);
  assert.equal(deleteTableColumn(filled(), 1)?.text, "A\nC");
});

test("resizeTrack moves one line and keeps both sides visible", () => {
  assert.deepEqual(resizeTrack([0.5, 0.5], 0, 0.2), [0.7, 0.3]);
  assert.deepEqual(resizeTrack([0.5, 0.5], 0, 0.9), [0.96, 0.04]);
});

test("shading one cell overrides the style there only", () => {
  const shaded = shadeTableCells(filled(), { top: 1, left: 0, bottom: 1, right: 0 }, "#ffc000");
  assert.equal(tableCellLook(shaded, 1, 0).background, "#ffc000");
  assert.notEqual(tableCellLook(shaded, 1, 1).background, "#ffc000");
  assert.equal(shadeTableCells(shaded, { top: 1, left: 0, bottom: 1, right: 0 }, "").cellFills, undefined);
});

test("merging joins the words in the top-left cell and never cuts a merged cell", () => {
  const merged = mergeTableCells(filled(), { top: 0, left: 0, bottom: 0, right: 1 });
  assert.deepEqual(merged.table, [["A\nB", ""], ["C", "D"]]);
  assert.deepEqual(merged.merges, [{ row: 0, column: 0, rows: 1, columns: 2 }]);
  assert.ok(isCoveredCell(merged, 0, 1));
  const grown = mergeTableCells(merged, { top: 0, left: 1, bottom: 1, right: 1 });
  assert.deepEqual(grown.merges, [{ row: 0, column: 0, rows: 2, columns: 2 }]);
  assert.equal(splitTableCell(grown, 1, 1).merges, undefined);
});

test("rows and columns added or removed keep merges in place", () => {
  const merged = mergeTableCells(filled(), { top: 0, left: 0, bottom: 1, right: 0 });
  assert.deepEqual(insertTableRow(merged, 1).merges, [{ row: 0, column: 0, rows: 3, columns: 1 }]);
  assert.deepEqual(insertTableRow(merged, 0).merges, [{ row: 1, column: 0, rows: 2, columns: 1 }]);
  assert.equal(deleteTableRow(merged, 1)?.merges, undefined);
  assert.deepEqual(insertTableColumn(merged, 0).merges, [{ row: 0, column: 1, rows: 2, columns: 1 }]);
});

test("splitting a cell adds a column only there; the cells above and below stay whole", () => {
  const split = splitColumnAt(filled(), { top: 1, left: 0, bottom: 1, right: 0 }, 0.25);
  assert.deepEqual(split.table, [["A", "", "B"], ["C", "", "D"]]);
  assert.deepEqual(split.columnWidths, [0.25, 0.25, 0.5]);
  assert.deepEqual(split.merges, [{ row: 0, column: 0, rows: 1, columns: 2 }]);
  const rows = splitRowAt(filled(), { top: 0, left: 1, bottom: 0, right: 1 }, 0.25);
  assert.deepEqual(rows.table, [["A", "B"], ["", ""], ["C", "D"]]);
  assert.deepEqual(rows.merges, [{ row: 0, column: 0, rows: 2, columns: 1 }]);
});

test("Split Cells makes equal parts, and splitting a merged cell along its own lines unmerges it", () => {
  const parts = splitTableCellInto(filled(), 0, 0, 3, 2);
  assert.equal(parts.table?.[0].length, 4);
  assert.equal(parts.table?.length, 3);
  assert.equal(parts.table?.[0][0], "A");
  const merged = mergeTableCells(filled(), { top: 0, left: 0, bottom: 0, right: 1 });
  assert.equal(splitTableCellInto(merged, 0, 0, 2, 1).merges, undefined);
});

test("formatting one cell leaves the others alone, and formatting the table clears it", () => {
  const cell = { top: 0, left: 1, bottom: 0, right: 1 };
  const centered = styleTableCells(filled(), cell, (box) => ({ ...box, align: "center", verticalAlign: "top" }));
  assert.equal(centered.align, "left");
  assert.equal(centered.verticalAlign, undefined);
  assert.deepEqual(centered.cellStyles?.[0][1], { align: "center", verticalAlign: "top" });
  assert.deepEqual(centered.cellStyles?.[1][1], {});
  assert.equal(cellFormatBox(centered, 0, 1).align, "center");
  assert.equal(cellFormatBox(centered, 1, 1).align, "left");

  // Setting a cell back to what the table has drops its own value.
  assert.equal(styleTableCells(centered, cell, (box) => ({ ...box, align: "left", verticalAlign: "middle" })).cellStyles, undefined);
  // Aligning the whole table wins over a cell's own alignment, even when the table's value doesn't change.
  const all = styleTableCells(centered, null, (box) => ({ ...box, align: "left" }));
  assert.equal(all.cellStyles?.[0][1].align, undefined);
  assert.equal(all.cellStyles?.[0][1].verticalAlign, "top");
});

test("bold and color on a header cell override the table style there only", () => {
  const header = { top: 0, left: 0, bottom: 0, right: 0 };
  assert.equal(cellFormatBox(filled(), 0, 0).bold, true);
  const plain = styleTableCells(filled(), header, (box) => ({ ...box, bold: false, color: "#ff0000" }));
  assert.equal(tableCellLook(plain, 0, 0).bold, false);
  assert.equal(tableCellLook(plain, 0, 0).color, "#ff0000");
  assert.equal(tableCellLook(plain, 0, 1).bold, true);
  assert.equal(plain.bold, undefined);
  assert.equal(styleTableCells(plain, header, (box) => ({ ...box, bold: true })).cellStyles?.[0][0].bold, undefined);
  // A change to something else, like rotation, still reaches the table itself.
  assert.equal(styleTableCells(filled(), header, (box) => ({ ...box, rotation: 90 })).rotation, 90);
});

test("cell formats follow their cells through inserts, deletes and splits", () => {
  const styled = styleTableCells(filled(), { top: 1, left: 1, bottom: 1, right: 1 }, (box) => ({ ...box, align: "right" }));
  assert.equal(insertTableRow(styled, 0).cellStyles?.[2][1].align, "right");
  assert.equal(insertTableRow(styled, 2, 1).cellStyles?.[2][1].align, "right");
  assert.equal(insertTableColumn(styled, 0).cellStyles?.[1][2].align, "right");
  assert.equal(deleteTableRow(styled, 0)?.cellStyles?.[0][1].align, "right");
  assert.equal(deleteTableColumn(styled, 1)?.cellStyles, undefined);
  assert.equal(splitRowAt(styled, { top: 0, left: 0, bottom: 0, right: 0 }, 0.25).cellStyles?.[2][1].align, "right");
});

test("a table can't be squeezed past its smallest column and row", () => {
  const box = { ...newTableBox(2, 4, "#ffffff"), fontSize: 4 };
  const least = tableMinSize(box);
  assert.ok(least.w > 16 && least.w < 30);
  assert.ok(least.h >= 12 && least.h < 14);
  assert.ok(tableMinSize({ ...box, columnWidths: [0.7, 0.1, 0.1, 0.1] }).w > least.w);
  assert.deepEqual(resizeTrack([0.5, 0.5], 0, -0.9, [0.2, 0.2]), [0.2, 0.8]);
  assert.deepEqual(resizeTrack([0.1, 0.9], 0, -0.9, [0.2, 0.2]), [0.1, 0.9]);
});

test("rows grow to fit their words and the table grows with them", () => {
  const box = { ...filled(), y: 10, h: 20 };
  assert.equal(fitTableRows(box, [8, 6]), box);
  assert.equal(fitTableRows(box, [10.5, 0], false, 1), box);
  const grown = fitTableRows(box, [16, 0]);
  assert.equal(grown.h, 26);
  assert.equal(grown.y, 10);
  assert.deepEqual(grown.rowHeights, [0.6154, 0.3846]);
  assert.equal(fitTableRows(box, [16, 0], true).y, 4);
  assert.equal(fitTableRows({ ...box, y: 80 }, [16, 0]).y, 74);
});

test("clearing cells empties them, and cells have no fill-in blanks", () => {
  const cleared = clearTableCells(filled(), { top: 0, left: 0, bottom: 1, right: 0 });
  assert.deepEqual(cleared.table, [["", "B"], ["", "D"]]);
  assert.equal(cleared.text, "B\nD");
  assert.equal(tableText([["[[Grace]]", "x"]]), "Grace | x");
});

test("Split Cells gives columns × rows parts", () => {
  const split = splitTableCellInto(filled(), 0, 0, 3, 2);
  let parts = 0;
  split.table?.forEach((row, rowIndex) => row.forEach((_cell, columnIndex) => {
    if (!isCoveredCell(split, rowIndex, columnIndex)) parts += 1;
  }));
  assert.equal(parts, 3 * 2 + 3);
});
