import type { CellMerge, CellStyle, SlideTextBox, TableBorders, TableLook, TableOptions, TextRun } from "../data";
import { SHAPE_BLUE, SHAPE_COLORS, tableText, textOn } from "./slideShapes.ts";
import type { ShapeColor } from "./themeColors.ts";

export const DEFAULT_TABLE_OPTIONS: TableOptions = {
  header: true, total: false, bandedRows: true, firstColumn: false, lastColumn: false, bandedColumns: false,
};

export const TABLE_OPTION_LABELS: { id: keyof TableOptions; label: string }[] = [
  { id: "header", label: "Header Row" },
  { id: "total", label: "Total Row" },
  { id: "bandedRows", label: "Banded Rows" },
  { id: "firstColumn", label: "First Column" },
  { id: "lastColumn", label: "Last Column" },
  { id: "bandedColumns", label: "Banded Columns" },
];

export const TABLE_BORDER_CHOICES: { id: TableBorders; label: string }[] = [
  { id: "none", label: "No Border" },
  { id: "all", label: "All Borders" },
  { id: "outside", label: "Outside Borders" },
  { id: "inside", label: "Inside Borders" },
  { id: "horizontal", label: "Horizontal Borders" },
];

export const TABLE_LOOKS: { id: TableLook; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "medium", label: "Medium" },
  { id: "dark", label: "Dark" },
];

export type TableStyleChoice = { id: string; label: string; look: TableLook; color: string };

// Every look in every theme color, for the Table Styles gallery.
export const tableStylesFor = (colors: ShapeColor[]): TableStyleChoice[] => TABLE_LOOKS.flatMap((look) => colors.map((swatch) => ({
  id: look.id + "-" + swatch.color, label: look.label + " Style - " + swatch.name, look: look.id, color: swatch.color,
})));

export const TABLE_STYLES = tableStylesFor(SHAPE_COLORS);

// Gives a table one of the gallery's styles, clearing cell shading as PowerPoint does.
export function withTableStyle(box: SlideTextBox, choice: TableStyleChoice): SlideTextBox {
  return {
    ...box, fill: choice.color, tableLook: choice.look, cellFills: undefined,
    outlineColor: choice.look === "light" ? choice.color : "#ffffff",
    tableBorders: choice.look === "light" ? "horizontal" : "all",
  };
}

export const tableOptionsOf = (box: SlideTextBox): TableOptions => ({ ...DEFAULT_TABLE_OPTIONS, ...box.tableOptions });

const mix = (color: string, share: number, base: string) => "color-mix(in srgb, " + color + " " + share + "%, " + base + ")";

export type CellLook = { background: string; color: string; bold: boolean; top: number; right: number; bottom: number; left: number };

// How one cell looks: its fill, text color and weight, and how thick each border is (1 = the table's outline width).
export function tableCellLook(box: SlideTextBox, rowIndex: number, columnIndex: number): CellLook {
  const table = box.table ?? [];
  const rows = table.length;
  const columns = table[0]?.length ?? 0;
  const options = tableOptionsOf(box);
  const look = box.tableLook ?? "medium";
  const accent = box.fill ?? SHAPE_BLUE;
  const lightText = textOn(box.color) === "#1a1a1a";
  const base = lightText ? "#000000" : "#ffffff";
  const header = options.header && rowIndex === 0;
  const total = options.total && rowIndex === rows - 1 && rows > 1;
  const edgeColumn = (options.firstColumn && columnIndex === 0) || (options.lastColumn && columnIndex === columns - 1 && columns > 1);
  const bodyRow = rowIndex - (options.header ? 1 : 0);
  const banded = (options.bandedRows && bodyRow % 2 === 0) !== (options.bandedColumns && columnIndex % 2 === 0);

  let background: string;
  let color: string;
  if (look === "light") {
    background = banded && !header ? mix(accent, 22, "transparent") : "transparent";
    color = header || total || edgeColumn ? accent : box.color;
  } else if (look === "dark") {
    background = header || total || edgeColumn ? mix(accent, 30, "#000000") : banded ? accent : mix(accent, 75, "#000000");
    color = "#ffffff";
  } else {
    background = header || total || edgeColumn ? accent : mix(accent, banded ? 38 : 22, base);
    color = header || total || edgeColumn ? textOn(accent) : box.color;
  }
  const ownFill = box.cellFills?.[rowIndex]?.[columnIndex];
  if (ownFill) {
    background = ownFill;
    color = textOn(ownFill);
  }
  const own = box.cellStyles?.[rowIndex]?.[columnIndex];

  const borders = box.tableBorders ?? "all";
  const outside = borders === "all" || borders === "outside" || borders === "horizontal" ? 1 : 0;
  const insideRows = borders === "all" || borders === "inside" || borders === "horizontal" ? 1 : 0;
  const insideColumns = borders === "all" || borders === "inside" ? 1 : 0;
  const thickBelow = (options.header && rowIndex === 0 && look === "light") || (options.total && rowIndex === rows - 2);
  return {
    background, color: own?.color ?? color, bold: own?.bold ?? (header || total || edgeColumn || !!box.bold),
    top: rowIndex === 0 ? outside : 0,
    left: columnIndex === 0 ? (borders === "horizontal" ? 0 : outside) : 0,
    right: columnIndex === columns - 1 ? (borders === "horizontal" ? 0 : outside) : insideColumns,
    bottom: thickBelow ? 2 : rowIndex === rows - 1 ? outside : insideRows,
  };
}

// Shares that add up to 1, from saved weights or equal parts.
export function trackShares(weights: number[] | undefined, count: number): number[] {
  const usable = weights && weights.length === count && weights.every((weight) => weight > 0) ? weights : Array(count).fill(1);
  const total = usable.reduce((sum, weight) => sum + weight, 0);
  return usable.map((weight) => weight / total);
}

const MIN_TRACK_SHARE = 0.04;

// Moves the line between track index and the next by delta (a share of the table); each of the two keeps at least its least share.
export function resizeTrack(shares: number[], index: number, delta: number, least: [number, number] = [MIN_TRACK_SHARE, MIN_TRACK_SHARE]): number[] {
  if (index < 0 || index >= shares.length - 1) return shares;
  const pair = shares[index] + shares[index + 1];
  const leastFirst = Math.min(least[0], shares[index]);
  const leastSecond = Math.min(least[1], shares[index + 1]);
  const first = Math.min(pair - leastSecond, Math.max(leastFirst, shares[index] + delta));
  const next = shares.slice();
  next[index] = Math.round(first * 10000) / 10000;
  next[index + 1] = Math.round((pair - first) * 10000) / 10000;
  return next;
}

// Room a column keeps for a couple of letters and a row for one line, in em of the table's text.
const MIN_COLUMN_EM = 2.2;
const MIN_ROW_EM = 1.5;

const largestFontSize = (box: SlideTextBox) =>
  Math.max(box.fontSize, ...(box.cellStyles ?? []).flatMap((row) => row.map((style) => style?.fontSize ?? 0)));

// The least width of a column and height of a row, in percent of the slide.
export function tableTrackMinimum(box: SlideTextBox, aspectRatio = 16 / 9): { column: number; row: number } {
  const fontSize = largestFontSize(box);
  return { column: (fontSize * MIN_COLUMN_EM) / aspectRatio, row: fontSize * MIN_ROW_EM };
}

// How far a table can be squeezed: its narrowest column and shortest row keep room for their words.
export function tableMinSize(box: SlideTextBox, aspectRatio = 16 / 9): { w: number; h: number } {
  const table = box.table ?? [];
  const least = tableTrackMinimum(box, aspectRatio);
  const smallest = (shares: number[]) => Math.min(1, ...shares);
  const roundUp = (value: number) => Math.min(100, Math.ceil(value * 10) / 10);
  return {
    w: roundUp(least.column / smallest(trackShares(box.columnWidths, table[0]?.length ?? 0))),
    h: roundUp(least.row / smallest(trackShares(box.rowHeights, table.length))),
  };
}

// Grows the rows whose words no longer fit, and the table with them; needed is each row's least height in percent of
// the slide, and a row short by no more than slack is left alone.
export function fitTableRows(box: SlideTextBox, needed: number[], keepBottom = false, slack = 0): SlideTextBox {
  const rows = box.table?.length ?? 0;
  if (rows === 0 || needed.length !== rows) return box;
  const heights = trackShares(box.rowHeights, rows).map((share, index) => (needed[index] > share * box.h + slack ? needed[index] : share * box.h));
  const total = heights.reduce((sum, height) => sum + height, 0);
  const height = Math.min(100, Math.ceil(total * 10) / 10);
  if (height <= box.h) return box;
  const top = keepBottom ? box.y + box.h - height : Math.min(box.y, 100 - height);
  return {
    ...box, h: height, y: Math.max(0, Math.round(top * 10) / 10),
    rowHeights: heights.map((rowHeight) => Math.round((rowHeight / total) * 10000) / 10000),
  };
}

type Reshape = <TCell>(grid: TCell[][], fresh: (source: TCell) => TCell) => TCell[][];

const keptStyles = (cellStyles: CellStyle[][] | undefined) =>
  (cellStyles?.some((row) => row.some((style) => style && Object.keys(style).length > 0)) ? cellStyles : undefined);
const keptFills = (cellFills: string[][] | undefined) => (cellFills?.some((row) => row.some(Boolean)) ? cellFills : undefined);
const keptRuns = (cellRuns: TextRun[][][] | undefined) => (cellRuns?.some((row) => row.some((runs) => runs && runs.length > 0)) ? cellRuns : undefined);

// The box with every cell's runs from a full grid, dropping them all when none is left.
export const withCellRunsGrid = (box: SlideTextBox, grid: TextRun[][][]): SlideTextBox => ({ ...box, cellRuns: keptRuns(grid) });

// Every cell's runs as a full grid the size of the table, empty where a cell has none.
export function cellRunsGrid(box: SlideTextBox): TextRun[][][] {
  return (box.table ?? []).map((row, rowIndex) => row.map((_cell, columnIndex) => box.cellRuns?.[rowIndex]?.[columnIndex] ?? []));
}

// Reshapes a table's words, shading and cell formats the same way; new cells start empty but copy the format beside them.
function reshaped(box: SlideTextBox, reshape: Reshape): SlideTextBox {
  const table = reshape(box.table ?? [[""]], () => "");
  return {
    ...box, table, text: tableText(table),
    cellFills: keptFills(box.cellFills && reshape(box.cellFills, (fill) => fill ?? "")),
    cellStyles: keptStyles(box.cellStyles && reshape(box.cellStyles, (style) => ({ ...style }))),
    cellRuns: keptRuns(box.cellRuns && reshape(cellRunsGrid(box), () => [])),
  };
}

// Adds an empty row at index, as tall and styled as the row it copies (like); the table grows to make room.
export function insertTableRow(box: SlideTextBox, index: number, like?: number): SlideTextBox {
  const table = box.table ?? [[""]];
  const at = Math.max(0, Math.min(table.length, index));
  const source = Math.max(0, Math.min(table.length - 1, like ?? at));
  const shares = trackShares(box.rowHeights, table.length);
  const copied = shares[source] ?? 1 / (table.length + 1);
  const rowHeights = [...shares.slice(0, at), copied, ...shares.slice(at)];
  const grown = Math.min(100 - box.y, Math.round(box.h * (1 + copied) * 10) / 10);
  const next = reshaped(box, (grid, fresh) => [...grid.slice(0, at), (grid[source] ?? []).map(fresh), ...grid.slice(at)]);
  return { ...next, rowHeights, h: grown, merges: shiftMerges(box.merges, "row", at, 1) };
}

// Adds an empty column at index, as wide and styled as the column it copies (like); the table keeps its width.
export function insertTableColumn(box: SlideTextBox, index: number, like?: number): SlideTextBox {
  const table = box.table ?? [[""]];
  const columns = table[0]?.length ?? 0;
  const at = Math.max(0, Math.min(columns, index));
  const source = Math.max(0, Math.min(columns - 1, like ?? at));
  const shares = trackShares(box.columnWidths, columns);
  const columnWidths = [...shares.slice(0, at), shares[source] ?? 1, ...shares.slice(at)];
  const next = reshaped(box, (grid, fresh) => grid.map((row) => [...row.slice(0, at), fresh(row[source]), ...row.slice(at)]));
  return { ...next, columnWidths, merges: shiftMerges(box.merges, "column", at, 1) };
}

// Removes a row, shrinking the table by its height; null when it was the last row.
export function deleteTableRow(box: SlideTextBox, index: number): SlideTextBox | null {
  const table = box.table ?? [];
  if (table.length <= 1) return null;
  const shares = trackShares(box.rowHeights, table.length);
  const rowHeights = shares.filter((_share, shareIndex) => shareIndex !== index);
  const next = reshaped(box, (grid) => grid.filter((_row, rowIndex) => rowIndex !== index));
  return { ...next, rowHeights, h: Math.max(4, Math.round(box.h * (1 - (shares[index] ?? 0)) * 10) / 10), merges: shiftMerges(box.merges, "row", index, -1) };
}

// Removes a column, giving its width to the others; null when it was the last column.
export function deleteTableColumn(box: SlideTextBox, index: number): SlideTextBox | null {
  const table = box.table ?? [];
  const columns = table[0]?.length ?? 0;
  if (columns <= 1) return null;
  const columnWidths = trackShares(box.columnWidths, columns).filter((_share, shareIndex) => shareIndex !== index);
  const next = reshaped(box, (grid) => grid.map((row) => row.filter((_cell, cellIndex) => cellIndex !== index)));
  return { ...next, columnWidths, merges: shiftMerges(box.merges, "column", index, -1) };
}

// Shades the cells in a rectangle, or every cell when it's null; an empty color goes back to the table style.
export function shadeTableCells(box: SlideTextBox, area: CellRect | null, color: string): SlideTextBox {
  const cellFills = (box.table ?? []).map((row, rowIndex) => row.map((_cell, columnIndex) => {
    const own = box.cellFills?.[rowIndex]?.[columnIndex] ?? "";
    return !area || insideRect(area, rowIndex, columnIndex) ? color : own;
  }));
  return { ...box, cellFills: keptFills(cellFills) };
}

// Empties the cells in a rectangle, as Delete does with cells picked.
export function clearTableCells(box: SlideTextBox, area: CellRect): SlideTextBox {
  const table = (box.table ?? []).map((row, rowIndex) => row.map((cell, columnIndex) => (insideRect(area, rowIndex, columnIndex) ? "" : cell)));
  const cellRuns = box.cellRuns && cellRunsGrid(box).map((row, rowIndex) => row.map((runs, columnIndex) => (insideRect(area, rowIndex, columnIndex) ? [] : runs)));
  return { ...box, table, text: tableText(table), cellRuns: keptRuns(cellRuns) };
}

export const CELL_FORMAT_KEYS = [
  "align", "verticalAlign", "bold", "italic", "underline", "strike", "shadow", "spacing", "color", "fontSize", "font",
] as const;
type CellFormatKey = (typeof CELL_FORMAT_KEYS)[number];
const SWITCH_KEYS = new Set<CellFormatKey>(["bold", "italic", "underline", "strike", "shadow"]);

// What a format value shows as, so unset and its default compare equal.
const shownFormat = (key: CellFormatKey, value: unknown) =>
  (key === "verticalAlign" ? value ?? "middle" : SWITCH_KEYS.has(key) ? !!value : key === "spacing" ? value ?? 0 : value);

// The table's box as one cell shows it: the cell's own format over the table's and its style's.
export function cellFormatBox(box: SlideTextBox, row: number, column: number): SlideTextBox {
  const look = tableCellLook(box, row, column);
  return { ...box, ...box.cellStyles?.[row]?.[column], bold: look.bold, color: look.color };
}

// Applies a box change to a table. With an area, what it changes in the text's format goes to those cells only;
// with null it goes to the whole table, and cells drop their own format where it would differ.
export function styleTableCells(box: SlideTextBox, area: CellRect | null, change: (box: SlideTextBox) => SlideTextBox): SlideTextBox {
  const table = box.table ?? [];
  const plain: SlideTextBox = { ...box, cellStyles: undefined };
  const changedOf = (view: SlideTextBox) => change(view) as SlideTextBox & Record<CellFormatKey, unknown>;
  let next: SlideTextBox;
  if (area) {
    const changed = changedOf(cellFormatBox(box, area.top, area.left));
    next = { ...changed, ...Object.fromEntries(CELL_FORMAT_KEYS.map((key) => [key, box[key]])) };
  } else {
    next = change(box);
  }
  const cellStyles = table.map((row, rowIndex) => row.map((_cell, columnIndex) => {
    const own: Record<string, unknown> = { ...box.cellStyles?.[rowIndex]?.[columnIndex] };
    if (area && !insideRect(area, rowIndex, columnIndex)) return own as CellStyle;
    const view = cellFormatBox(box, rowIndex, columnIndex);
    const changed = changedOf(view);
    const base = cellFormatBox(area ? plain : { ...next, cellStyles: undefined }, rowIndex, columnIndex);
    for (const key of CELL_FORMAT_KEYS) {
      const touched = shownFormat(key, changed[key]) !== shownFormat(key, view[key]);
      if (area && touched) own[key] = changed[key];
      if (!area && (touched || next[key] !== box[key])) delete own[key];
      if (key in own && (own[key] === undefined || shownFormat(key, own[key]) === shownFormat(key, base[key]))) delete own[key];
    }
    return own as CellStyle;
  }));
  return { ...next, cellStyles: keptStyles(cellStyles) };
}

// A block of cells, from its top-left to its bottom-right cell.
export type CellRect = { top: number; left: number; bottom: number; right: number };

const insideRect = (area: CellRect, row: number, column: number) =>
  row >= area.top && row <= area.bottom && column >= area.left && column <= area.right;

const rectOfMerge = (merge: CellMerge): CellRect => ({
  top: merge.row, left: merge.column, bottom: merge.row + merge.rows - 1, right: merge.column + merge.columns - 1,
});

const overlaps = (first: CellRect, second: CellRect) =>
  first.top <= second.bottom && second.top <= first.bottom && first.left <= second.right && second.left <= first.right;

// The merge a cell belongs to, if any.
export function mergeAt(box: SlideTextBox, row: number, column: number): CellMerge | null {
  return box.merges?.find((merge) => insideRect(rectOfMerge(merge), row, column)) ?? null;
}

// The block a cell fills: its merge, or just itself.
export function cellRectAt(box: SlideTextBox, row: number, column: number): CellRect {
  const merge = mergeAt(box, row, column);
  return merge ? rectOfMerge(merge) : { top: row, left: column, bottom: row, right: column };
}

// Whether a cell is hidden under a merge started by another cell.
export function isCoveredCell(box: SlideTextBox, row: number, column: number): boolean {
  const merge = mergeAt(box, row, column);
  return !!merge && (merge.row !== row || merge.column !== column);
}

// Grows a rectangle until no merge sticks out of it, so merging never cuts a merged cell in two.
export function expandToMerges(box: SlideTextBox, area: CellRect): CellRect {
  let current = area;
  let grew = true;
  while (grew) {
    grew = false;
    for (const merge of box.merges ?? []) {
      const block = rectOfMerge(merge);
      if (!overlaps(current, block)) continue;
      const next = {
        top: Math.min(current.top, block.top), left: Math.min(current.left, block.left),
        bottom: Math.max(current.bottom, block.bottom), right: Math.max(current.right, block.right),
      };
      if (next.top !== current.top || next.left !== current.left || next.bottom !== current.bottom || next.right !== current.right) {
        current = next;
        grew = true;
      }
    }
  }
  return current;
}

// Merges a block of cells into one; their words join in reading order in the top-left cell.
export function mergeTableCells(box: SlideTextBox, area: CellRect): SlideTextBox {
  const table = box.table ?? [];
  const block = expandToMerges(box, area);
  if (block.top === block.bottom && block.left === block.right) return box;
  const words: string[] = [];
  const joinedRuns: TextRun[] = [];
  const runsGrid = cellRunsGrid(box);
  const nextRuns = runsGrid.map((row) => row.slice());
  const nextTable = table.map((row, rowIndex) => row.map((cell, columnIndex) => {
    if (!insideRect(block, rowIndex, columnIndex)) return cell;
    const trimmed = cell.trim();
    if (trimmed) {
      // Each cell's runs move with its words to where they land in the merged cell.
      const offset = words.reduce((length, word) => length + word.length + 1, 0) - (cell.length - cell.trimStart().length);
      for (const run of runsGrid[rowIndex][columnIndex]) {
        const start = Math.max(offset + run.start, offset + cell.length - cell.trimStart().length);
        const end = Math.min(offset + run.end, offset + cell.length - cell.trimStart().length + trimmed.length);
        if (end > start) joinedRuns.push({ ...run, start, end });
      }
      words.push(trimmed);
    }
    nextRuns[rowIndex][columnIndex] = [];
    return "";
  }));
  nextTable[block.top][block.left] = words.join("\n");
  nextRuns[block.top][block.left] = joinedRuns;
  const merges = [
    ...(box.merges ?? []).filter((merge) => !overlaps(rectOfMerge(merge), block)),
    { row: block.top, column: block.left, rows: block.bottom - block.top + 1, columns: block.right - block.left + 1 },
  ];
  return { ...box, table: nextTable, text: tableText(nextTable), merges, cellRuns: keptRuns(nextRuns) };
}

// Splits the merged cell holding this cell back into single cells.
export function splitTableCell(box: SlideTextBox, row: number, column: number): SlideTextBox {
  const merge = mergeAt(box, row, column);
  if (!merge) return box;
  const merges = (box.merges ?? []).filter((candidate) => candidate !== merge);
  return { ...box, merges: merges.length > 0 ? merges : undefined };
}

// Keeps merges in place when a row or column is added (change 1) or removed (change -1) at index.
function shiftMerges(merges: CellMerge[] | undefined, axis: "row" | "column", index: number, change: 1 | -1): CellMerge[] | undefined {
  if (!merges) return undefined;
  const spanKey = axis === "row" ? "rows" : "columns";
  const next = merges.flatMap((merge) => {
    const start = merge[axis];
    const span = merge[spanKey];
    if (change === 1) {
      if (start >= index) return [{ ...merge, [axis]: start + 1 }];
      if (index < start + span) return [{ ...merge, [spanKey]: span + 1 }];
      return [merge];
    }
    if (start > index) return [{ ...merge, [axis]: start - 1 }];
    if (index < start + span) return [{ ...merge, [spanKey]: span - 1 }];
    return [merge];
  }).filter((merge) => merge.rows >= 1 && merge.columns >= 1 && merge.rows * merge.columns > 1);
  return next.length > 0 ? next : undefined;
}

// Swaps a table's rows and columns, so row splitting can reuse column splitting.
function transposed(box: SlideTextBox): SlideTextBox {
  const flip = <TCell>(grid: TCell[][] | undefined) => (grid && grid.length > 0 ? grid[0].map((_cell, column) => grid.map((row) => row[column])) : grid);
  return {
    ...box, table: flip(box.table), cellFills: flip(box.cellFills), cellStyles: flip(box.cellStyles),
    cellRuns: box.cellRuns && flip(cellRunsGrid(box)),
    columnWidths: box.rowHeights, rowHeights: box.columnWidths,
    merges: box.merges?.map((merge) => ({ row: merge.column, column: merge.row, rows: merge.columns, columns: merge.rows })),
  };
}

const flipRect = (area: CellRect): CellRect => ({ top: area.left, left: area.top, bottom: area.right, right: area.bottom });

// How close (as a share of the table) a split must be to an existing line to use it instead of adding a column.
const SPLIT_SNAP = 0.02;

const mergeFrom = (area: CellRect): CellMerge[] => {
  const rows = area.bottom - area.top + 1;
  const columns = area.right - area.left + 1;
  return rows * columns > 1 ? [{ row: area.top, column: area.left, rows, columns }] : [];
};

// Splits a cell's block in two at a point across the table (0 to 1); cells above and below it stay whole.
export function splitColumnAt(box: SlideTextBox, block: CellRect, position: number): SlideTextBox {
  const table = box.table ?? [];
  const columns = table[0]?.length ?? 0;
  const shares = trackShares(box.columnWidths, columns);
  const edges = shares.map((_share, index) => shares.slice(0, index).reduce((sum, share) => sum + share, 0));
  edges.push(1);
  const others = (box.merges ?? []).filter((merge) => merge.row !== block.top || merge.column !== block.left);

  // An existing line inside a merged cell: split the merge there.
  for (let line = block.left + 1; line <= block.right; line++) {
    if (Math.abs(edges[line] - position) >= SPLIT_SNAP) continue;
    const merges = [...others, ...mergeFrom({ ...block, right: line - 1 }), ...mergeFrom({ ...block, left: line })];
    return { ...box, merges: merges.length > 0 ? merges : undefined };
  }
  const column = Math.max(block.left, Math.min(block.right, edges.findIndex((edge, index) => index > 0 && position < edge) - 1));
  if (column < 0 || position - edges[column] < SPLIT_SNAP || edges[column + 1] - position < SPLIT_SNAP) return box;

  const columnWidths = [...shares.slice(0, column), position - edges[column], edges[column + 1] - position, ...shares.slice(column + 1)];
  const widened = reshaped(box, (grid, fresh) => grid.map((row) => [...row.slice(0, column + 1), fresh(row[column]), ...row.slice(column + 1)]));
  // Every other cell crossing the split column widens to cover both halves.
  const merges: CellMerge[] = others.map((merge) => {
    if (merge.column + merge.columns - 1 < column) return merge;
    if (merge.column > column) return { ...merge, column: merge.column + 1 };
    return { ...merge, columns: merge.columns + 1 };
  });
  table.forEach((_row, rowIndex) => {
    const inBlock = rowIndex >= block.top && rowIndex <= block.bottom;
    const merged = others.some((merge) => rowIndex >= merge.row && rowIndex < merge.row + merge.rows && column >= merge.column && column < merge.column + merge.columns);
    if (!inBlock && !merged) merges.push({ row: rowIndex, column, rows: 1, columns: 2 });
  });
  merges.push(...mergeFrom({ ...block, right: column }), ...mergeFrom({ ...block, left: column + 1, right: block.right + 1 }));
  return { ...widened, columnWidths, merges: merges.length > 0 ? merges : undefined };
}

// Splits a cell's block in two at a point down the table (0 to 1); cells beside it stay whole.
export function splitRowAt(box: SlideTextBox, block: CellRect, position: number): SlideTextBox {
  const split = transposed(splitColumnAt(transposed(box), flipRect(block), position));
  return { ...split, text: tableText(split.table ?? []) };
}

// Splits a cell into columns × rows equal parts, as PowerPoint's Split Cells does; its words stay in the first part.
export function splitTableCellInto(box: SlideTextBox, row: number, column: number, columns: number, rows: number): SlideTextBox {
  const block = cellRectAt(box, row, column);
  const startOf = (shares: number[], index: number) => shares.slice(0, index).reduce((sum, share) => sum + share, 0);
  const columnShares = trackShares(box.columnWidths, box.table?.[0]?.length ?? 0);
  const rowShares = trackShares(box.rowHeights, box.table?.length ?? 0);
  const left = startOf(columnShares, block.left);
  const width = startOf(columnShares, block.right + 1) - left;
  const top = startOf(rowShares, block.top);
  const height = startOf(rowShares, block.bottom + 1) - top;

  // Right to left, so each split works on the part holding the first cell.
  let next = box;
  for (let part = columns - 1; part >= 1; part--) {
    next = splitColumnAt(next, cellRectAt(next, block.top, block.left), left + (width * part) / columns);
  }
  const partStarts = (next.table?.[block.top] ?? []).flatMap((_cell, index) => {
    const area = cellRectAt(next, block.top, index);
    return area.left === index && area.top === block.top && index >= block.left && startOf(trackShares(next.columnWidths, next.table![0].length), index) < left + width - 1e-6 ? [index] : [];
  });
  for (const start of partStarts) {
    for (let part = rows - 1; part >= 1; part--) {
      next = splitRowAt(next, cellRectAt(next, block.top, start), top + (height * part) / rows);
    }
  }
  return next;
}
