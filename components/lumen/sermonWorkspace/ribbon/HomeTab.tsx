"use client";

import { cx } from "../../cx";
import { LYRIC_FONTS, type LyricFontId, type SlideTextBox } from "../../data";
import { SLIDE_LAYOUTS, type SlideLayoutId } from "../../sermons/slideDesign";
import { addSlideWithLayout, MAX_FONT_SIZE, MIN_FONT_SIZE, stepFontSize } from "../slideCommands";
import type { SermonEditor } from "../useSermonEditor";
import { MENU_ITEM_CLASS, RibbonButton, RibbonGroup, RibbonMenu, RibbonNumber, RibbonStack } from "./RibbonParts";
import { DeleteIcon, DuplicateSlideIcon, NewSlideIcon } from "./ribbonIcons";

const ALIGNMENTS: { value: SlideTextBox["align"]; label: string; shortcut: string; lines: [number, number][] }[] = [
  { value: "left", label: "Align left", shortcut: "Ctrl+L", lines: [[3, 18], [3, 13], [3, 16]] },
  { value: "center", label: "Center", shortcut: "Ctrl+E", lines: [[3, 21], [6, 18], [4.5, 19.5]] },
  { value: "right", label: "Align right", shortcut: "Ctrl+R", lines: [[6, 21], [11, 21], [8, 21]] },
];

function AlignIcon({ lines }: { lines: [number, number][] }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
      {lines.map(([start, end], lineIndex) => <line key={lineIndex} x1={start} x2={end} y1={6 + lineIndex * 6} y2={6 + lineIndex * 6} />)}
    </svg>
  );
}

// A small drawing of a layout's boxes, for the New Slide menu.
function LayoutPicture({ layoutId }: { layoutId: SlideLayoutId }) {
  const layout = SLIDE_LAYOUTS.find((candidate) => candidate.id === layoutId);
  return (
    <span className="relative flex-none w-14 aspect-video rounded-1 border border-border2 bg-panel2">
      {layout?.boxes.map((box, boxIndex) => (
        <span
          key={boxIndex}
          className={cx("absolute rounded-0.5 border border-dashed", box.bold ? "border-accent/70 bg-accent/15" : "border-muted/50")}
          style={{ left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%" }}
        />
      ))}
    </span>
  );
}

// "New Slide" split button: adds a Title and Content slide, or one of the layouts from its menu.
export function NewSlideMenu({ editor }: { editor: SermonEditor }) {
  return (
    <RibbonMenu
      large
      icon={<NewSlideIcon />}
      label="New Slide"
      title="Add a slide after this one (Ctrl+M)"
      onMainClick={() => addSlideWithLayout(editor, "titleContent")}
      panelClassName="w-60"
    >
      {(close) => SLIDE_LAYOUTS.map((layout) => (
        <button key={layout.id} role="menuitem" onClick={() => { addSlideWithLayout(editor, layout.id); close(); }} className={MENU_ITEM_CLASS}>
          <LayoutPicture layoutId={layout.id} />
          {layout.label}
        </button>
      ))}
    </RibbonMenu>
  );
}

// Home: slides, then the selected text box's font and alignment.
export function HomeTab({ editor }: { editor: SermonEditor }) {
  const box = editor.selectedBox;
  const selectedIds = editor.selectedBoxes.map((selected) => selected.id);
  const setBox = (change: (box: SlideTextBox) => SlideTextBox) => { if (box) editor.updateBoxes(selectedIds, change); };
  const noBoxHint = editor.designed ? "Select a text box first" : "Double-click the slide's text, or insert a text box, first";

  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideMenu editor={editor} />
        <RibbonStack>
          <RibbonButton icon={<DuplicateSlideIcon />} label="Duplicate" onClick={() => editor.duplicateSlides(editor.selectedSlideIndexes)} title="Duplicate the selected slides (Ctrl+D)" />
          <RibbonButton
            icon={<DeleteIcon />}
            label="Delete"
            disabled={editor.selectedSlideIndexes.length >= editor.slides.length}
            onClick={() => editor.deleteSlides(editor.selectedSlideIndexes)}
            title={editor.selectedSlideIndexes.length >= editor.slides.length ? "A sermon keeps at least one slide" : "Delete the selected slides"}
          />
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Font">
        <RibbonStack className={cx(!box && "opacity-45")}>
          <div className="flex items-center gap-1" title={box ? undefined : noBoxHint}>
            <select
              value={box?.font ?? ""}
              disabled={!box}
              aria-label="Font"
              onChange={(changeEvent) => setBox((current) => ({ ...current, font: (changeEvent.target.value || undefined) as LyricFontId | undefined }))}
              className="w-34 h-6.5 px-1 rounded-1.25 border border-border bg-panel text-[12px] text-text"
            >
              <option value="">Same as lyrics</option>
              {LYRIC_FONTS.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}
            </select>
            <RibbonNumber
              label=""
              value={box?.fontSize ?? 8}
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              step={0.5}
              disabled={!box}
              width="w-16"
              title="Text size, as a share of the slide's height"
              onChange={(value) => setBox((current) => ({ ...current, fontSize: value }))}
            />
          </div>
          <div className="flex items-center gap-0.5" title={box ? undefined : noBoxHint}>
            <RibbonButton iconOnly keepFocus label="Increase font size" title="Increase font size (Ctrl+])" icon={<span className="text-[13px] font-semibold">A<sup className="text-[8px]">+</sup></span>} disabled={!box} onClick={() => setBox((current) => ({ ...current, fontSize: stepFontSize(current.fontSize, 1) }))} />
            <RibbonButton iconOnly keepFocus label="Decrease font size" title="Decrease font size (Ctrl+[)" icon={<span className="text-[11px] font-semibold">A<sup className="text-[8px]">−</sup></span>} disabled={!box} onClick={() => setBox((current) => ({ ...current, fontSize: stepFontSize(current.fontSize, -1) }))} />
            <span className="w-px h-4 bg-border mx-1" />
            <RibbonButton iconOnly keepFocus label="Bold" title="Bold (Ctrl+B)" icon={<span className="font-bold text-[13px]">B</span>} active={!!box?.bold} disabled={!box} onClick={() => setBox((current) => ({ ...current, bold: !box?.bold }))} />
            <RibbonButton iconOnly keepFocus label="Italic" title="Italic (Ctrl+I)" icon={<span className="italic font-serif text-[14px]">I</span>} active={!!box?.italic} disabled={!box} onClick={() => setBox((current) => ({ ...current, italic: !box?.italic }))} />
            <label className={cx("h-6.5 px-1 flex items-center gap-1 rounded-1.25 text-[12px]", box ? "cursor-pointer hover:bg-raise" : "pointer-events-none")} title="Font color">
              <span className="flex flex-col items-center leading-none">
                <span className="font-semibold text-[12.5px]">A</span>
                <span className="w-3.5 h-0.75 rounded-full" style={{ background: box?.color ?? "#ffffff" }} />
              </span>
              <input
                type="color"
                value={box?.color ?? "#ffffff"}
                disabled={!box}
                aria-label="Font color"
                onChange={(changeEvent) => setBox((current) => ({ ...current, color: changeEvent.target.value }))}
                className="w-0 h-0 opacity-0"
              />
            </label>
          </div>
        </RibbonStack>
      </RibbonGroup>

      <RibbonGroup label="Paragraph">
        <div className={cx("flex items-center gap-0.5", !box && "opacity-45")} title={box ? undefined : noBoxHint}>
          {ALIGNMENTS.map((alignment) => (
            <RibbonButton
              key={alignment.value}
              iconOnly
              keepFocus
              label={alignment.label}
              title={alignment.label + " (" + alignment.shortcut + ")"}
              icon={<AlignIcon lines={alignment.lines} />}
              active={box?.align === alignment.value}
              disabled={!box}
              onClick={() => setBox((current) => ({ ...current, align: alignment.value }))}
            />
          ))}
        </div>
      </RibbonGroup>

      <RibbonGroup label="Arrange">
        <RibbonStack className={cx(!box && "opacity-45")}>
          <RibbonButton label="Duplicate box" title="Duplicate the selected boxes (Ctrl+D)" disabled={!box} onClick={() => editor.duplicateBoxes(selectedIds)} />
          <RibbonButton label="Delete box" title="Delete the selected boxes (Del)" disabled={!box} onClick={() => editor.removeBoxes(selectedIds)} />
        </RibbonStack>
        <RibbonStack className={cx(!box && "opacity-45")}>
          <RibbonButton label="Bring to Front" title="Bring to Front (Ctrl+Shift+])" disabled={!box} onClick={() => editor.arrangeBoxes(selectedIds, "front")} />
          <RibbonButton label="Send to Back" title="Send to Back (Ctrl+Shift+[)" disabled={!box} onClick={() => editor.arrangeBoxes(selectedIds, "back")} />
        </RibbonStack>
      </RibbonGroup>
    </>
  );
}
