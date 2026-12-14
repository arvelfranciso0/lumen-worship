"use client";

import { cx } from "../../cx";
import type { BulletStyle, SlideTextBox } from "../../data";
import { BULLET_SYMBOLS, MAX_LIST_LEVEL, NUMBERING_STYLES, numberLabel } from "../../sermons/richText";
import type { SermonEditor } from "../useSermonEditor";
import { HorizontalAlignButtons, VERTICAL, VerticalAlignIcon } from "./TextAlignment";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import {
  AlignTextIcon, BulletsIcon, ColumnsIcon, DecreaseIndentIcon, IncreaseIndentIcon, LineSpacingIcon, NumberingIcon, TextDirectionIcon,
} from "../../workspace/ribbonIcons";

const BULLET_CHOICES: { id: BulletStyle; label: string }[] = [
  { id: "disc", label: "Filled Round Bullets" },
  { id: "circle", label: "Hollow Round Bullets" },
  { id: "square", label: "Filled Square Bullets" },
  { id: "hollowSquare", label: "Hollow Square Bullets" },
  { id: "star", label: "Star Bullets" },
  { id: "arrow", label: "Arrow Bullets" },
  { id: "check", label: "Checkmark Bullets" },
];
const LINE_SPACINGS = [1, 1.5, 2, 2.5, 3];
const COLUMN_CHOICES = [{ count: 1, label: "One Column" }, { count: 2, label: "Two Columns" }, { count: 3, label: "Three Columns" }];
const DIRECTIONS: { id: NonNullable<SlideTextBox["textDirection"]>; label: string }[] = [
  { id: "horizontal", label: "Horizontal" },
  { id: "rotate90", label: "Rotate all text 90°" },
  { id: "rotate270", label: "Rotate all text 270°" },
  { id: "stacked", label: "Stacked" },
];

// A grid tile in the Bullets and Numbering menus, outlined when it's the one in use.
function ListTile({ label, active, onPick, children }: { label: string; active: boolean; onPick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="menuitemradio"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={onPick}
      className={cx(
        "h-14 flex flex-col justify-center gap-0.5 px-2 rounded-1.5 border bg-panel2 text-[11px] text-text cursor-pointer hover:border-accent",
        active ? "border-accent" : "border-border"
      )}
    >
      {children}
    </button>
  );
}

const sampleLines = (marker: (index: number) => string) => [1, 2, 3].map((index) => (
  <span key={index} className="flex items-center gap-1.5 leading-none">
    <span className="w-4 text-right">{marker(index)}</span>
    <span className="flex-1 h-px bg-muted/60" />
  </span>
));

// Home → Paragraph, as in PowerPoint: bullets, numbering, list level, line spacing, alignment, columns, text direction
// and where the text sits in its box. It formats the lines the selection touches, else the selected boxes.
export function ParagraphGroup({ editor, hint }: { editor: SermonEditor; hint: string }) {
  const format = editor.paragraphFormat;
  const box = editor.formatBox;
  const off = !format;
  const table = !!box?.table;
  const noLists = off || table;
  const listHint = table ? "Tables don't have bullets, numbering or list levels" : hint;
  const where = (title: string, disabled = off) => (disabled ? (table ? listHint : hint) : title);
  const setBullet = (bullet: BulletStyle | null) => editor.formatParagraphs((current) => {
    const next = { ...current, bullet: bullet ?? undefined };
    if (!bullet) delete next.bullet;
    return next;
  });
  const numbering = !!format?.bullet && NUMBERING_STYLES.includes(format.bullet);
  const bulleted = !!format?.bullet && !numbering;
  const shiftLevel = (direction: 1 | -1) => editor.formatParagraphs((current) => ({
    ...current, level: Math.max(0, Math.min(MAX_LIST_LEVEL, (current.level ?? 0) + direction)),
  }));
  const styleBoxes = (change: (current: SlideTextBox) => SlideTextBox) => editor.styleSelection((current) => (current.table ? current : change(current)));

  return (
    <RibbonGroup label="Paragraph">
      <RibbonStack className={cx(off && "opacity-45")}>
        <div className="flex items-center gap-0.5">
          <RibbonMenu
            keepFocus
            label="Bullets"
            title={where("Bullets", noLists)}
            icon={<BulletsIcon />}
            active={bulleted}
            disabled={noLists}
            onMainClick={() => setBullet(bulleted ? null : "disc")}
            panelClassName="w-64"
          >
            {(close) => (
              <div className="grid grid-cols-3 gap-1.5 p-1">
                <ListTile label="None" active={!format?.bullet} onPick={() => { setBullet(null); close(); }}>
                  <span className="text-center text-[12px]">None</span>
                </ListTile>
                {BULLET_CHOICES.map((choice) => (
                  <ListTile key={choice.id} label={choice.label} active={format?.bullet === choice.id} onPick={() => { setBullet(choice.id); close(); }}>
                    {sampleLines(() => BULLET_SYMBOLS[choice.id] ?? "•")}
                  </ListTile>
                ))}
              </div>
            )}
          </RibbonMenu>
          <RibbonMenu
            keepFocus
            label="Numbering"
            title={where("Numbering", noLists)}
            icon={<NumberingIcon />}
            active={numbering}
            disabled={noLists}
            onMainClick={() => setBullet(numbering ? null : "number")}
            panelClassName="w-64"
          >
            {(close) => (
              <div className="grid grid-cols-3 gap-1.5 p-1">
                <ListTile label="None" active={!format?.bullet} onPick={() => { setBullet(null); close(); }}>
                  <span className="text-center text-[12px]">None</span>
                </ListTile>
                {NUMBERING_STYLES.map((style) => (
                  <ListTile key={style} label={numberLabel(style, 1) + " " + numberLabel(style, 2) + " " + numberLabel(style, 3)} active={format?.bullet === style} onPick={() => { setBullet(style); close(); }}>
                    {sampleLines((index) => numberLabel(style, index))}
                  </ListTile>
                ))}
              </div>
            )}
          </RibbonMenu>
          <RibbonButton iconOnly keepFocus label="Decrease List Level" title={where("Decrease List Level (Shift+Tab)", noLists)} icon={<DecreaseIndentIcon />} disabled={noLists || (format?.level ?? 0) === 0} onClick={() => shiftLevel(-1)} />
          <RibbonButton iconOnly keepFocus label="Increase List Level" title={where("Increase List Level (Tab)", noLists)} icon={<IncreaseIndentIcon />} disabled={noLists} onClick={() => shiftLevel(1)} />
          <RibbonMenu iconOnly keepFocus label="Line Spacing" title={where("Line Spacing", noLists)} icon={<LineSpacingIcon />} disabled={noLists} panelClassName="w-32">
            {(close) => LINE_SPACINGS.map((spacing) => (
              <button
                key={spacing}
                role="menuitemradio"
                aria-checked={format?.lineSpacing === spacing}
                onClick={() => { editor.formatParagraphs((current) => ({ ...current, lineSpacing: spacing })); close(); }}
                className={cx(MENU_ITEM_CLASS, format?.lineSpacing === spacing && "text-accent")}
              >
                {spacing.toFixed(1)}
              </button>
            ))}
          </RibbonMenu>
        </div>
        <div className="flex items-center gap-0.5">
          <HorizontalAlignButtons align={format?.align ?? null} onAlign={editor.alignText} hint={hint} />
          <RibbonMenu iconOnly keepFocus label="Columns" title={where("Columns", noLists)} icon={<ColumnsIcon />} disabled={noLists} panelClassName="w-40">
            {(close) => COLUMN_CHOICES.map((choice) => (
              <button
                key={choice.count}
                role="menuitemradio"
                aria-checked={(box?.columns ?? 1) === choice.count}
                onClick={() => { styleBoxes((current) => ({ ...current, columns: choice.count > 1 ? choice.count : undefined })); close(); }}
                className={cx(MENU_ITEM_CLASS, (box?.columns ?? 1) === choice.count && "text-accent")}
              >
                {choice.label}
              </button>
            ))}
          </RibbonMenu>
          <RibbonMenu iconOnly keepFocus label="Text Direction" title={where("Text Direction", noLists)} icon={<TextDirectionIcon />} disabled={noLists} panelClassName="w-48">
            {(close) => DIRECTIONS.map((direction) => (
              <button
                key={direction.id}
                role="menuitemradio"
                aria-checked={(box?.textDirection ?? "horizontal") === direction.id}
                onClick={() => {
                  styleBoxes((current) => ({ ...current, textDirection: direction.id === "horizontal" ? undefined : direction.id }));
                  close();
                }}
                className={cx(MENU_ITEM_CLASS, (box?.textDirection ?? "horizontal") === direction.id && "text-accent")}
              >
                {direction.label}
              </button>
            ))}
          </RibbonMenu>
          <RibbonMenu iconOnly keepFocus label="Align Text" title={where("Align Text: top, middle or bottom of the box")} icon={<AlignTextIcon />} disabled={off} panelClassName="w-40">
            {(close) => VERTICAL.map((alignment) => (
              <button
                key={alignment.value}
                role="menuitemradio"
                aria-checked={(box?.verticalAlign ?? "middle") === alignment.value}
                onClick={() => { editor.styleSelection((current) => ({ ...current, verticalAlign: alignment.value })); close(); }}
                className={cx(MENU_ITEM_CLASS, (box?.verticalAlign ?? "middle") === alignment.value && "text-accent")}
              >
                <VerticalAlignIcon path={alignment.path} />
                {alignment.label.replace("Align ", "")}
              </button>
            ))}
          </RibbonMenu>
        </div>
      </RibbonStack>
    </RibbonGroup>
  );
}
