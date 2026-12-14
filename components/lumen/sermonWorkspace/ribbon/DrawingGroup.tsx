"use client";

import type { ReactNode } from "react";
import { cx } from "../../cx";
import type { SlideShape, SlideTextBox } from "../../data";
import {
  GALLERY_SHAPES, isLineShape, OUTLINE_DASHES, OUTLINE_WEIGHTS, quickStylesFor, SHAPE_EFFECTS, SHAPE_GROUPS, SHAPES,
  shapeInfo, STANDARD_COLORS, type BoxAlignment, alignBoxes,
} from "../../sermons/slideShapes";
import type { SermonEditor } from "../useSermonEditor";
import { MENU_ITEM_CLASS, RibbonGallery, RibbonGroup, RibbonMenu, RibbonStack } from "../../workspace/RibbonParts";
import { ArrangeIcon, QuickStylesIcon, ShapeEffectsIcon, ShapeFillIcon, ShapeOutlineIcon } from "../../workspace/ribbonIcons";

// The box's turn after adding degrees, kept between 0 and 359; 0 is unset.
const turned = (box: SlideTextBox, degrees: number) => (((box.rotation ?? 0) + degrees) % 360 + 360) % 360 || undefined;

export const MENU_HEADING_CLASS = "px-2.5 pt-1.5 pb-1 text-[11px] font-semibold text-muted select-none";

// A small outline drawing of a shape, for the gallery and the Shapes menu.
function ShapeIcon({ shape }: { shape: SlideShape }) {
  if (isLineShape(shape)) {
    return (
      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true">
        <path d="M3 3 17 17" />
        {shape === "arrowLine" && <path d="M17 17h-6M17 17v-6" />}
      </svg>
    );
  }
  return (
    <svg viewBox="-6 -6 112 112" className="w-4 h-4" aria-hidden="true">
      <path d={shapeInfo(shape).path} fill="none" stroke="currentColor" strokeWidth={9} strokeLinejoin="round" />
    </svg>
  );
}

function ShapeButton({ shape, onPick }: { shape: SlideShape; onPick: (shape: SlideShape) => void }) {
  const name = shapeInfo(shape).name;
  return (
    <button
      onClick={() => onPick(shape)}
      title={name}
      aria-label={name}
      className="w-6 h-6 flex items-center justify-center rounded-1 border-none bg-transparent text-text cursor-pointer snap-start hover:bg-raise"
    >
      <ShapeIcon shape={shape} />
    </button>
  );
}

function Swatch({ color, name, onPick }: { color: string; name: string; onPick: () => void }) {
  return (
    <button
      onClick={onPick}
      title={name}
      aria-label={name}
      className="w-5 h-5 rounded-0.75 border border-border2 cursor-pointer hover:outline-2 hover:outline-accent"
      style={{ background: color }}
    />
  );
}

// The slide's theme colors and the standard colors, a "no color" choice and a picker for any other color.
export function ColorChoices({ themeColors, noneLabel, current, onPick, close }: {
  themeColors: string[];
  noneLabel: string;
  current: string | undefined;
  onPick: (color: string | undefined) => void;
  close: () => void;
}) {
  const pick = (color: string | undefined) => { onPick(color); close(); };
  return (
    <>
      <div className={MENU_HEADING_CLASS}>Theme Colors</div>
      <div className="flex gap-1 px-2.5">
        {themeColors.map((color) => <Swatch key={color} color={color} name={color} onPick={() => pick(color)} />)}
      </div>
      <div className={MENU_HEADING_CLASS}>Standard Colors</div>
      <div className="grid grid-cols-6 gap-1 px-2.5 pb-1">
        {STANDARD_COLORS.map((color) => <Swatch key={color} color={color} name={color} onPick={() => pick(color)} />)}
      </div>
      <div className="h-px bg-border my-1" />
      <button role="menuitem" onClick={() => pick(undefined)} className={MENU_ITEM_CLASS}>{noneLabel}</button>
      <label className={cx(MENU_ITEM_CLASS, "relative")}>
        More Colors…
        <input
          type="color"
          value={current ?? "#4472c4"}
          aria-label="More colors"
          onChange={(changeEvent) => onPick(changeEvent.target.value)}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </label>
    </>
  );
}

// A Quick Style tile: "Abc" drawn with the style's fill, outline, text color and effect.
function QuickStyleTile({ box }: { box: SlideTextBox }) {
  return (
    <span
      className="w-11 h-7 flex items-center justify-center rounded-1 text-[11px] font-semibold"
      style={{
        background: box.fill ?? "transparent",
        border: box.outlineColor ? (box.outlineWidth ?? 1) * 1.2 + "px solid " + box.outlineColor : "1px solid transparent",
        color: box.fill ? box.color : box.outlineColor,
        boxShadow: box.effect === "shadow" ? "2px 3px 4px rgba(0,0,0,.45)" : undefined,
      }}
    >
      Abc
    </span>
  );
}

export function MenuSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className={MENU_HEADING_CLASS}>{title}</div>
      {children}
    </>
  );
}

// Home → Drawing, like PowerPoint's: insert shapes, arrange them, and set their style, fill, outline and effects.
export function DrawingGroup({ editor }: { editor: SermonEditor }) {
  const selected = editor.selectedBoxes;
  const selectedIds = selected.map((box) => box.id);
  const box = editor.selectedBox;
  const none = selected.length === 0;
  const hint = none ? "Select a shape or text box first" : undefined;
  const style = (change: (box: SlideTextBox) => SlideTextBox) => editor.updateBoxes(selectedIds, change);
  const align = (alignment: BoxAlignment) => editor.setBoxes((boxes) => alignBoxes(boxes, selectedIds, alignment));
  const sample: SlideTextBox = { id: "", text: "", x: 0, y: 0, w: 0, h: 0, fontSize: 5, align: "center", color: "#ffffff" };
  const quickStyles = quickStylesFor(editor.shapeColors);
  const styleRows = [0, 1, 2, 3].map((styleIndex) => editor.shapeColors.map((_color, colorIndex) => quickStyles[colorIndex * 4 + styleIndex]));

  return (
    <RibbonGroup label="Drawing">
      <RibbonGallery
        label="Shapes"
        columns={8}
        activeIndex={-1}
        more={{
          panelClassName: "w-72",
          content: (close) => SHAPE_GROUPS.map((group) => (
            <MenuSection key={group} title={group}>
              <div className="flex flex-wrap gap-0.5 px-2">
                {SHAPES.filter((shape) => shape.group === group).map((shape) => (
                  <ShapeButton key={shape.id} shape={shape.id} onPick={(picked) => { editor.addShape(picked); close(); }} />
                ))}
              </div>
            </MenuSection>
          )),
        }}
      >
        {[...GALLERY_SHAPES, ...SHAPES.map((shape) => shape.id).filter((shape) => !GALLERY_SHAPES.includes(shape))].map((shape) => (
          <ShapeButton key={shape} shape={shape} onPick={editor.addShape} />
        ))}
      </RibbonGallery>

      <RibbonMenu large icon={<ArrangeIcon />} label="Arrange" disabled={none} title={hint ?? "Order, align and flip the selected objects"} panelClassName="w-56">
        {(close) => {
          const run = (action: () => void) => { action(); close(); };
          return (
            <>
              <MenuSection title="Order Objects">
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.arrangeBoxes(selectedIds, "front"))}>Bring to Front</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.arrangeBoxes(selectedIds, "back"))}>Send to Back</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.arrangeBoxes(selectedIds, "forward"))}>Bring Forward</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.arrangeBoxes(selectedIds, "backward"))}>Send Backward</button>
              </MenuSection>
              <div className="h-px bg-border my-1" />
              <MenuSection title="Group Objects">
                <GroupMenuItems editor={editor} run={run} />
              </MenuSection>
              <div className="h-px bg-border my-1" />
              <MenuSection title={selected.length > 1 ? "Align Selected Objects" : "Align to Slide"}>
                <div className="grid grid-cols-2">
                  {([["left", "Align Left"], ["top", "Align Top"], ["center", "Align Center"], ["middle", "Align Middle"], ["right", "Align Right"], ["bottom", "Align Bottom"]] as const).map(([alignment, label]) => (
                    <button key={alignment} role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => align(alignment))}>{label}</button>
                  ))}
                </div>
              </MenuSection>
              <div className="h-px bg-border my-1" />
              <MenuSection title="Rotate">
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => style((current) => ({ ...current, rotation: turned(current, 90) })))}>Rotate Right 90°</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => style((current) => ({ ...current, rotation: turned(current, -90) })))}>Rotate Left 90°</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} disabled={!selected.some((current) => current.rotation)} onClick={() => run(() => style((current) => ({ ...current, rotation: undefined })))}>Reset Rotation</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => style((current) => ({ ...current, flipV: !current.flipV || undefined })))}>Flip Vertical</button>
                <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => style((current) => ({ ...current, flipH: !current.flipH || undefined })))}>Flip Horizontal</button>
              </MenuSection>
              <div className="h-px bg-border my-1" />
              <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.duplicateBoxes(selectedIds))}>Duplicate <span className="ml-auto text-faint">Ctrl+D</span></button>
              <button role="menuitem" className={MENU_ITEM_CLASS} onClick={() => run(() => editor.removeBoxes(selectedIds))}>Delete <span className="ml-auto text-faint">Del</span></button>
            </>
          );
        }}
      </RibbonMenu>

      <RibbonMenu large icon={<QuickStylesIcon />} label="Quick Styles" disabled={none} title={hint ?? "Pick a ready-made fill, outline and effect"} panelClassName="p-2">
        {(close) => (
          <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(" + editor.shapeColors.length + ", auto)" }}>
            {styleRows.flat().map((quickStyle) => (
              <button
                key={quickStyle.id}
                role="menuitem"
                title={quickStyle.label}
                aria-label={quickStyle.label}
                onClick={() => { style(quickStyle.apply); close(); }}
                className="p-0.5 rounded-1.5 border-none bg-white cursor-pointer hover:outline-2 hover:outline-accent"
              >
                <QuickStyleTile box={quickStyle.apply(sample)} />
              </button>
            ))}
          </div>
        )}
      </RibbonMenu>

      <RibbonStack className={cx("gap-0 [&_button]:h-5.75", none && "opacity-45")}>
        <RibbonMenu icon={<ShapeFillIcon />} label="Shape Fill" disabled={none} title={hint ?? "Color inside the selected shapes"} panelClassName="w-52">
          {(close) => <ColorChoices themeColors={editor.themeColors} noneLabel="No Fill" current={box?.fill} onPick={(fill) => style((current) => ({ ...current, fill }))} close={close} />}
        </RibbonMenu>
        <RibbonMenu icon={<ShapeOutlineIcon />} label="Shape Outline" disabled={none} title={hint ?? "Color, weight and dashes of the selected shapes' edges"} panelClassName="w-52 max-h-[70vh] overflow-y-auto">
          {(close) => (
            <>
              <ColorChoices
                themeColors={editor.themeColors}
                noneLabel="No Outline"
                current={box?.outlineColor}
                onPick={(outlineColor) => style((current) => ({ ...current, outlineColor, outlineWidth: outlineColor ? current.outlineWidth ?? 1 : undefined }))}
                close={close}
              />
              <div className="h-px bg-border my-1" />
              <MenuSection title="Weight">
                {OUTLINE_WEIGHTS.map((weight) => (
                  <button
                    key={weight}
                    role="menuitemradio"
                    aria-checked={box?.outlineWidth === weight}
                    onClick={() => { style((current) => ({ ...current, outlineWidth: weight, outlineColor: current.outlineColor ?? current.color })); close(); }}
                    className={cx(MENU_ITEM_CLASS, box?.outlineWidth === weight && "bg-accent-soft")}
                  >
                    <span className="w-14 bg-current rounded-full" style={{ height: Math.max(1, weight * 1.3) + "px" }} />
                    {weight} pt
                  </button>
                ))}
              </MenuSection>
              <div className="h-px bg-border my-1" />
              <MenuSection title="Dashes">
                {OUTLINE_DASHES.map((dash) => (
                  <button
                    key={dash.id}
                    role="menuitemradio"
                    aria-checked={(box?.outlineDash ?? "solid") === dash.id}
                    onClick={() => {
                      style((current) => ({ ...current, outlineDash: dash.id === "solid" ? undefined : dash.id, outlineColor: current.outlineColor ?? current.color }));
                      close();
                    }}
                    className={cx(MENU_ITEM_CLASS, (box?.outlineDash ?? "solid") === dash.id && "bg-accent-soft")}
                  >
                    <span className="w-14 border-t-2 border-current" style={{ borderTopStyle: dash.id === "dash" ? "dashed" : dash.id === "dot" ? "dotted" : "solid" }} />
                    {dash.label}
                  </button>
                ))}
              </MenuSection>
            </>
          )}
        </RibbonMenu>
        <RibbonMenu icon={<ShapeEffectsIcon />} label="Shape Effects" disabled={none} title={hint ?? "Shadow, glow or soft edges"} panelClassName="w-44">
          {(close) => SHAPE_EFFECTS.map((effect) => (
            <button
              key={effect.label}
              role="menuitemradio"
              aria-checked={(box?.effect ?? null) === effect.id}
              onClick={() => { style((current) => ({ ...current, effect: effect.id ?? undefined })); close(); }}
              className={cx(MENU_ITEM_CLASS, (box?.effect ?? null) === effect.id && "bg-accent-soft")}
            >
              {effect.label}
            </button>
          ))}
        </RibbonMenu>
      </RibbonStack>
    </RibbonGroup>
  );
}

// Group, Ungroup and Regroup, as in PowerPoint's Arrange menu.
function GroupMenuItems({ editor, run }: { editor: SermonEditor; run: (action: () => void) => void }) {
  return (
    <>
      <button role="menuitem" className={MENU_ITEM_CLASS} disabled={!editor.canGroupSelection} onClick={() => run(editor.groupSelection)}>Group <span className="ml-auto text-faint">Ctrl+G</span></button>
      <button role="menuitem" className={MENU_ITEM_CLASS} disabled={!editor.canUngroupSelection} onClick={() => run(editor.ungroupSelection)}>Ungroup <span className="ml-auto text-faint">Ctrl+Shift+G</span></button>
      <button role="menuitem" className={MENU_ITEM_CLASS} disabled={!editor.canRegroup} onClick={() => run(editor.regroup)}>Regroup</button>
    </>
  );
}
