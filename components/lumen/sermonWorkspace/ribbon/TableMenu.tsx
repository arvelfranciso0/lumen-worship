"use client";

import { useState } from "react";
import { cx } from "../../cx";
import type { SermonEditor } from "../useSermonEditor";
import { RibbonMenu } from "../../workspace/RibbonParts";
import { TableIcon } from "../../workspace/ribbonIcons";

const GRID_ROWS = 8;
const GRID_COLUMNS = 10;

// Insert → Table: hover the grid to size a table, click to add it, like PowerPoint's.
export function TableMenu({ editor }: { editor: SermonEditor }) {
  const [size, setSize] = useState({ rows: 0, columns: 0 });
  return (
    <RibbonMenu large icon={<TableIcon />} label="Table" title="Insert a table" panelClassName="p-2.5 gap-2">
      {(close) => (
        <>
          <div className="text-[12px] font-semibold text-text select-none">
            {size.rows > 0 ? size.columns + "×" + size.rows + " Table" : "Insert Table"}
          </div>
          <div
            role="grid"
            aria-label="Table size"
            onMouseLeave={() => setSize({ rows: 0, columns: 0 })}
            className="grid gap-0.75"
            style={{ gridTemplateColumns: "repeat(" + GRID_COLUMNS + ", 16px)" }}
          >
            {Array.from({ length: GRID_ROWS * GRID_COLUMNS }, (_cell, cellIndex) => {
              const rows = Math.floor(cellIndex / GRID_COLUMNS) + 1;
              const columns = (cellIndex % GRID_COLUMNS) + 1;
              const lit = rows <= size.rows && columns <= size.columns;
              return (
                <button
                  key={cellIndex}
                  role="gridcell"
                  aria-label={columns + " by " + rows + " table"}
                  onMouseEnter={() => setSize({ rows, columns })}
                  onFocus={() => setSize({ rows, columns })}
                  onClick={() => { editor.addTable(rows, columns); setSize({ rows: 0, columns: 0 }); close(); }}
                  className={cx("w-4 h-4 p-0 rounded-0.5 border cursor-pointer", lit ? "border-accent bg-accent/35" : "border-border2 bg-panel2")}
                />
              );
            })}
          </div>
        </>
      )}
    </RibbonMenu>
  );
}
