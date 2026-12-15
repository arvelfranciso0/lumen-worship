"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "../cx";
import type { CharStyle, SlideTextBox } from "../data";
import { SlideTableView } from "../presentation/SlideShapeLayer";
import { boxCharStyle, fontClassOfStyle } from "../presentation/richTextCss";
import { cellFormatBox, cellRectAt, isCoveredCell, splitColumnAt, splitRowAt, trackShares, type CellRect } from "../sermons/slideTables";
import type { RichValue } from "../sermons/richText";
import type { TextSelection } from "./useSermonEditor";
import { alongBox, boxTextStyle } from "./canvasHelpers";
import { editableText, RichTextEditable, rangeStart, selectionIn, type TextRange } from "./RichTextEditable";

type CellPoint = { row: number; column: number };

const rectBetween = (first: CellPoint, second: CellPoint): CellRect => ({
  top: Math.min(first.row, second.row), left: Math.min(first.column, second.column),
  bottom: Math.max(first.row, second.row), right: Math.max(first.column, second.column),
});

const sameRect = (first: CellRect | null, second: CellRect | null) =>
  first === second || (!!first && !!second && first.top === second.top && first.left === second.left && first.bottom === second.bottom && first.right === second.right);

// The cell under a pointer or click target, if it's one of this table's.
function cellUnder(wrapper: HTMLElement | null, target: EventTarget | null): (CellPoint & { element: HTMLElement }) | null {
  const element = target instanceof Element ? target.closest<HTMLElement>("[data-cell]") : null;
  if (!element || !wrapper?.contains(element)) return null;
  const [row, column] = (element.dataset.cell ?? "0,0").split(",").map(Number);
  return { row, column, element };
}

// The table cell at a point on the screen, for a double-click that starts typing there.
export function tableCellAtPoint(boxElement: HTMLElement, clientX: number, clientY: number): CellPoint | null {
  for (const element of document.elementsFromPoint(clientX, clientY)) {
    const hit = cellUnder(boxElement, element);
    if (hit) return { row: hit.row, column: hit.column };
  }
  return null;
}

// Whether the caret (or the selection's end that way) sits on the cell's first or last line, so Up or Down should leave the cell.
function caretOnEdgeLine(element: HTMLElement, last: boolean): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const rects = selection.getRangeAt(0).getClientRects();
  const caret = last ? rects[rects.length - 1] : rects[0];
  if (!caret) return true;
  const frame = element.getBoundingClientRect();
  return last ? frame.bottom - caret.bottom < caret.height * 0.6 : caret.top - frame.top < caret.height * 0.6;
}

function caretAtEnd(element: HTMLElement, end: boolean): boolean {
  const range = selectionIn(element);
  if (!range || range.anchor !== range.focus) return false;
  return end ? rangeStart(range) >= editableText(element).length : rangeStart(range) === 0;
}

// A table being typed in: every cell is editable. Tab and the arrow keys move between cells (Tab adds a row after the
// last), dragging or Shift-clicking picks cells, Delete empties the picked cells and Esc finishes.
export function TableEditor({
  box, activeCell, range, onRange, textSelection, pendingStyle, onText, onTextRange, onFocusCell, onAddRow, onClearCells, onShortcut, onDone,
}: {
  box: SlideTextBox;
  activeCell: CellPoint | null;
  // Cells picked by dragging across them or Shift-clicking, for Merge Cells, Shading and formatting.
  range: CellRect | null;
  onRange: (area: CellRect | null) => void;
  // Where the caret is in the cell being typed in, and a format waiting for the next letters typed there.
  textSelection: TextSelection | null;
  pendingStyle: CharStyle | null;
  onText: (cell: CellPoint, value: RichValue, range: TextRange) => void;
  onTextRange: (cell: CellPoint, range: TextRange) => void;
  onFocusCell: (rowIndex: number, columnIndex: number) => void;
  onAddRow: () => void;
  onClearCells: (area: CellRect) => void;
  onShortcut: (keyEvent: React.KeyboardEvent) => boolean;
  onDone: () => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const fontClassName = fontClassOfStyle(boxCharStyle(box));
  const table = box.table ?? [];
  const rows = table.length;
  const columns = table[0]?.length ?? 0;
  const dragStartRef = useRef<CellPoint | null>(null);
  const draggedRef = useRef<CellRect | null>(null);
  const editableAt = (row: number, column: number) => {
    const start = cellRectAt(box, row, column);
    return wrapperRef.current?.querySelector<HTMLElement>('[data-table-cell="' + start.top + "," + start.left + '"]') ?? null;
  };
  const focusCell = (row: number, column: number, selectAll: boolean) => {
    const target = editableAt(row, column);
    if (!target) return;
    target.focus();
    window.getSelection()?.selectAllChildren(target);
    if (!selectAll) window.getSelection()?.collapseToEnd();
  };

  // Puts the caret in the active cell when typing starts or the rows, columns or merges change.
  useLayoutEffect(() => {
    const target = activeCell ? editableAt(activeCell.row, activeCell.column) : editableAt(0, 0);
    if (target && document.activeElement !== target) focusCell(activeCell?.row ?? 0, activeCell?.column ?? 0, false);
    // Only the table and its shape matter, never the cell the caret moves to afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.id, rows, columns, box.merges?.length]);

  // The cells that hold words, in reading order; merged-away cells are skipped.
  const stops = table.flatMap((row, rowIndex) => row.flatMap((_cell, columnIndex) => (isCoveredCell(box, rowIndex, columnIndex) ? [] : [{ row: rowIndex, column: columnIndex }])));

  const onCellKeyDown = (keyEvent: React.KeyboardEvent<HTMLElement>, rowIndex: number, columnIndex: number) => {
    keyEvent.stopPropagation();
    const element = keyEvent.currentTarget;
    const block = cellRectAt(box, rowIndex, columnIndex);
    const stopIndex = stops.findIndex((stop) => stop.row === rowIndex && stop.column === columnIndex);
    const move = (target: CellPoint | undefined, selectAll = false) => {
      if (!target) return;
      keyEvent.preventDefault();
      onRange(null);
      focusCell(target.row, target.column, selectAll);
    };
    if (keyEvent.key === "Escape") { keyEvent.preventDefault(); onDone(); return; }
    const pickedSeveral = !!range && (range.bottom > range.top || range.right > range.left);
    if (pickedSeveral && (keyEvent.key === "Delete" || keyEvent.key === "Backspace")) {
      keyEvent.preventDefault();
      onClearCells(range);
      return;
    }
    if (onShortcut(keyEvent)) return;
    if (keyEvent.key === "Tab") {
      keyEvent.preventDefault();
      if (keyEvent.shiftKey) { move(stops[stopIndex - 1], true); return; }
      if (stopIndex < stops.length - 1) { move(stops[stopIndex + 1], true); return; }
      onRange(null);
      onFocusCell(rows, 0);
      onAddRow();
    } else if (keyEvent.key === "ArrowDown" && block.bottom < rows - 1 && caretOnEdgeLine(element, true)) {
      move({ row: block.bottom + 1, column: columnIndex });
    } else if (keyEvent.key === "ArrowUp" && block.top > 0 && caretOnEdgeLine(element, false)) {
      move({ row: block.top - 1, column: columnIndex });
    } else if (keyEvent.key === "ArrowRight" && !keyEvent.shiftKey && caretAtEnd(element, true)) {
      move(stops[stopIndex + 1]);
    } else if (keyEvent.key === "ArrowLeft" && !keyEvent.shiftKey && caretAtEnd(element, false)) {
      move(stops[stopIndex - 1]);
    }
  };

  // Picks cells as a drag crosses them, telling the editor only when the block changes.
  const pick = (area: CellRect | null, always = false) => {
    if (!always && sameRect(draggedRef.current, area)) return;
    draggedRef.current = area;
    onRange(area);
  };

  return (
    <div
      ref={wrapperRef}
      onPointerDown={(pointerEvent) => {
        pointerEvent.stopPropagation();
        const hit = pointerEvent.button === 0 ? cellUnder(wrapperRef.current, pointerEvent.target) : null;
        if (!hit) return;
        if (pointerEvent.shiftKey && activeCell) {
          pointerEvent.preventDefault();
          pick(rectBetween(activeCell, hit), true);
          return;
        }
        dragStartRef.current = { row: hit.row, column: hit.column };
        pick(null, true);
        // A press on the cell's empty space still puts the caret in it.
        const editable = editableAt(hit.row, hit.column);
        if (editable && !editable.contains(pointerEvent.target as Node)) {
          pointerEvent.preventDefault();
          focusCell(hit.row, hit.column, false);
        }
      }}
      onPointerMove={(pointerEvent) => {
        const start = dragStartRef.current;
        if (!start) return;
        if ((pointerEvent.buttons & 1) === 0) { dragStartRef.current = null; return; }
        const hit = cellUnder(wrapperRef.current, document.elementFromPoint(pointerEvent.clientX, pointerEvent.clientY));
        if (!hit) return;
        if (hit.row === start.row && hit.column === start.column) { pick(null); return; }
        window.getSelection()?.removeAllRanges();
        pick(rectBetween(start, hit));
      }}
      onPointerUp={() => { dragStartRef.current = null; }}
      onPointerCancel={() => { dragStartRef.current = null; }}
      className={cx("absolute inset-0 leading-[1.15]", fontClassName)}
      style={{ ...boxTextStyle(box), textShadow: "none" }}
    >
      <SlideTableView
        box={box}
        selected={range ? (rowIndex, columnIndex) => rowIndex >= range.top && rowIndex <= range.bottom && columnIndex >= range.left && columnIndex <= range.right : undefined}
        cell={(rowIndex, columnIndex) => {
          const cell = { row: rowIndex, column: columnIndex };
          const here = !!textSelection?.cell && textSelection.cell.row === rowIndex && textSelection.cell.column === columnIndex;
          const format = cellFormatBox(box, rowIndex, columnIndex);
          return (
            <RichTextEditable
              data-table-cell={rowIndex + "," + columnIndex}
              role="textbox"
              aria-label={"Row " + (rowIndex + 1) + ", column " + (columnIndex + 1)}
              value={{ text: table[rowIndex]?.[columnIndex] ?? "", runs: box.cellRuns?.[rowIndex]?.[columnIndex] }}
              base={boxCharStyle(format)}
              align={format.align}
              shadowless
              paragraphMode={false}
              range={here ? textSelection.range : null}
              pendingStyle={here ? pendingStyle : null}
              onChange={(value, textRange) => {
                onRange(null);
                onText(cell, value, textRange);
              }}
              onRange={(textRange) => onTextRange(cell, textRange)}
              onFocus={() => onFocusCell(rowIndex, columnIndex)}
              onKeyDown={(keyEvent) => onCellKeyDown(keyEvent, rowIndex, columnIndex)}
              className="outline-none min-h-[1.15em] cursor-text whitespace-pre-wrap focus:bg-white/10"
            />
          );
        }}
      />
    </div>
  );
}

// How tall each row must be to show its cells' words, in percent of the slide's height.
export function rowContentHeights(tableElement: HTMLElement, box: SlideTextBox, slideHeight: number): number[] {
  const rows = box.table?.length ?? 0;
  const tableHeight = (box.h / 100) * slideHeight;
  const current = trackShares(box.rowHeights, rows).map((share) => share * tableHeight);
  const needed: number[] = Array(rows).fill(0);
  const spanning: { block: CellRect; height: number }[] = [];
  tableElement.querySelectorAll<HTMLElement>("[data-cell]").forEach((cell) => {
    const content = cell.firstElementChild as HTMLElement | null;
    if (!content) return;
    const [row, column] = (cell.dataset.cell ?? "0,0").split(",").map(Number);
    const style = window.getComputedStyle(cell);
    const edges = cell.offsetHeight - cell.clientHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const block = cellRectAt(box, row, column);
    const height = content.offsetHeight + edges;
    if (block.top === block.bottom) needed[block.top] = Math.max(needed[block.top] ?? 0, height);
    else spanning.push({ block, height });
  });
  // A cell merged down several rows asks its last row for whatever the rows together lack.
  for (const { block, height } of spanning) {
    let have = 0;
    for (let row = block.top; row <= block.bottom; row++) have += Math.max(needed[row] ?? 0, current[row] ?? 0);
    if (height > have) needed[block.bottom] = Math.max(needed[block.bottom] ?? 0, current[block.bottom] ?? 0) + height - have;
  }
  return needed.map((height) => (height / Math.max(1, slideHeight)) * 100);
}

// How wide each column must be to keep its longest word whole, in percent of the slide's width.
export function columnContentWidths(tableElement: HTMLElement, box: SlideTextBox, slideWidth: number): number[] {
  const needed: number[] = Array(box.table?.[0]?.length ?? 0).fill(0);
  tableElement.querySelectorAll<HTMLElement>("[data-cell]").forEach((cell) => {
    const content = cell.firstElementChild as HTMLElement | null;
    if (!content) return;
    const [row, column] = (cell.dataset.cell ?? "0,0").split(",").map(Number);
    const block = cellRectAt(box, row, column);
    if (block.left !== block.right) return;
    // A hidden copy of the words, as narrow as they go without breaking one.
    const probe = content.cloneNode(true) as HTMLElement;
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:min-content;overflow-wrap:normal;word-break:normal";
    cell.appendChild(probe);
    const style = window.getComputedStyle(cell);
    const edges = cell.offsetWidth - cell.clientWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    needed[block.left] = Math.max(needed[block.left] ?? 0, probe.offsetWidth + edges + 1);
    probe.remove();
  });
  return needed.map((width) => (width / Math.max(1, slideWidth)) * 100);
}

// The lines between a table's columns and rows, dragged to resize them.
export function TableTrackHandles({ box, onResize }: {
  box: SlideTextBox;
  onResize: (axis: "column" | "row", index: number, pointerEvent: React.PointerEvent<HTMLElement>) => void;
}) {
  const edges = (shares: number[]) => shares.slice(0, -1).map((_share, index) => shares.slice(0, index + 1).reduce((sum, share) => sum + share, 0) * 100);
  const columns = edges(trackShares(box.columnWidths, box.table?.[0]?.length ?? 0));
  const rows = edges(trackShares(box.rowHeights, box.table?.length ?? 0));
  return (
    <>
      {columns.map((left, index) => (
        <span
          key={"column" + index}
          onPointerDown={(pointerEvent) => onResize("column", index, pointerEvent)}
          title="Drag to resize the columns"
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-2 -ml-1 z-[3] cursor-col-resize touch-none hover:bg-accent/40"
          style={{ left: left + "%" }}
        />
      ))}
      {rows.map((top, index) => (
        <span
          key={"row" + index}
          onPointerDown={(pointerEvent) => onResize("row", index, pointerEvent)}
          title="Drag to resize the rows"
          aria-hidden="true"
          className="absolute left-0 right-0 h-2 -mt-1 z-[3] cursor-row-resize touch-none hover:bg-accent/40"
          style={{ top: top + "%" }}
        />
      ))}
    </>
  );
}

const PEN_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'>"
  + "<path d='M3 19l1.5-5L15 3.5l3.5 3.5L8 17.5z' fill='%23fde68a' stroke='%23111' stroke-width='1.4' stroke-linejoin='round'/></svg>\") 3 19, crosshair";

// Draw Table's pen over a table: a line dragged inside a cell splits it, up or down into columns, sideways into rows.
export function TablePen({ box, slideRef, onSplit }: {
  box: SlideTextBox;
  slideRef: React.RefObject<HTMLDivElement | null>;
  onSplit: (change: (box: SlideTextBox) => SlideTextBox) => void;
}) {
  const [stroke, setStroke] = useState<{ start: { x: number; y: number }; end: { x: number; y: number } } | null>(null);

  // The pointer as a share (0 to 1) of the table's width and height, undoing the box's turn.
  const pointIn = (pointerEvent: React.PointerEvent<HTMLElement>) => {
    const frame = pointerEvent.currentTarget.getBoundingClientRect();
    const slide = slideRef.current?.getBoundingClientRect();
    const width = slide ? (box.w / 100) * slide.width : frame.width;
    const height = slide ? (box.h / 100) * slide.height : frame.height;
    const along = alongBox(pointerEvent.clientX - (frame.left + frame.width / 2), pointerEvent.clientY - (frame.top + frame.height / 2), box.rotation ?? 0);
    return { x: Math.min(1, Math.max(0, along.x / width + 0.5)), y: Math.min(1, Math.max(0, along.y / height + 0.5)), width, height };
  };
  const vertical = stroke ? Math.abs(stroke.end.y - stroke.start.y) * box.h >= Math.abs(stroke.end.x - stroke.start.x) * box.w : true;

  const finish = (pointerEvent: React.PointerEvent<HTMLElement>) => {
    if (!stroke) return;
    setStroke(null);
    const point = pointIn(pointerEvent);
    const length = vertical ? Math.abs(point.y - stroke.start.y) * point.height : Math.abs(point.x - stroke.start.x) * point.width;
    if (length < 12) return;
    const indexAt = (shares: number[], share: number) => {
      let edge = 0;
      for (let index = 0; index < shares.length; index++) {
        edge += shares[index];
        if (share < edge) return index;
      }
      return shares.length - 1;
    };
    onSplit((current) => {
      const row = indexAt(trackShares(current.rowHeights, current.table?.length ?? 0), stroke.start.y);
      const column = indexAt(trackShares(current.columnWidths, current.table?.[0]?.length ?? 0), stroke.start.x);
      const block = cellRectAt(current, row, column);
      return vertical ? splitColumnAt(current, block, stroke.start.x) : splitRowAt(current, block, stroke.start.y);
    });
  };

  return (
    <div
      onPointerDown={(pointerEvent) => {
        pointerEvent.stopPropagation();
        pointerEvent.preventDefault();
        pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
        const point = pointIn(pointerEvent);
        setStroke({ start: point, end: point });
      }}
      onPointerMove={(pointerEvent) => { if (stroke) setStroke({ ...stroke, end: pointIn(pointerEvent) }); }}
      onPointerUp={finish}
      onPointerCancel={() => setStroke(null)}
      onDoubleClick={(mouseEvent) => mouseEvent.stopPropagation()}
      aria-label="Draw a line in the table"
      className="absolute inset-0 z-[3] touch-none"
      style={{ cursor: PEN_CURSOR }}
    >
      {stroke && (
        <span
          aria-hidden="true"
          className={cx("absolute pointer-events-none border-accent", vertical ? "border-l-2 border-dashed" : "border-t-2 border-dashed")}
          style={vertical
            ? { left: stroke.start.x * 100 + "%", top: Math.min(stroke.start.y, stroke.end.y) * 100 + "%", height: Math.abs(stroke.end.y - stroke.start.y) * 100 + "%" }
            : { top: stroke.start.y * 100 + "%", left: Math.min(stroke.start.x, stroke.end.x) * 100 + "%", width: Math.abs(stroke.end.x - stroke.start.x) * 100 + "%" }}
        />
      )}
    </div>
  );
}

const ERASER_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'>"
  + "<path d='M2 15l9-9 7 7-6 6H6z' fill='%23f9a8d4' stroke='%23111' stroke-width='1.4' stroke-linejoin='round'/>"
  + "<path d='M6.5 10.5l7 7' stroke='%23111' stroke-width='1.4'/></svg>\") 3 19, crosshair";

// The Eraser's targets: each line between two cells of the same height or width, which merges them when clicked.
export function TableEraserLines({ box, onErase }: { box: SlideTextBox; onErase: (area: CellRect) => void }) {
  const table = box.table ?? [];
  const columnCount = table[0]?.length ?? 0;
  const columnShares = trackShares(box.columnWidths, columnCount);
  const rowShares = trackShares(box.rowHeights, table.length);
  const startOf = (shares: number[], index: number) => shares.slice(0, index).reduce((sum, share) => sum + share, 0) * 100;
  const spanOf = (shares: number[], first: number, last: number) => startOf(shares, last + 1) - startOf(shares, first);
  const lines: { key: string; style: React.CSSProperties; area: CellRect; vertical: boolean }[] = [];
  table.forEach((row, rowIndex) => row.forEach((_cell, columnIndex) => {
    const here = cellRectAt(box, rowIndex, columnIndex);
    if (here.top !== rowIndex || here.left !== columnIndex) return;
    const right = here.right + 1 < columnCount ? cellRectAt(box, here.top, here.right + 1) : null;
    if (right && right.top === here.top && right.bottom === here.bottom) {
      lines.push({
        key: "v" + rowIndex + "-" + columnIndex, vertical: true,
        area: { top: here.top, left: here.left, bottom: here.bottom, right: right.right },
        style: { left: startOf(columnShares, right.left) + "%", top: startOf(rowShares, here.top) + "%", height: spanOf(rowShares, here.top, here.bottom) + "%" },
      });
    }
    const below = here.bottom + 1 < table.length ? cellRectAt(box, here.bottom + 1, here.left) : null;
    if (below && below.left === here.left && below.right === here.right) {
      lines.push({
        key: "h" + rowIndex + "-" + columnIndex, vertical: false,
        area: { top: here.top, left: here.left, bottom: below.bottom, right: here.right },
        style: { top: startOf(rowShares, below.top) + "%", left: startOf(columnShares, here.left) + "%", width: spanOf(columnShares, here.left, here.right) + "%" },
      });
    }
  }));
  return (
    <>
      {lines.map((line) => (
        <span
          key={line.key}
          onPointerDown={(pointerEvent) => { pointerEvent.stopPropagation(); pointerEvent.preventDefault(); onErase(line.area); }}
          title="Click to erase this line and merge the cells"
          aria-label="Erase line"
          role="button"
          className={cx(
            "absolute z-[3] touch-none group flex items-center justify-center",
            line.vertical ? "w-3 -ml-1.5" : "h-3 -mt-1.5"
          )}
          style={{ ...line.style, cursor: ERASER_CURSOR }}
        >
          <span className={cx("bg-danger opacity-0 group-hover:opacity-100", line.vertical ? "w-0.75 h-full" : "h-0.75 w-full")} />
        </span>
      ))}
    </>
  );
}
