"use client";

import { useState } from "react";
import type { SlideTextBox } from "../../data";
import {
  cellRectAt, deleteTableColumn, deleteTableRow, insertTableColumn, insertTableRow, mergeAt, mergeTableCells, splitTableCellInto,
} from "../../sermons/slideTables";
import type { SermonEditor } from "../useSermonEditor";
import { TextAlignmentButtons } from "./TextAlignment";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "../../workspace/RibbonParts";
import {
  DeleteIcon, DistributeColumnsIcon, DistributeRowsIcon, InsertAboveIcon, InsertBelowIcon, InsertLeftIcon, InsertRightIcon,
  MergeCellsIcon, SplitCellsIcon,
} from "../../workspace/ribbonIcons";

// PowerPoint's Split Cells box: how many columns and rows to split the cell into.
function SplitCellsForm({ initial, onSplit }: { initial: { columns: number; rows: number }; onSplit: (columns: number, rows: number) => void }) {
  const [columns, setColumns] = useState(Math.min(10, initial.columns));
  const [rows, setRows] = useState(Math.min(10, initial.rows));
  return (
    <>
      <div className="text-[12.5px] font-semibold text-text">Split Cells</div>
      <RibbonNumber label="Number of columns" value={columns} min={1} max={10} step={1} width="w-14" onChange={(value) => setColumns(Math.round(value))} />
      <RibbonNumber label="Number of rows" value={rows} min={1} max={10} step={1} width="w-14" onChange={(value) => setRows(Math.round(value))} />
      <button
        onClick={() => onSplit(columns, rows)}
        disabled={columns * rows < 2}
        className="self-end h-8 px-4 rounded-2 border-none bg-accent text-white text-[12.5px] font-semibold disabled:opacity-40 not-disabled:cursor-pointer"
      >
        Split
      </button>
    </>
  );
}

// Table Layout, shown while a table is selected: insert and delete rows and columns, even out their sizes, and align cell text.
export function TableLayoutTab({ editor }: { editor: SermonEditor }) {
  const table = editor.tableBox;
  if (!table?.table) return null;
  const rows = table.table.length;
  const columns = table.table[0]?.length ?? 0;
  // The cell being typed in, or the last cell when none has been.
  const cell = editor.tableCell ?? { row: rows - 1, column: columns - 1 };
  const where = cell === editor.tableCell ? "" : " (type in a cell to choose one)";
  const moveActive = (row: number, column: number) => editor.setActiveCell({ boxId: table.id, row, column });

  // The cell's whole block, so rows and columns go outside a merged cell, not through it.
  const block = cellRectAt(table, cell.row, cell.column);
  const range = editor.tableRange;
  const canMerge = !!range && (range.bottom > range.top || range.right > range.left);
  const insertRow = (above: boolean) => {
    editor.setCellRange(null);
    editor.changeTable((box) => insertTableRow(box, above ? block.top : block.bottom + 1, above ? block.top : block.bottom));
    if (above && editor.tableCell) moveActive(cell.row + 1, cell.column);
  };
  const insertColumn = (left: boolean) => {
    editor.setCellRange(null);
    editor.changeTable((box) => insertTableColumn(box, left ? block.left : block.right + 1, left ? block.left : block.right));
    if (left && editor.tableCell) moveActive(cell.row, cell.column + 1);
  };
  const remove = (change: (box: SlideTextBox) => SlideTextBox | null) => {
    editor.setCellRange(null);
    editor.changeTable(change);
  };
  // Alignment goes to the cells picked or being typed in, otherwise to the whole table.
  const alignTarget = editor.editingBoxId === table.id ? "the cells you picked or are typing in" : "every cell (type in a cell to align only that one)";

  return (
    <>
      <RibbonGroup label="Rows & Columns">
        <RibbonMenu large icon={<DeleteIcon />} label="Delete" title={"Delete a row, a column or the table" + where} panelClassName="w-52">
          {(close) => (
            <>
              <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => { remove((box) => deleteTableColumn(box, cell.column)); close(); }}>
                Delete Column {cell.column + 1}
              </button>
              <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => { remove((box) => deleteTableRow(box, cell.row)); close(); }}>
                Delete Row {cell.row + 1}
              </button>
              <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => { remove(() => null); close(); }}>Delete Table</button>
            </>
          )}
        </RibbonMenu>
        <RibbonButton large keepFocus icon={<InsertAboveIcon />} label="Insert Above" title={"Add a row above row " + (cell.row + 1) + where} onClick={() => insertRow(true)} />
        <RibbonButton large keepFocus icon={<InsertBelowIcon />} label="Insert Below" title={"Add a row below row " + (cell.row + 1) + where} onClick={() => insertRow(false)} />
        <RibbonStack>
          <RibbonButton keepFocus icon={<InsertLeftIcon />} label="Insert Left" title={"Add a column left of column " + (cell.column + 1) + where} onClick={() => insertColumn(true)} />
          <RibbonButton keepFocus icon={<InsertRightIcon />} label="Insert Right" title={"Add a column right of column " + (cell.column + 1) + where} onClick={() => insertColumn(false)} />
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Merge">
        <RibbonButton
          large
          keepFocus
          icon={<MergeCellsIcon />}
          label="Merge Cells"
          disabled={!canMerge}
          title={canMerge ? "Join the picked cells into one" : "Drag across cells (or Shift-click) while typing in the table to pick them"}
          onClick={() => {
            if (!range) return;
            editor.changeTable((box) => mergeTableCells(box, range));
            moveActive(range.top, range.left);
            editor.setCellRange(null);
          }}
        />
        <RibbonMenu
          large
          icon={<SplitCellsIcon />}
          label="Split Cells"
          disabled={!editor.tableCell}
          title={editor.tableCell ? "Split the cell you're typing in into columns and rows" : "Type in a cell first"}
          panelClassName="w-56 p-3 gap-2.5"
        >
          {(close) => (
            <SplitCellsForm
              key={cell.row + "," + cell.column}
              initial={mergeAt(table, cell.row, cell.column) ?? { columns: 2, rows: 1 }}
              onSplit={(columns, rows) => {
                editor.changeTable((box) => splitTableCellInto(box, cell.row, cell.column, columns, rows));
                editor.setCellRange(null);
                close();
              }}
            />
          )}
        </RibbonMenu>
      </RibbonGroup>

      <RibbonGroup label="Cell Size">
        <RibbonStack>
          <RibbonButton keepFocus icon={<DistributeRowsIcon />} label="Distribute Rows" title="Make every row the same height" disabled={!table.rowHeights} onClick={() => editor.changeTable((box) => ({ ...box, rowHeights: undefined }))} />
          <RibbonButton keepFocus icon={<DistributeColumnsIcon />} label="Distribute Columns" title="Make every column the same width" disabled={!table.columnWidths} onClick={() => editor.changeTable((box) => ({ ...box, columnWidths: undefined }))} />
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Alignment">
        <TextAlignmentButtons box={editor.formatBox ?? table} onChange={editor.styleSelection} target={alignTarget} />
      </RibbonGroup>
    </>
  );
}
