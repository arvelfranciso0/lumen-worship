import type { BulletStyle, CharStyle, ParagraphFormat, SlideTextBox, TextAlign } from "../data";
import {
  boxCharStyle, changeCase, normalizeParagraphs, normalizeRuns, paragraphsOf, reformatParagraphs, restyleAll, restyleRange, styleOver,
  summarizeStyle, transformRuns, withCharStyle, type CaseChange, type RichValue,
} from "./richText.ts";
import { tableText } from "./slideShapes.ts";
import { cellFormatBox, cellRunsGrid, styleTableCells, withCellRunsGrid, type CellRect } from "./slideTables.ts";

export type CellPoint = { row: number; column: number };

// A format change: gets each part's style as it shows and returns the new one. base is the box's or cell's own format
// when only part of its text changes, and null when all of it does, so the box's own format changes instead.
export type CharChange = (shown: CharStyle, base: CharStyle | null) => CharStyle;

// The text of a box, or of one of its table cells, with its formatting.
export function richValueOf(box: SlideTextBox, cell: CellPoint | null): RichValue {
  if (cell) return { text: box.table?.[cell.row]?.[cell.column] ?? "", runs: box.cellRuns?.[cell.row]?.[cell.column] };
  return { text: box.text, runs: box.runs, paragraphs: box.paragraphs };
}

// The format a box or cell gives its text where no run changes it.
export function textBaseOf(box: SlideTextBox, cell: CellPoint | null): CharStyle {
  return boxCharStyle(cell ? cellFormatBox(box, cell.row, cell.column) : box);
}

// The box with new text and formatting in itself or one of its cells.
export function withRichValue(box: SlideTextBox, cell: CellPoint | null, value: RichValue): SlideTextBox {
  if (cell && box.table) {
    const table = box.table.map((row, rowIndex) => (rowIndex === cell.row ? row.map((text, columnIndex) => (columnIndex === cell.column ? value.text : text)) : row));
    const grid = cellRunsGrid(box);
    if (grid[cell.row]) grid[cell.row][cell.column] = normalizeRuns(value.runs, value.text.length) ?? [];
    return withCellRunsGrid({ ...box, table, text: tableText(table) }, grid);
  }
  const next: SlideTextBox = { ...box, text: value.text, runs: normalizeRuns(value.runs, value.text.length) };
  next.paragraphs = normalizeParagraphs(value.paragraphs, value.text.split("\n").length);
  if (!next.runs) delete next.runs;
  if (!next.paragraphs) delete next.paragraphs;
  return next;
}

const insideRect = (area: CellRect, row: number, column: number) => row >= area.top && row <= area.bottom && column >= area.left && column <= area.right;

// Formats part of a box's or cell's text; all of a box's text changes the box's own format instead.
export function formatTextRange(box: SlideTextBox, cell: CellPoint | null, start: number, end: number, change: CharChange): SlideTextBox {
  const value = richValueOf(box, cell);
  if (!cell && start <= 0 && end >= value.text.length) return formatWholeBox(box, null, change);
  if (cell && start <= 0 && end >= value.text.length) return formatWholeBox(box, { top: cell.row, left: cell.column, bottom: cell.row, right: cell.column }, change);
  const base = textBaseOf(box, cell);
  const runs = restyleRange(value.runs, value.text.length, base, start, end, (shown) => change(shown, base));
  return withRichValue(box, cell, { ...value, runs });
}

// Formats all the text of a box; in a table, of the cells in area, or every cell when it's null.
export function formatWholeBox(box: SlideTextBox, area: CellRect | null, change: CharChange): SlideTextBox {
  if (!box.table) {
    const value = richValueOf(box, null);
    const result = restyleAll(value.runs, value.text.length, boxCharStyle(box), (shown) => change(shown, null));
    return withRichValue(withCharStyle(box, result.base), null, { ...value, runs: result.runs });
  }
  const styled = styleTableCells(box, area, (view) => withCharStyle(view, change(boxCharStyle(view), null)));
  if (!box.cellRuns) return styled;
  const grid = cellRunsGrid(box).map((row, rowIndex) => row.map((runs, columnIndex) => {
    if (area && !insideRect(area, rowIndex, columnIndex)) return runs;
    const length = box.table?.[rowIndex]?.[columnIndex]?.length ?? 0;
    const oldBase = textBaseOf(box, { row: rowIndex, column: columnIndex });
    const newBase = textBaseOf(styled, { row: rowIndex, column: columnIndex });
    return transformRuns(runs, length, 0, length, (own) => styleOver(change({ ...oldBase, ...own }, null), newBase)) ?? [];
  }));
  return withCellRunsGrid(styled, grid);
}

// What the Font group shows for part of a box's or cell's text.
export function rangeFormat(box: SlideTextBox, cell: CellPoint | null, start: number, end: number): CharStyle {
  return summarizeStyle(richValueOf(box, cell), textBaseOf(box, cell), start, end);
}

// What the Font group shows for a whole box, or for a table's first cell in area.
export function wholeBoxFormat(box: SlideTextBox, area: CellRect | null): CharStyle {
  const cell = box.table ? { row: area?.top ?? 0, column: area?.left ?? 0 } : null;
  const value = richValueOf(box, cell);
  return summarizeStyle(value, textBaseOf(box, cell), 0, value.text.length);
}

// Changes the case of part of a box's or cell's text; its length stays, so its formatting does too.
export function caseTextRange(box: SlideTextBox, cell: CellPoint | null, start: number, end: number, mode: CaseChange): SlideTextBox {
  const value = richValueOf(box, cell);
  return withRichValue(box, cell, { ...value, text: changeCase(value.text, start, end, mode) });
}

// Changes the case of all of a box's text; in a table, of the cells in area, or every cell when it's null.
export function caseWholeBox(box: SlideTextBox, area: CellRect | null, mode: CaseChange): SlideTextBox {
  if (!box.table) return caseTextRange(box, null, 0, box.text.length, mode);
  const table = box.table.map((row, rowIndex) => row.map((text, columnIndex) => (
    !area || insideRect(area, rowIndex, columnIndex) ? changeCase(text, 0, text.length, mode) : text
  )));
  return { ...box, table, text: tableText(table) };
}

// Changes the format of lines first to last of a box, or of all of them when lines is null.
export function formatBoxParagraphs(box: SlideTextBox, lines: { first: number; last: number } | null, change: (format: ParagraphFormat) => ParagraphFormat): SlideTextBox {
  const value = richValueOf(box, null);
  const count = value.text.split("\n").length;
  const paragraphs = reformatParagraphs(value, lines?.first ?? 0, lines?.last ?? count - 1, change);
  return withRichValue(box, null, { ...value, paragraphs });
}

// Aligns all of a box's text: the box's own alignment, with no line keeping one of its own.
export function alignWholeBox(box: SlideTextBox, align: TextAlign): SlideTextBox {
  return formatBoxParagraphs({ ...box, align }, null, (format) => {
    const next = { ...format };
    delete next.align;
    return next;
  });
}

export type ParagraphSummary = { align: TextAlign; bullet?: BulletStyle; lineSpacing: number; level: number };

// What the Paragraph group shows for lines first to last of a box (all of them when lines is null).
export function paragraphSummary(box: SlideTextBox, lines: { first: number; last: number } | null): ParagraphSummary {
  const formats = paragraphsOf(richValueOf(box, null));
  const picked = formats.slice(lines?.first ?? 0, (lines?.last ?? formats.length - 1) + 1);
  const first = picked[0] ?? {};
  const bullet = picked.every((format) => format.bullet === first.bullet) ? first.bullet : undefined;
  return { align: first.align ?? box.align, bullet, lineSpacing: first.lineSpacing ?? 1, level: first.level ?? 0 };
}
