"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "../cx";
import { LYRIC_FONTS, type SlideTextBox } from "../data";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { SlideTextBoxes, SlideTextBoxView } from "../presentation/SlideTextBoxes";
import { useSlideTransition } from "../hooks/useSlideTransition";
import { moveElement } from "../stage/stageLayout";
import { boxOnDefaultBackground, onDefaultBackground, resizeBoxFrom, type BoxEdges } from "../sermons/slideDesign";
import { snapBox, type GapArrow, type GuideLine, type GuideRect } from "../sermons/slideGuides";
import { stepLabels } from "./animationParts";
import { ContextMenu, menuPositionOf, type MenuEntry, type MenuPosition } from "./ContextMenu";
import { boxMenuEntries, runBoxShortcut, slideMenuEntries, textEditEntries } from "./slideCommands";
import { slideLookOf } from "./SlidePicture";
import type { SermonEditor } from "./useSermonEditor";
import type { UseLumen } from "../useLumen";

type CanvasMenu =
  | { kind: "box"; boxIds: string[]; position: MenuPosition }
  | { kind: "background"; position: MenuPosition }
  | { kind: "text"; entries: MenuEntry[]; position: MenuPosition };

// origins holds every box being moved as it was when the drag began; a resize has just one.
type Drag = { edges: BoxEdges | null; startX: number; startY: number; origins: SlideTextBox[]; moved: boolean };
// A drag across empty slide that selects the boxes it fully covers; base stays selected when Shift or Ctrl is held.
type Marquee = { startX: number; startY: number; base: string[] };

const round2 = (value: number) => Math.round(value * 100) / 100;

// The rectangle around a group of boxes.
function boundsOf(boxes: GuideRect[]): GuideRect {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

const HANDLES: { edges: BoxEdges; className: string; cursor: string }[] = [
  { edges: { top: true, left: true }, className: "-left-1.5 -top-1.5", cursor: "cursor-nwse-resize" },
  { edges: { top: true }, className: "left-1/2 -translate-x-1/2 -top-1.5", cursor: "cursor-ns-resize" },
  { edges: { top: true, right: true }, className: "-right-1.5 -top-1.5", cursor: "cursor-nesw-resize" },
  { edges: { right: true }, className: "-right-1.5 top-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
  { edges: { bottom: true, right: true }, className: "-right-1.5 -bottom-1.5", cursor: "cursor-nwse-resize" },
  { edges: { bottom: true }, className: "left-1/2 -translate-x-1/2 -bottom-1.5", cursor: "cursor-ns-resize" },
  { edges: { bottom: true, left: true }, className: "-left-1.5 -bottom-1.5", cursor: "cursor-nesw-resize" },
  { edges: { left: true }, className: "-left-1.5 top-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
];

const GUIDE_COLOR = "#ff4d4f";

function GapArrowView({ gap }: { gap: GapArrow }) {
  const horizontal = gap.axis === "horizontal";
  const head = (pointsBack: boolean): React.CSSProperties => horizontal
    ? { position: "absolute", top: -3.5, [pointsBack ? "left" : "right"]: -1, borderTop: "3px solid transparent", borderBottom: "3px solid transparent", [pointsBack ? "borderRight" : "borderLeft"]: "5px solid " + GUIDE_COLOR }
    : { position: "absolute", left: -3.5, [pointsBack ? "top" : "bottom"]: -1, borderLeft: "3px solid transparent", borderRight: "3px solid transparent", [pointsBack ? "borderBottom" : "borderTop"]: "5px solid " + GUIDE_COLOR };
  const style: React.CSSProperties = horizontal
    ? { left: gap.from + "%", width: gap.to - gap.from + "%", top: gap.at + "%", borderTop: "1px dashed " + GUIDE_COLOR }
    : { top: gap.from + "%", height: gap.to - gap.from + "%", left: gap.at + "%", borderLeft: "1px dashed " + GUIDE_COLOR };
  return (
    <div className="absolute" style={style}>
      <span style={head(true)} />
      <span style={head(false)} />
    </div>
  );
}

// Red dashed lines and gap arrows shown while a box is dragged into line.
function SnapGuides({ lines, gaps }: { lines: GuideLine[]; gaps: GapArrow[] }) {
  return (
    <div className="absolute inset-0 pointer-events-none z-20" aria-hidden="true">
      {lines.map((line) => (
        <div
          key={line.axis + line.at}
          className="absolute"
          style={line.axis === "vertical"
            ? { left: line.at + "%", top: line.from + "%", height: line.to - line.from + "%", borderLeft: "1px dashed " + GUIDE_COLOR }
            : { top: line.at + "%", left: line.from + "%", width: line.to - line.from + "%", borderTop: "1px dashed " + GUIDE_COLOR }}
        />
      ))}
      {gaps.map((gap) => <GapArrowView key={gap.axis + gap.from} gap={gap} />)}
    </div>
  );
}

// Keys the whole app handles even while the slide or slide list has focus: present, undo, redo, search.
export function passesToApp(keyEvent: React.KeyboardEvent): boolean {
  return keyEvent.key === "F5" || ((keyEvent.ctrlKey || keyEvent.metaKey) && /^[zyk]$/i.test(keyEvent.key));
}

// The text of the box being edited, read from the editable element.
function editedText(element: HTMLElement): string {
  return element.innerText.replace(/\n$/, "");
}

// Wraps the selected words in [[ ]] to make a fill-in blank, or unwraps a blank already selected.
export function toggleBlank(text: string, start: number, end: number): { text: string; start: number; end: number } | null {
  if (start === end) {
    const before = text.slice(0, start).match(/[\p{L}\p{N}'’-]*$/u)?.[0].length ?? 0;
    const after = text.slice(end).match(/^[\p{L}\p{N}'’-]*/u)?.[0].length ?? 0;
    start -= before;
    end += after;
    if (start === end) return null;
  }
  if (text.slice(start - 2, start) === "[[" && text.slice(end, end + 2) === "]]") {
    return { text: text.slice(0, start - 2) + text.slice(start, end) + text.slice(end + 2), start: start - 2, end: end - 2 };
  }
  return { text: text.slice(0, start) + "[[" + text.slice(start, end) + "]]" + text.slice(end), start: start + 2, end: end + 2 };
}

function caretOffset(element: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.setEnd(node, offset);
  return range.toString().length;
}

function selectTextRange(element: HTMLElement, start: number, end: number) {
  const textNode = element.firstChild ?? element;
  const length = textNode.textContent?.length ?? 0;
  const selection = window.getSelection();
  const range = document.createRange();
  range.setStart(textNode, Math.min(start, length));
  range.setEnd(textNode, Math.min(end, length));
  selection?.removeAllRanges();
  selection?.addRange(range);
}

// Makes the word selected in the box being edited a fill-in blank; false when no box is being edited.
export function toggleBlankInEditedBox(editor: SermonEditor): boolean {
  const element = document.querySelector<HTMLElement>("[data-box-editor]");
  const boxId = editor.editingBoxId;
  const selection = window.getSelection();
  if (!element || !boxId || !selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return false;
  const text = editedText(element);
  const result = toggleBlank(text, caretOffset(element, range.startContainer, range.startOffset), caretOffset(element, range.endContainer, range.endOffset));
  if (!result) return true;
  element.textContent = result.text;
  selectTextRange(element, result.start, result.end);
  editor.updateBox(boxId, (box) => ({ ...box, text: result.text }));
  return true;
}

export function boxTextStyle(box: SlideTextBox): React.CSSProperties {
  return {
    fontSize: box.fontSize + "cqh", color: box.color, textAlign: box.align,
    fontWeight: box.bold ? 700 : 400, fontStyle: box.italic ? "italic" : "normal",
  };
}

// Plain-text editor laid over a box while its words are typed.
function BoxTextEditor({ box, onChange, onDone, onShortcut, onMenu }: {
  box: SlideTextBox;
  onChange: (text: string) => void;
  onDone: () => void;
  onShortcut: (keyEvent: React.KeyboardEvent) => boolean;
  onMenu: (mouseEvent: React.MouseEvent<HTMLElement>) => void;
}) {
  const editableRef = useRef<HTMLDivElement>(null);
  const fontClassName = box.font ? LYRIC_FONTS.find((font) => font.id === box.font)?.className : undefined;

  useLayoutEffect(() => {
    const element = editableRef.current;
    if (!element) return;
    element.textContent = box.text;
    element.focus();
    const selection = window.getSelection();
    selection?.selectAllChildren(element);
    if (box.text) selection?.collapseToEnd();
    // Only the box being edited changes, never the text it starts with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.id]);

  return (
    <div className={cx("absolute inset-0 flex flex-col justify-center leading-[1.15]", fontClassName)} style={boxTextStyle(box)}>
      <div
        ref={editableRef}
        data-box-editor=""
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Text box text"
        onInput={(inputEvent) => onChange(editedText(inputEvent.currentTarget))}
        onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
        onKeyDown={(keyEvent) => {
          keyEvent.stopPropagation();
          if (onShortcut(keyEvent)) return;
          if (keyEvent.key === "Escape") { keyEvent.preventDefault(); onDone(); }
        }}
        onContextMenu={onMenu}
        className="outline-none whitespace-pre-wrap wrap-break-word cursor-text min-h-[1.15em] [text-shadow:0_0.03em_0.15em_rgba(0,0,0,.45)]"
      />
    </div>
  );
}

// The slide being edited, sized to the audience screen's shape: click a box to select it, drag to move, double-click to type.
export function SlideCanvas({ lumen, editor, showStepBadges }: { lumen: UseLumen; editor: SermonEditor; showStepBadges: boolean }) {
  const {
    section, designed, boxes, selectedBoxId, selectedBoxIds, selectedBoxes, editingBoxId, preview, timeline, animations,
    painterSourceId, transitionRun, info,
  } = editor;
  const { state, lyricFamily, outputAspectRatio } = lumen;
  const slideRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const labels = useMemo(() => stepLabels(timeline), [timeline]);
  const transition = section?.transition ?? { type: state.transitionType, durationMs: state.transitionDurationMs };
  const transitionStyle = useSlideTransition(transition.type, transition.durationMs, false);
  const [menu, setMenu] = useState<CanvasMenu | null>(null);
  const [guides, setGuides] = useState<{ lines: GuideLine[]; gaps: GapArrow[] } | null>(null);
  const marqueeRef = useRef<Marquee | null>(null);
  const [marquee, setMarquee] = useState<GuideRect | null>(null);

  // Leaving a slide or selecting another box ends typing.
  useEffect(() => {
    if (editingBoxId && !boxes.some((box) => box.id === editingBoxId)) editor.setEditingBoxId(null);
  }, [boxes, editingBoxId, editor]);

  if (!section) return null;
  const look = slideLookOf(lumen, section);
  const shownBox = (box: SlideTextBox) => (section.lookId ? box : boxOnDefaultBackground(box, lumen.sermonTextColor));
  const plainShown = designed ? section : onDefaultBackground(section, lumen.sermonTextColor);

  // Clicking a box selects it (Shift or Ctrl adds it to the selection); dragging moves every selected box.
  const startDrag = (pointerEvent: React.PointerEvent, box: SlideTextBox, edges: BoxEdges | null) => {
    pointerEvent.stopPropagation();
    if (pointerEvent.button !== 0) return;
    if (painterSourceId && !edges) {
      editor.pasteAnimations(box.id);
      editor.selectBox(box.id);
      return;
    }
    if (!edges && (pointerEvent.shiftKey || pointerEvent.ctrlKey || pointerEvent.metaKey)) {
      pointerEvent.preventDefault();
      editor.toggleBoxSelection(box.id);
      slideRef.current?.focus({ preventScroll: true });
      return;
    }
    if (editingBoxId === box.id && !edges) return;
    pointerEvent.preventDefault();
    const movesGroup = !edges && selectedBoxIds.includes(box.id) && selectedBoxes.length > 1;
    if (!movesGroup) editor.selectBox(box.id);
    slideRef.current?.focus({ preventScroll: true });
    const origins = movesGroup ? selectedBoxes : [box];
    dragRef.current = { edges, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origins, moved: false };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  const continueDrag = (pointerEvent: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = slideRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const deltaX = ((pointerEvent.clientX - drag.startX) / rect.width) * 100;
    const deltaY = ((pointerEvent.clientY - drag.startY) / rect.height) * 100;
    if (!drag.moved && Math.abs(deltaX) + Math.abs(deltaY) < 0.4) return;
    drag.moved = true;
    const movingIds = drag.origins.map((box) => box.id);
    const others = boxes.filter((box) => !movingIds.includes(box.id));
    if (drag.edges) {
      // Resizing only shows the lines the box meets.
      const resized = resizeBoxFrom(drag.origins[0], drag.edges, deltaX, deltaY);
      const met = snapBox(resized, others, false);
      setGuides(met.lines.length > 0 ? { lines: met.lines, gaps: [] } : null);
      editor.updateBox(resized.id, () => resized);
      return;
    }
    // The group moves as one rectangle, which snaps into line unless Alt is held.
    const startBounds = boundsOf(drag.origins);
    const snapped = snapBox(moveElement(startBounds, deltaX, deltaY), others, !pointerEvent.altKey);
    const shiftX = snapped.x - startBounds.x;
    const shiftY = snapped.y - startBounds.y;
    const originsById = new Map(drag.origins.map((box) => [box.id, box]));
    setGuides(snapped.lines.length > 0 || snapped.gaps.length > 0 ? { lines: snapped.lines, gaps: snapped.gaps } : null);
    editor.updateBoxes(movingIds, (box) => {
      const origin = originsById.get(box.id) ?? box;
      return { ...box, x: round2(origin.x + shiftX), y: round2(origin.y + shiftY) };
    });
  };

  const endDrag = () => {
    dragRef.current = null;
    setGuides(null);
  };

  const percentAt = (pointerEvent: React.PointerEvent) => {
    const rect = slideRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(100, Math.max(0, ((pointerEvent.clientX - rect.left) / rect.width) * 100)),
      y: Math.min(100, Math.max(0, ((pointerEvent.clientY - rect.top) / rect.height) * 100)),
    };
  };

  // Pressing on empty slide clears the selection and starts a selection rectangle.
  const startMarquee = (pointerEvent: React.PointerEvent<HTMLDivElement>) => {
    const additive = pointerEvent.shiftKey || pointerEvent.ctrlKey || pointerEvent.metaKey;
    if (!additive) editor.selectBox(null);
    editor.stopPreview();
    editor.setPainterSourceId(null);
    if (pointerEvent.button !== 0 || !designed) return;
    const point = percentAt(pointerEvent);
    marqueeRef.current = { startX: point.x, startY: point.y, base: additive ? selectedBoxIds : [] };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  const continueMarquee = (pointerEvent: React.PointerEvent) => {
    const start = marqueeRef.current;
    if (!start) return;
    const point = percentAt(pointerEvent);
    const area = {
      x: Math.min(start.startX, point.x), y: Math.min(start.startY, point.y),
      w: Math.abs(point.x - start.startX), h: Math.abs(point.y - start.startY),
    };
    if (area.w + area.h < 0.6) return;
    setMarquee(area);
    const covered = boxes
      .filter((box) => box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h)
      .map((box) => box.id);
    editor.selectBoxes([...new Set([...start.base, ...covered])]);
  };

  const endMarquee = () => {
    marqueeRef.current = null;
    setMarquee(null);
  };

  // Starts typing in a plain slide's words, turning them into a text box first.
  const editPlainText = () => {
    const designedBoxes = editor.designCurrent();
    const first = designedBoxes[0];
    if (first) {
      editor.selectBox(first.id);
      editor.setEditingBoxId(first.id);
    } else {
      editor.addTextBox();
    }
  };

  // Opens the menu for a box, or Cut/Copy/Paste while its words are being typed.
  const openBoxMenu = (mouseEvent: React.MouseEvent, box: SlideTextBox) => {
    mouseEvent.preventDefault();
    mouseEvent.stopPropagation();
    const position = menuPositionOf(mouseEvent);
    const textElement = document.querySelector<HTMLElement>("[data-box-editor]");
    if (editingBoxId === box.id && textElement) {
      const blankEntry: MenuEntry = {
        label: "Make Fill-in Blank", onSelect: () => { textElement.focus({ preventScroll: true }); toggleBlankInEditedBox(editor); },
      };
      setMenu({ kind: "text", position, entries: [...textEditEntries(textElement), "separator", blankEntry] });
      return;
    }
    const keepsGroup = selectedBoxIds.includes(box.id);
    if (!keepsGroup) editor.selectBox(box.id);
    slideRef.current?.focus({ preventScroll: true });
    setMenu({ kind: "box", boxIds: keepsGroup ? selectedBoxIds : [box.id], position });
  };

  const menuEntries = (shownMenu: CanvasMenu): MenuEntry[] => {
    if (shownMenu.kind === "text") return shownMenu.entries;
    const menuBoxes = shownMenu.kind === "box" ? boxes.filter((box) => shownMenu.boxIds.includes(box.id)) : [];
    if (menuBoxes.length > 0) return boxMenuEntries(lumen, editor, menuBoxes);
    const slideEntries = slideMenuEntries(lumen, editor, "canvas", editor.slideIndex);
    return designed ? slideEntries : [{ label: "Edit Text", onSelect: editPlainText }, ...slideEntries];
  };

  // Arrow keys nudge the selected boxes (Shift for bigger steps), Delete removes them, Enter types in a single one.
  const onKeyDown = (keyEvent: React.KeyboardEvent) => {
    if (passesToApp(keyEvent)) return;
    keyEvent.stopPropagation();
    const isCommand = keyEvent.ctrlKey || keyEvent.metaKey;
    const selectedIds = selectedBoxes.map((box) => box.id);
    const selected = selectedBoxes.length > 0 ? boxes.find((box) => box.id === selectedBoxId) ?? selectedBoxes[0] : undefined;
    // Tab and Shift+Tab step through the boxes; past the last one focus moves on.
    if (keyEvent.key === "Tab" && !isCommand && boxes.length > 0) {
      const currentIndex = boxes.findIndex((box) => box.id === selectedBoxId);
      const nextIndex = keyEvent.shiftKey ? (currentIndex === -1 ? boxes.length - 1 : currentIndex - 1) : currentIndex + 1;
      if (nextIndex >= 0 && nextIndex < boxes.length) {
        keyEvent.preventDefault();
        editor.selectBox(boxes[nextIndex].id);
      } else {
        editor.selectBox(null);
      }
      return;
    }
    if (isCommand && keyEvent.key.toLowerCase() === "a") {
      keyEvent.preventDefault();
      editor.selectBoxes(boxes.map((box) => box.id));
      return;
    }
    if (selected && runBoxShortcut(editor, selectedBoxes, keyEvent)) return;
    if (!selected) {
      if (isCommand && keyEvent.key.toLowerCase() === "d") { keyEvent.preventDefault(); editor.duplicateSlides([editor.slideIndex]); }
      if (keyEvent.key === "PageDown" || keyEvent.key === "ArrowDown") { keyEvent.preventDefault(); editor.goToSlide(editor.slideIndex + 1 < editor.slides.length ? editor.slideIndex + 1 : editor.slideIndex); }
      if (keyEvent.key === "PageUp" || keyEvent.key === "ArrowUp") { keyEvent.preventDefault(); editor.goToSlide(editor.slideIndex - 1); }
      return;
    }
    const step = keyEvent.shiftKey ? 5 : 0.5;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    if (deltas[keyEvent.key]) {
      keyEvent.preventDefault();
      editor.updateBoxes(selectedIds, (box) => moveElement(box, ...deltas[keyEvent.key]));
    } else if (keyEvent.key === "Delete" || keyEvent.key === "Backspace") {
      keyEvent.preventDefault();
      editor.removeBoxes(selectedIds);
    } else if ((keyEvent.key === "Enter" || keyEvent.key === "F2") && selectedBoxes.length === 1) {
      keyEvent.preventDefault();
      editor.setEditingBoxId(selected.id);
    } else if (keyEvent.key === "Escape") {
      editor.selectBox(null);
    } else if ((keyEvent.ctrlKey || keyEvent.metaKey) && keyEvent.key.toLowerCase() === "d") {
      keyEvent.preventDefault();
      editor.duplicateBoxes(selectedIds);
    }
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 flex items-center justify-center p-[18px_24px]" style={{ containerType: "size" }}>
      <div
        ref={slideRef}
        tabIndex={0}
        role="application"
        aria-label="Slide. Click a text box to select it, drag to move it, double-click to type."
        onKeyDown={onKeyDown}
        onPointerDown={startMarquee}
        onPointerMove={continueMarquee}
        onPointerUp={endMarquee}
        onPointerCancel={endMarquee}
        onContextMenu={(mouseEvent) => {
          mouseEvent.preventDefault();
          editor.selectBox(null);
          slideRef.current?.focus({ preventScroll: true });
          setMenu({ kind: "background", position: menuPositionOf(mouseEvent) });
        }}
        className={cx(
          "relative overflow-hidden bg-black outline-none select-none shadow-[0_6px_28px_rgba(0,0,0,.35)] ring-1 ring-border2",
          "focus-visible:ring-2 focus-visible:ring-accent", lyricFamily
        )}
        style={{ width: "min(100cqw, calc(100cqh * " + outputAspectRatio + "))", aspectRatio: outputAspectRatio, containerType: "size" }}
      >
        <div key={transitionRun} className="absolute inset-0" style={transitionRun > 0 ? transitionStyle : undefined}>
          <LookBackground look={look} preview slideFit={info.slideFit} />
          {!designed && (
            <>
              <SlideStage
                lines={section.lines}
                caption={section.caption ?? ""}
                lyricStyle={state.lyricStyle}
                fontClassName={lyricFamily}
                scale={state.scale}
                textBoxes={plainShown.textBoxes}
              />
              {!preview && (
                <button
                  onDoubleClick={editPlainText}
                  onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
                  title="Double-click to edit this text"
                  className="absolute inset-[8%] border border-dashed border-transparent bg-transparent cursor-text hover:border-white/40"
                  aria-label="Edit slide text"
                />
              )}
            </>
          )}
          {designed && preview && (
            <SlideTextBoxes key={preview.run} boxes={boxes.map(shownBox)} animations={animations} revealStep={preview.step} animate />
          )}
          {designed && !preview && boxes.map((box) => {
            const isSelected = selectedBoxIds.includes(box.id);
            const isEditing = box.id === editingBoxId;
            const boxLabels = showStepBadges ? [...new Set(animations
              .filter((animation) => animation.boxId === box.id)
              .map((animation) => labels.get(animation.id) ?? "")
              .filter(Boolean))] : [];
            return (
              <div
                key={box.id}
                data-box-id={box.id}
                onPointerDown={(pointerEvent) => startDrag(pointerEvent, box, null)}
                onPointerMove={continueDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDoubleClick={() => editor.setEditingBoxId(box.id)}
                onContextMenu={(mouseEvent) => openBoxMenu(mouseEvent, box)}
                title={painterSourceId ? "Click to give this box the same animations" : undefined}
                className={cx(
                  "absolute touch-none",
                  painterSourceId ? "cursor-copy" : isEditing ? "cursor-text" : "cursor-move",
                  isSelected ? "outline-[1.5px] outline-accent z-10" : "outline-1 outline-dashed outline-neutral-400/45 hover:outline-neutral-400/90"
                )}
                style={{ left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%" }}
              >
                {isEditing ? (
                  <BoxTextEditor
                    box={shownBox(box)}
                    onChange={(text) => editor.updateBox(box.id, (current) => ({ ...current, text }))}
                    onDone={() => { editor.setEditingBoxId(null); slideRef.current?.focus({ preventScroll: true }); }}
                    onShortcut={(keyEvent) => runBoxShortcut(editor, [box], keyEvent)}
                    onMenu={(mouseEvent) => openBoxMenu(mouseEvent, box)}
                  />
                ) : box.text ? (
                  <SlideTextBoxView box={{ ...shownBox(box), x: 0, y: 0, w: 100, h: 100 }} />
                ) : (
                  <div
                    className="absolute inset-0 flex flex-col justify-center text-white/45 leading-[1.15]"
                    style={{ ...boxTextStyle(box), color: undefined }}
                  >
                    {box.placeholder || "Click to add text"}
                  </div>
                )}
                {boxLabels.length > 0 && (
                  <span
                    className="absolute left-0 -top-5 px-1.5 h-4.5 flex items-center rounded-1 bg-accent text-white text-[10px] font-semibold whitespace-nowrap"
                    title="Which press of Next plays this box's animations; ⚡ plays as the slide appears"
                  >
                    {boxLabels.join(" · ")}
                  </span>
                )}
                {isSelected && !isEditing && selectedBoxes.length === 1 && HANDLES.map((handle) => (
                  <span
                    key={handle.className}
                    onPointerDown={(pointerEvent) => startDrag(pointerEvent, box, handle.edges)}
                    onPointerMove={continueDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    aria-hidden="true"
                    className={cx("absolute w-2.5 h-2.5 bg-white border border-accent rounded-full touch-none", handle.className, handle.cursor)}
                  />
                ))}
              </div>
            );
          })}
          {guides && <SnapGuides lines={guides.lines} gaps={guides.gaps} />}
          {marquee && (
            <div
              className="absolute border border-accent bg-accent/10 pointer-events-none z-20"
              style={{ left: marquee.x + "%", top: marquee.y + "%", width: marquee.w + "%", height: marquee.h + "%" }}
            />
          )}
        </div>
      </div>
      {menu && (
        <ContextMenu
          label={menu.kind === "box" ? "Text box" : menu.kind === "text" ? "Text" : "Slide"}
          position={menu.position}
          entries={menuEntries(menu)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
