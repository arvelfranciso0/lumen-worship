"use client";

import { cx } from "../../cx";
import type { SlideTextBox } from "../../data";
import { OUTLINE_DASHES, OUTLINE_WEIGHTS, SHAPE_EFFECTS } from "../../sermons/slideShapes";
import {
  cellRectAt, shadeTableCells, TABLE_BORDER_CHOICES, TABLE_OPTION_LABELS, tableStylesFor, tableCellLook, tableOptionsOf, withTableStyle,
  type TableStyleChoice,
} from "../../sermons/slideTables";
import type { SermonEditor } from "../useSermonEditor";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGallery, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import { DrawTableIcon, EraserIcon, ShapeEffectsIcon, ShapeFillIcon, ShapeOutlineIcon, TableIcon } from "../../workspace/ribbonIcons";
import { ColorChoices, MenuSection } from "./DrawingGroup";

const PREVIEW_TABLE = Array.from({ length: 5 }, () => ["", "", "", ""]);

// A small table drawn in a gallery style, with the selected table's options.
function TableStylePreview({ box, choice }: { box: SlideTextBox; choice: TableStyleChoice }) {
  const sample = withTableStyle({ ...box, table: PREVIEW_TABLE, columnWidths: undefined, rowHeights: undefined }, choice);
  return (
    <span className="grid grid-cols-4 w-12 h-9" style={{ background: box.color === "#1a1a1a" ? "#ffffff" : "#000000" }}>
      {PREVIEW_TABLE.flatMap((row, rowIndex) => row.map((_cell, columnIndex) => {
        const look = tableCellLook(sample, rowIndex, columnIndex);
        const line = (weight: number) => (weight > 0 ? "1px solid " + (sample.outlineColor ?? "#ffffff") : undefined);
        return (
          <span
            key={rowIndex + "-" + columnIndex}
            style={{ background: look.background, borderTop: line(look.top), borderRight: line(look.right), borderBottom: line(look.bottom), borderLeft: line(look.left) }}
          />
        );
      }))}
    </span>
  );
}

function MenuChoice({ label, checked, onPick, children }: { label: string; checked: boolean; onPick: () => void; children?: React.ReactNode }) {
  return (
    <button role="menuitemradio" aria-checked={checked} onClick={onPick} className={cx(MENU_ITEM_CLASS, checked && "bg-accent-soft")}>
      {children}
      {label}
    </button>
  );
}

// Table Design, shown while a table is selected: style options, styles, shading, borders, effects, text color and border pen.
export function TableDesignTab({ editor }: { editor: SermonEditor }) {
  const table = editor.tableBox;
  if (!table) return null;
  const options = tableOptionsOf(table);
  const change = (update: (box: SlideTextBox) => SlideTextBox) => editor.changeTable(update);
  const typingCell = editor.editingBoxId === table.id ? editor.tableCell : null;
  // Shading works on the picked cells, the cell being typed in, or the whole table.
  const shadeArea = editor.tableRange ?? (typingCell ? cellRectAt(table, typingCell.row, typingCell.column) : null);
  const tableStyles = tableStylesFor(editor.shapeColors);
  const activeStyle = tableStyles.findIndex((choice) => choice.color === table.fill && choice.look === (table.tableLook ?? "medium"));

  return (
    <>
      <RibbonGroup label="Table Style Options">
        <div className="grid grid-cols-2 grid-flow-col grid-rows-3 gap-x-3 gap-y-1">
          {TABLE_OPTION_LABELS.map((option) => (
            <label key={option.id} className="flex items-center gap-1.5 text-[11.5px] text-text whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={options[option.id]}
                onChange={(changeEvent) => change((box) => ({ ...box, tableOptions: { ...tableOptionsOf(box), [option.id]: changeEvent.target.checked } }))}
                className="accent-accent"
              />
              {option.label}
            </label>
          ))}
        </div>
      </RibbonGroup>

      <RibbonGroup label="Table Styles">
        <RibbonGallery label="Table styles" columns={7} activeIndex={activeStyle} tall>
          {tableStyles.map((choice, choiceIndex) => (
            <button
              key={choice.id}
              onClick={() => change((box) => withTableStyle(box, choice))}
              title={choice.label}
              aria-label={choice.label}
              aria-pressed={choiceIndex === activeStyle}
              className={cx(
                "p-0.5 rounded-1 border-2 bg-transparent cursor-pointer snap-start",
                choiceIndex === activeStyle ? "border-accent" : "border-transparent hover:border-border2"
              )}
            >
              <TableStylePreview box={table} choice={choice} />
            </button>
          ))}
        </RibbonGallery>
      </RibbonGroup>

      <RibbonGroup label="Shading and Borders">
        <RibbonStack className="gap-0 [&_button]:h-5.75">
          <RibbonMenu icon={<ShapeFillIcon />} label="Shading" title={shadeArea ? "Shade the cells you picked or are typing in" : "Shade every cell (type in a cell, or drag across cells, to shade only those)"} panelClassName="w-52">
            {(close) => (
              <ColorChoices
                themeColors={editor.themeColors}
                noneLabel={shadeArea ? "No Fill" : "Table Style Colors"}
                current={shadeArea ? table.cellFills?.[shadeArea.top]?.[shadeArea.left] || undefined : undefined}
                onPick={(color) => change((box) => shadeTableCells(box, shadeArea, color ?? ""))}
                close={close}
              />
            )}
          </RibbonMenu>
          <RibbonMenu icon={<TableIcon />} label="Borders" title="Which lines the table draws" panelClassName="w-48">
            {(close) => TABLE_BORDER_CHOICES.map((choice) => (
              <MenuChoice
                key={choice.id}
                label={choice.label}
                checked={(table.tableBorders ?? "all") === choice.id}
                onPick={() => { change((box) => ({ ...box, tableBorders: choice.id })); close(); }}
              />
            ))}
          </RibbonMenu>
          <RibbonMenu icon={<ShapeEffectsIcon />} label="Effects" title="Shadow, glow or soft edges" panelClassName="w-44">
            {(close) => SHAPE_EFFECTS.map((effect) => (
              <MenuChoice
                key={effect.label}
                label={effect.label}
                checked={(table.effect ?? null) === effect.id}
                onPick={() => { change((box) => ({ ...box, effect: effect.id ?? undefined })); close(); }}
              />
            ))}
          </RibbonMenu>
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Text">
        <RibbonMenu
          large
          icon={<span className="flex flex-col items-center leading-none"><span className="text-[17px] font-bold">A</span><span className="w-5 h-1 rounded-full" style={{ background: table.color }} /></span>}
          label="Text Fill"
          title="Color of the table's text (header text follows the style)"
          panelClassName="w-52"
        >
          {(close) => (
            <ColorChoices themeColors={editor.themeColors} noneLabel="Automatic" current={table.color} onPick={(color) => change((box) => ({ ...box, color: color ?? editor.textColor }))} close={close} />
          )}
        </RibbonMenu>
      </RibbonGroup>

      <RibbonGroup label="Draw Borders">
        <RibbonStack className="gap-0 [&_button]:h-5.75">
          <RibbonMenu icon={<span className="w-4 border-t-2 border-current" style={{ borderTopStyle: table.outlineDash === "dash" ? "dashed" : table.outlineDash === "dot" ? "dotted" : "solid" }} />} label="Pen Style" panelClassName="w-44">
            {(close) => OUTLINE_DASHES.map((dash) => (
              <MenuChoice
                key={dash.id}
                label={dash.label}
                checked={(table.outlineDash ?? "solid") === dash.id}
                onPick={() => { change((box) => ({ ...box, outlineDash: dash.id === "solid" ? undefined : dash.id })); close(); }}
              >
                <span className="w-12 border-t-2 border-current" style={{ borderTopStyle: dash.id === "dash" ? "dashed" : dash.id === "dot" ? "dotted" : "solid" }} />
              </MenuChoice>
            ))}
          </RibbonMenu>
          <RibbonMenu icon={<span className="w-4 h-0.75 bg-current rounded-full" />} label={(table.outlineWidth ?? 1) + " pt"} title="Pen Weight" panelClassName="w-44">
            {(close) => (
              <MenuSection title="Pen Weight">
                {OUTLINE_WEIGHTS.map((weight) => (
                  <MenuChoice
                    key={weight}
                    label={weight + " pt"}
                    checked={(table.outlineWidth ?? 1) === weight}
                    onPick={() => { change((box) => ({ ...box, outlineWidth: weight })); close(); }}
                  >
                    <span className="w-12 bg-current rounded-full" style={{ height: Math.max(1, weight * 1.3) + "px" }} />
                  </MenuChoice>
                ))}
              </MenuSection>
            )}
          </RibbonMenu>
          <RibbonMenu icon={<ShapeOutlineIcon />} label="Pen Color" panelClassName="w-52">
            {(close) => (
              <ColorChoices
                themeColors={editor.themeColors}
                noneLabel="No Border"
                current={table.outlineColor}
                onPick={(color) => change((box) => (color ? { ...box, outlineColor: color, tableBorders: box.tableBorders === "none" ? "all" : box.tableBorders } : { ...box, tableBorders: "none" }))}
                close={close}
              />
            )}
          </RibbonMenu>
        </RibbonStack>
        <RibbonButton
          large
          icon={<DrawTableIcon />}
          label="Draw Table"
          active={editor.tableTool === "draw"}
          onClick={() => editor.setTableTool(editor.tableTool === "draw" ? null : "draw")}
          title={editor.tableTool === "draw" ? "Stop drawing (Esc)" : "Drag up or down in a cell to split it into columns, or sideways to split it into rows"}
        />
        <RibbonButton
          large
          icon={<EraserIcon />}
          label="Eraser"
          active={editor.tableTool === "erase"}
          onClick={() => editor.setTableTool(editor.tableTool === "erase" ? null : "erase")}
          title={editor.tableTool === "erase" ? "Stop erasing (Esc)" : "Click lines inside the table to erase them and merge the cells on either side"}
        />
      </RibbonGroup>
    </>
  );
}
