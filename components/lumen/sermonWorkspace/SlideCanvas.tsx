"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "../cx";
import type { CharStyle, SlideTextBox } from "../data";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { SlideTextBoxes, SlideTextBoxView } from "../presentation/SlideTextBoxes";
import { shapeTextPadding, SlideShapeLayer, VERTICAL_ALIGNMENT } from "../presentation/SlideShapeLayer";
import {
  clearTableCells, fitTableRows, insertTableRow, mergeTableCells, resizeTrack, tableMinSize, tableTrackMinimum, trackShares,
} from "../sermons/slideTables";
import { hasShape, isLineShape } from "../sermons/slideShapes";
import { useSlideTransition } from "../hooks/useSlideTransition";
import { moveElement } from "../stage/stageLayout";
import { boxOnDefaultBackground, PLAIN_TEXT_AREA, resizeBoxFrom, type BoxEdges } from "../sermons/slideDesign";
import { fitForLines, lyricStyleOn, STAGE_FONT_SIZE_RATIO } from "../presentation/stage";
import { snapBox, type GapArrow, type GuideLine, type GuideRect } from "../sermons/slideGuides";
import { boundsOf, groupIdOf, groupMemberIds, scaleIntoBounds, selectedGroupId } from "../sermons/slideGroups";
import { stepLabels } from "./animationParts";
import { ContextMenu, menuPositionOf, type MenuEntry, type MenuPosition } from "./ContextMenu";
import { alongBox, boxTextStyle } from "./canvasHelpers";
import { RichTextEditable, rangeEnd, rangeStart, type TextRange } from "./RichTextEditable";
import { boxCharStyle, replaceRange, type RichValue } from "../sermons/richText";
import { fontClassOfStyle, boxTextCss, textFlowCss } from "../presentation/richTextCss";
import { richValueOf } from "../sermons/textFormat";
import { boxMenuEntries, runBoxShortcut, slideMenuEntries, tableMenuEntries, textEditEntries } from "./slideCommands";
import {
  columnContentWidths, rowContentHeights, TableEditor, tableCellAtPoint, TableEraserLines, TablePen, TableTrackHandles,
} from "./SlideTableEditor";
import { shownSection, slideLookOf } from "./SlidePicture";
import type { SermonEditor } from "./useSermonEditor";
import { VideoBoxPlayer } from "./VideoBoxPlayer";
import type { UseLumen } from "../useLumen";

type CanvasMenu =
  | { kind: "box"; boxIds: string[]; position: MenuPosition }
  | { kind: "background"; position: MenuPosition }
  | { kind: "text"; entries: MenuEntry[]; position: MenuPosition; tableBoxId?: string };

// origins holds every box being moved as it was when the drag began; a resize has just one.
// least is how small a table being resized may get, measured from its words when the drag began.
// pickOnClick is the box of a selected group that a click without a drag selects on its own.
type Drag = {
  edges: BoxEdges | null; startX: number; startY: number; origins: SlideTextBox[]; moved: boolean;
  least?: { w: number; h: number }; pickOnClick?: string;
};
// A press on a plain slide's text, which becomes a box drag once the pointer moves.
type PlainDrag = { edges: BoxEdges | null; startX: number; startY: number };
// A drag across empty slide that selects the boxes it fully covers; base stays selected when Shift or Ctrl is held.
type Marquee = { startX: number; startY: number; base: string[] };

const round2 = (value: number) => Math.round(value * 100) / 100;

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

// Makes the word selected in the box being edited a fill-in blank, keeping its formatting; false when no box is being edited.
export function toggleBlankInEditedBox(editor: SermonEditor): boolean {
  const selection = editor.textSelection;
  const box = editor.boxes.find((candidate) => candidate.id === editor.editingBoxId);
  if (!box || !selection || selection.cell || selection.boxId !== box.id) return false;
  const result = toggleBlank(box.text, rangeStart(selection.range), rangeEnd(selection.range));
  if (!result) return true;
  let value = richValueOf(box, null);
  if (result.text.length > box.text.length) {
    value = replaceRange(value, result.end - 2, result.end - 2, "]]");
    value = replaceRange(value, result.start - 2, result.start - 2, "[[");
  } else {
    value = replaceRange(value, result.end, result.end + 2, "");
    value = replaceRange(value, result.start, result.start + 2, "");
  }
  editor.setEditedText(box.id, null, value, { anchor: result.start, focus: result.end });
  return true;
}

// The editor laid over a box while its words are typed, with formatting per letter and per line.
function BoxTextEditor({ box, range, pendingStyle, onChange, onRange, onDone, onShortcut, onMenu }: {
  box: SlideTextBox;
  range: TextRange | null;
  pendingStyle: CharStyle | null;
  onChange: (value: RichValue, range: TextRange) => void;
  onRange: (range: TextRange) => void;
  onDone: () => void;
  onShortcut: (keyEvent: React.KeyboardEvent) => boolean;
  onMenu: (mouseEvent: React.MouseEvent<HTMLElement>) => void;
}) {
  const editableRef = useRef<HTMLDivElement>(null);
  const base = boxCharStyle(box);
  const shadowless = hasShape(box);
  const value = useMemo(() => ({ text: box.text, runs: box.runs, paragraphs: box.paragraphs }), [box.text, box.runs, box.paragraphs]);

  useLayoutEffect(() => {
    const element = editableRef.current;
    if (!element) return;
    element.focus();
    const selection = window.getSelection();
    selection?.selectAllChildren(element);
    if (box.text) selection?.collapseToEnd();
    // Only the box being edited changes, never the text it starts with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.id]);

  // A press on the box's empty space keeps typing and puts the caret on the nearest line, as PowerPoint does.
  const caretFromEmptySpace = (pointerEvent: React.PointerEvent) => {
    const element = editableRef.current;
    if (!element || element.contains(pointerEvent.target as Node)) return;
    pointerEvent.preventDefault();
    pointerEvent.stopPropagation();
    const rect = element.getBoundingClientRect();
    const pointX = Math.min(Math.max(pointerEvent.clientX, rect.left + 1), rect.right - 1);
    const pointY = Math.min(Math.max(pointerEvent.clientY, rect.top + 1), rect.bottom - 1);
    const caret = document.caretRangeFromPoint?.(pointX, pointY);
    element.focus();
    if (!caret || !element.contains(caret.startContainer)) return;
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(caret);
  };

  return (
    <div
      onPointerDown={caretFromEmptySpace}
      className={cx("absolute inset-0 flex flex-col leading-[1.15] cursor-text", fontClassOfStyle(base))}
      style={{ ...boxTextCss(base, shadowless), ...shapeTextPadding(box), justifyContent: VERTICAL_ALIGNMENT[box.verticalAlign ?? "middle"] }}
    >
      <RichTextEditable
        ref={editableRef}
        data-box-editor=""
        role="textbox"
        aria-multiline="true"
        aria-label="Text box text"
        value={value}
        base={base}
        align={box.align}
        shadowless={shadowless}
        paragraphMode
        range={range}
        pendingStyle={pendingStyle}
        onChange={onChange}
        onRange={onRange}
        onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
        onKeyDown={(keyEvent) => {
          keyEvent.stopPropagation();
          if (onShortcut(keyEvent)) return;
          if (keyEvent.key === "Escape") { keyEvent.preventDefault(); onDone(); }
        }}
        onContextMenu={onMenu}
        className="outline-none whitespace-pre-wrap wrap-break-word cursor-text min-h-[1.15em]"
        style={textFlowCss(box)}
      />
    </div>
  );
}

// A picture dragged by a corner keeps its shape, as in PowerPoint; side handles still stretch it.
function keepPictureShape(origin: SlideTextBox, resized: SlideTextBox, edges: BoxEdges): SlideTextBox {
  const corner = (edges.left || edges.right) && (edges.top || edges.bottom);
  if (!corner) return resized;
  const height = round2(resized.w * (origin.h / origin.w));
  return { ...resized, h: height, y: edges.top ? round2(origin.y + origin.h - height) : origin.y };
}

// Shifts a resized turned box so its fixed side stays where it was on screen; sizes are in pixels of a slide width × height.
function keepTurnedAnchor(origin: SlideTextBox, resized: SlideTextBox, width: number, height: number): SlideTextBox {
  const turn = ((origin.rotation ?? 0) * Math.PI) / 180;
  if (!turn) return resized;
  const moveX = ((resized.x + resized.w / 2) - (origin.x + origin.w / 2)) / 100 * width;
  const moveY = ((resized.y + resized.h / 2) - (origin.y + origin.h / 2)) / 100 * height;
  const shiftX = moveX * Math.cos(turn) - moveY * Math.sin(turn) - moveX;
  const shiftY = moveX * Math.sin(turn) + moveY * Math.cos(turn) - moveY;
  return { ...resized, x: round2(resized.x + (shiftX / width) * 100), y: round2(resized.y + (shiftY / height) * 100) };
}

// The slide being edited, sized to the audience screen's shape: click a box to select it, drag to move or turn it, double-click to type.
export function SlideCanvas({ lumen, editor, showStepBadges }: { lumen: UseLumen; editor: SermonEditor; showStepBadges: boolean }) {
  const {
    section, designed, boxes, selectedBoxId, selectedBoxIds, selectedBoxes, editingBoxId, preview, timeline, animations,
    painterSourceId, transitionRun, info,
  } = editor;
  const { state, outputAspectRatio } = lumen;
  const { display } = editor;
  const lyricFamily = display.fontClassName;
  const slideRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const labels = useMemo(() => stepLabels(timeline), [timeline]);
  const transition = section?.transition ?? { type: state.transitionType, durationMs: state.transitionDurationMs };
  const transitionStyle = useSlideTransition(transition.type, transition.durationMs, false);
  const [menu, setMenu] = useState<CanvasMenu | null>(null);
  const [guides, setGuides] = useState<{ lines: GuideLine[]; gaps: GapArrow[] } | null>(null);
  const marqueeRef = useRef<Marquee | null>(null);
  const [marquee, setMarquee] = useState<GuideRect | null>(null);
  // The slide whose plain text was clicked, so its text shows selected like a box.
  const plainSelected = editor.plainSelectedFontSize !== null;
  const plainDragRef = useRef<PlainDrag | null>(null);
  // When the plain text was last pressed, to tell a double press.
  const lastPlainPressRef = useRef(0);
  // Plain lyrics' size in slide-height units, so a box made from them looks the same.
  const plainFontSize = section
    ? round2(STAGE_FONT_SIZE_RATIO * display.scale * fitForLines(section.lines) * outputAspectRatio)
    : undefined;

  // Esc puts the pen or Eraser away.
  const toolOn = !!editor.tableTool;
  const setTableTool = editor.setTableTool;
  useEffect(() => {
    if (!toolOn) return;
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.stopPropagation();
      setTableTool(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [toolOn, setTableTool]);

  // Leaving a slide or selecting another box ends typing.
  useEffect(() => {
    if (editingBoxId && !boxes.some((box) => box.id === editingBoxId)) editor.setEditingBoxId(null);
  }, [boxes, editingBoxId, editor]);

  // A box added from the ribbon or pasted takes the keyboard, so Delete and the arrow keys reach it.
  const slideFocusRun = editor.slideFocusRun;
  useEffect(() => {
    if (slideFocusRun > 0) slideRef.current?.focus({ preventScroll: true });
  }, [slideFocusRun]);

  // A table's rows grow to show their words, as when text wraps, the font grows or the table is squeezed. When even
  // the whole slide's height isn't enough, the table goes back to the last width and columns that fit.
  const updateBox = editor.updateBox;
  const previewing = !!preview;
  const fittingRef = useRef(new Map<string, Pick<SlideTextBox, "x" | "w" | "columnWidths">>());
  useLayoutEffect(() => {
    const slide = slideRef.current;
    if (!slide || previewing) return;
    const slack = 150 / Math.max(1, slide.clientHeight);
    slide.querySelectorAll<HTMLElement>("[data-box-id]").forEach((element) => {
      const box = boxes.find((candidate) => candidate.id === element.dataset.boxId);
      if (!box?.table) return;
      const needed = rowContentHeights(element, box, slide.clientHeight);
      const drag = dragRef.current;
      const keepBottom = !!drag?.edges?.top && drag.origins[0]?.id === box.id;
      const fitted = fitTableRows(box, needed, keepBottom, slack);
      const heights = trackShares(fitted.rowHeights, needed.length).map((share) => share * fitted.h);
      const fits = needed.every((height, rowIndex) => height <= heights[rowIndex] + slack);
      const lastFit = fittingRef.current.get(box.id);
      const columns = box.table[0]?.length ?? 0;
      if (fits && fitted === box) {
        fittingRef.current.set(box.id, { x: box.x, w: box.w, columnWidths: box.columnWidths });
      } else if (!fits && lastFit && (lastFit.columnWidths?.length ?? columns) === columns && (lastFit.w !== box.w || lastFit.columnWidths !== box.columnWidths)) {
        updateBox(box.id, (current) => ({ ...current, ...lastFit }));
      } else if (fitted !== box) {
        updateBox(box.id, (current) => fitTableRows(current, needed, keepBottom, slack));
      }
    });
  }, [boxes, editingBoxId, previewing, updateBox]);

  if (!section) return null;
  const look = slideLookOf(lumen, display, section);
  // A whole selected group gets one frame with handles; a box picked inside a group shows the group's outline.
  const selectedGroup = selectedGroupId(boxes, selectedBoxIds);
  const framedGroup = selectedGroup ?? (selectedBoxIds.length === 1 ? groupIdOf(boxes, selectedBoxIds[0]) : null);
  const framedMembers = framedGroup ? boxes.filter((box) => box.groupId === framedGroup) : [];
  const groupFrame = framedMembers.length > 1 ? { members: framedMembers, bounds: boundsOf(framedMembers) } : null;
  const themeTextColor = section.lookId || !display.adaptTextToTheme ? null : display.boxTextColor ?? display.textColor;
  const shownBox = (box: SlideTextBox) => (themeTextColor === null ? box : boxOnDefaultBackground(box, themeTextColor));
  const plainShown = designed ? section : shownSection(section, display);

  // Clicking a box selects it, or its whole group (Shift or Ctrl adds to the selection); dragging moves every selected box.
  // Clicking a box of a selected group picks it on its own, as in PowerPoint.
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
    const members = groupMemberIds(boxes, box.id);
    const childPicked = members.length > 1 && selectedBoxIds.length > 0 && selectedBoxIds.length < members.length
      && selectedBoxIds.every((selectedId) => members.includes(selectedId));
    const picksGroup = !edges && members.length > 1 && !childPicked;
    const movesGroup = !edges && selectedBoxIds.includes(box.id) && selectedBoxes.length > 1;
    if (!movesGroup) {
      if (picksGroup) editor.selectBoxes([...members.filter((memberId) => memberId !== box.id), box.id]);
      else editor.selectBox(box.id);
    }
    slideRef.current?.focus({ preventScroll: true });
    const origins = movesGroup ? selectedBoxes : picksGroup ? boxes.filter((other) => members.includes(other.id)) : [box];
    const groupWasSelected = movesGroup && selectedGroupId(boxes, selectedBoxIds) === groupIdOf(boxes, box.id);
    dragRef.current = {
      edges, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origins, moved: false,
      least: edges && box.table ? tableLeastSize(box, pointerEvent.currentTarget.parentElement) : undefined,
      pickOnClick: groupWasSelected ? box.id : undefined,
    };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  // How far a table can be squeezed: no column narrower than its longest word, no row shorter than a line, never forced to grow.
  const columnNeeds = (box: SlideTextBox, boxElement: Element | null) => {
    const slide = slideRef.current;
    const minimum = tableTrackMinimum(box, outputAspectRatio).column;
    const words = slide && boxElement instanceof HTMLElement ? columnContentWidths(boxElement, box, slide.clientWidth) : [];
    return trackShares(box.columnWidths, box.table?.[0]?.length ?? 0).map((_share, index) => Math.max(minimum, words[index] ?? 0));
  };
  const tableLeastSize = (box: SlideTextBox, boxElement: Element | null) => {
    const shares = trackShares(box.columnWidths, box.table?.[0]?.length ?? 0);
    const width = Math.max(...columnNeeds(box, boxElement).map((need, index) => need / shares[index]));
    return { w: Math.min(box.w, Math.ceil(width * 10) / 10), h: Math.min(box.h, tableMinSize(box, outputAspectRatio).h) };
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
    if (drag.edges && drag.origins.length > 1) {
      // A group stretches as one rectangle, each box keeping its place inside it.
      const from = boundsOf(drag.origins);
      const to = resizeBoxFrom(from, drag.edges, deltaX, deltaY);
      const met = snapBox(to, others, false);
      setGuides(met.lines.length > 0 ? { lines: met.lines, gaps: [] } : null);
      const originsById = new Map(drag.origins.map((box) => [box.id, box]));
      editor.updateBoxes(movingIds, (box) => scaleIntoBounds(originsById.get(box.id) ?? box, from, to));
      return;
    }
    if (drag.edges) {
      // Resizing only shows the lines the box meets; a turned box resizes along its own sides.
      const origin = drag.origins[0];
      const along = alongBox(pointerEvent.clientX - drag.startX, pointerEvent.clientY - drag.startY, origin.rotation ?? 0);
      const minSize = drag.least ?? (isLineShape(origin.shape) ? 0 : undefined);
      const free = resizeBoxFrom(origin, drag.edges, (along.x / rect.width) * 100, (along.y / rect.height) * 100, minSize);
      const resized = keepTurnedAnchor(origin, origin.image ? keepPictureShape(origin, free, drag.edges) : free, rect.width, rect.height);
      const met = origin.rotation ? { lines: [] } : snapBox(resized, others, false);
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
    const drag = dragRef.current;
    dragRef.current = null;
    setGuides(null);
    if (drag && !drag.moved && drag.pickOnClick) editor.selectBox(drag.pickOnClick);
  };

  // Dragging a handle of a selected group's frame resizes the whole group.
  const startGroupResize = (pointerEvent: React.PointerEvent, members: SlideTextBox[], edges: BoxEdges) => {
    pointerEvent.stopPropagation();
    if (pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    dragRef.current = { edges, startX: pointerEvent.clientX, startY: pointerEvent.clientY, origins: members, moved: false };
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
  };

  // Dragging the round handle above a box turns it around its middle; Shift keeps to 15° steps.
  const startRotate = (pointerEvent: React.PointerEvent<HTMLElement>, box: SlideTextBox) => {
    pointerEvent.stopPropagation();
    pointerEvent.preventDefault();
    const frame = pointerEvent.currentTarget.parentElement?.getBoundingClientRect();
    if (!frame) return;
    const centerX = frame.left + frame.width / 2;
    const centerY = frame.top + frame.height / 2;
    const target = pointerEvent.currentTarget;
    target.setPointerCapture(pointerEvent.pointerId);
    const onMove = (moveEvent: PointerEvent) => {
      const raw = (Math.atan2(moveEvent.clientY - centerY, moveEvent.clientX - centerX) * 180) / Math.PI + 90;
      const step = moveEvent.shiftKey ? 15 : 1;
      const degrees = ((Math.round(raw / step) * step) % 360 + 360) % 360;
      editor.updateBox(box.id, (current) => ({ ...current, rotation: degrees || undefined }));
    };
    const onEnd = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onEnd);
      target.removeEventListener("pointercancel", onEnd);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onEnd);
    target.addEventListener("pointercancel", onEnd);
  };

  // Dragging a line inside a table resizes the columns or rows on either side of it.
  const startTrackResize = (box: SlideTextBox, axis: "column" | "row", index: number, pointerEvent: React.PointerEvent<HTMLElement>) => {
    pointerEvent.stopPropagation();
    pointerEvent.preventDefault();
    const rect = slideRef.current?.getBoundingClientRect();
    if (!rect || !box.table) return;
    const count = axis === "column" ? box.table[0]?.length ?? 0 : box.table.length;
    const shares = trackShares(axis === "column" ? box.columnWidths : box.rowHeights, count);
    const size = axis === "column" ? (box.w / 100) * rect.width : (box.h / 100) * rect.height;
    // Neither side gets too small for its words: a column keeps a couple of letters, a row the lines it holds.
    const boxElement = pointerEvent.currentTarget.parentElement;
    const needs = axis === "column"
      ? columnNeeds(box, boxElement)
      : (boxElement ? rowContentHeights(boxElement, box, slideRef.current?.clientHeight ?? rect.height) : []).map((need) => Math.max(need, tableTrackMinimum(box, outputAspectRatio).row));
    const leastOf = (trackIndex: number) => (needs[trackIndex] ?? 0) / (axis === "column" ? box.w : box.h);
    const least: [number, number] = [leastOf(index), leastOf(index + 1)];
    const startX = pointerEvent.clientX;
    const startY = pointerEvent.clientY;
    const target = pointerEvent.currentTarget;
    target.setPointerCapture(pointerEvent.pointerId);
    const onMove = (moveEvent: PointerEvent) => {
      const along = alongBox(moveEvent.clientX - startX, moveEvent.clientY - startY, box.rotation ?? 0);
      const next = resizeTrack(shares, index, (axis === "column" ? along.x : along.y) / Math.max(1, size), least);
      editor.updateBox(box.id, (current) => (axis === "column" ? { ...current, columnWidths: next } : { ...current, rowHeights: next }));
    };
    const onEnd = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onEnd);
      target.removeEventListener("pointercancel", onEnd);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onEnd);
    target.addEventListener("pointercancel", onEnd);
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
    editor.selectPlainText(null);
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
    const inside = boxes
      .filter((box) => box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h)
      .map((box) => box.id);
    // A group is picked only when the rectangle covers all of it.
    const covered = inside.filter((boxId) => groupMemberIds(boxes, boxId).every((memberId) => inside.includes(memberId)));
    editor.selectBoxes([...new Set([...start.base, ...covered])]);
  };

  const endMarquee = () => {
    marqueeRef.current = null;
    setMarquee(null);
  };

  // Starts typing in a plain slide's words, turning them into a text box first.
  const editPlainText = () => {
    const designedBoxes = editor.designCurrent(plainFontSize);
    const first = designedBoxes[0];
    if (first) {
      editor.selectBox(first.id);
      editor.setEditingBoxId(first.id);
    } else {
      editor.addTextBox();
    }
  };

  // Pressing plain text selects it; a double press types, and dragging turns it into a box that moves or resizes.
  const startPlainDrag = (pointerEvent: React.PointerEvent, edges: BoxEdges | null) => {
    pointerEvent.stopPropagation();
    if (pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    editor.stopPreview();
    editor.selectBox(null);
    if (plainFontSize !== undefined) editor.selectPlainText(plainFontSize);
    slideRef.current?.focus({ preventScroll: true });
    const doublePress = !edges && pointerEvent.timeStamp - lastPlainPressRef.current < 450;
    lastPlainPressRef.current = edges ? 0 : pointerEvent.timeStamp;
    if (doublePress) { lastPlainPressRef.current = 0; editPlainText(); return; }
    plainDragRef.current = { edges, startX: pointerEvent.clientX, startY: pointerEvent.clientY };
    slideRef.current?.setPointerCapture(pointerEvent.pointerId);
  };

  const continuePlainDrag = (pointerEvent: React.PointerEvent) => {
    const pending = plainDragRef.current;
    if (!pending) return;
    if (Math.abs(pointerEvent.clientX - pending.startX) + Math.abs(pointerEvent.clientY - pending.startY) < 4) return;
    plainDragRef.current = null;
    const [first] = editor.designCurrent(plainFontSize);
    if (!first) return;
    editor.selectBox(first.id);
    dragRef.current = { edges: pending.edges, startX: pending.startX, startY: pending.startY, origins: [first], moved: false };
    continueDrag(pointerEvent);
  };

  // Opens the menu for a box, or Cut/Copy/Paste while its words are being typed.
  const openBoxMenu = (mouseEvent: React.MouseEvent, box: SlideTextBox) => {
    mouseEvent.preventDefault();
    mouseEvent.stopPropagation();
    const position = menuPositionOf(mouseEvent);
    const cellElement = editingBoxId === box.id && mouseEvent.target instanceof Element
      ? mouseEvent.target.closest("[data-cell]")?.querySelector<HTMLElement>("[data-table-cell]") : null;
    if (cellElement) {
      setMenu({ kind: "text", position, entries: textEditEntries(cellElement), tableBoxId: box.id });
      return;
    }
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
    if (shownMenu.kind === "text") {
      const tableEntries = tableMenuEntries(editor, boxes.find((box) => box.id === shownMenu.tableBoxId) ?? null);
      return tableEntries.length > 0 ? [...shownMenu.entries, "separator", ...tableEntries] : shownMenu.entries;
    }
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
    if (plainSelected && (keyEvent.key === "Enter" || keyEvent.key === "F2")) { keyEvent.preventDefault(); editPlainText(); return; }
    if (plainSelected && keyEvent.key === "Escape") { editor.selectPlainText(null); return; }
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
    } else if ((keyEvent.key === "Enter" || keyEvent.key === "F2") && selectedBoxes.length === 1 && !selectedBoxes[0].image) {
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
    <div
      className="flex-1 min-h-0 min-w-0 flex items-center justify-center p-[18px_24px]"
      style={{ containerType: "size" }}
      onPointerDown={(pointerEvent) => {
        if (pointerEvent.target !== pointerEvent.currentTarget) return;
        editor.selectBox(null);
        editor.selectPlainText(null);
        editor.setPainterSourceId(null);
      }}
    >
      <div
        ref={slideRef}
        tabIndex={0}
        role="application"
        aria-label="Slide. Click a text box to select it, drag to move it, double-click to type."
        onKeyDown={onKeyDown}
        onPointerDown={startMarquee}
        onPointerMove={(pointerEvent) => {
          if (plainDragRef.current) continuePlainDrag(pointerEvent);
          else if (dragRef.current && pointerEvent.target === slideRef.current) continueDrag(pointerEvent);
          else continueMarquee(pointerEvent);
        }}
        onPointerUp={() => { plainDragRef.current = null; endMarquee(); if (dragRef.current) endDrag(); }}
        onPointerCancel={() => { plainDragRef.current = null; endMarquee(); if (dragRef.current) endDrag(); }}
        onContextMenu={(mouseEvent) => {
          mouseEvent.preventDefault();
          editor.selectBox(null);
          slideRef.current?.focus({ preventScroll: true });
          setMenu({ kind: "background", position: menuPositionOf(mouseEvent) });
        }}
        className={cx(
          "relative overflow-hidden bg-black outline-none select-none shadow-[0_6px_28px_rgba(0,0,0,.35)] ring-1 ring-border2", lyricFamily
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
                lyricStyle={lyricStyleOn(display.lyricStyle, look)}
                fontClassName={lyricFamily}
                scale={display.scale}
                textBoxes={plainShown.textBoxes}
              />
              {!preview && (
                <div
                  role="button"
                  tabIndex={-1}
                  onPointerDown={(pointerEvent) => startPlainDrag(pointerEvent, null)}
                  onContextMenu={() => { if (plainFontSize !== undefined) editor.selectPlainText(plainFontSize); }}
                  title="Drag to move, double-click or press Enter to type"
                  aria-label="Slide text"
                  aria-pressed={plainSelected}
                  className={cx(
                    "absolute z-[2] touch-none cursor-move",
                    plainSelected ? "outline-[1.5px] outline-accent" : "outline-1 outline-dashed outline-neutral-400/45 hover:outline-neutral-400/90"
                  )}
                  style={{ left: PLAIN_TEXT_AREA.x + "%", top: PLAIN_TEXT_AREA.y + "%", width: PLAIN_TEXT_AREA.w + "%", height: PLAIN_TEXT_AREA.h + "%" }}
                >
                  {plainSelected && HANDLES.map((handle) => (
                    <span
                      key={handle.className}
                      onPointerDown={(pointerEvent) => startPlainDrag(pointerEvent, handle.edges)}
                      aria-hidden="true"
                      className={cx("absolute w-2.5 h-2.5 bg-white border border-accent rounded-full touch-none", handle.className, handle.cursor)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          {designed && preview && (
            <SlideTextBoxes key={preview.run} boxes={boxes.map(shownBox)} animations={animations} revealStep={preview.step} animate />
          )}
          {designed && !preview && boxes.map((box) => {
            const isSelected = selectedBoxIds.includes(box.id);
            const inSelectedGroup = isSelected && !!selectedGroup;
            const isEditing = box.id === editingBoxId;
            const shaped = hasShape(box) || !!box.table;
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
                onDoubleClick={(mouseEvent) => {
                  if (box.image) return;
                  // Typing starts in the table cell that was double-clicked.
                  const cell = box.table && !isEditing ? tableCellAtPoint(mouseEvent.currentTarget, mouseEvent.clientX, mouseEvent.clientY) : null;
                  if (cell) editor.setActiveCell({ boxId: box.id, ...cell });
                  editor.setEditingBoxId(box.id);
                }}
                onContextMenu={(mouseEvent) => openBoxMenu(mouseEvent, box)}
                title={painterSourceId ? "Click to give this box the same animations" : undefined}
                className={cx(
                  "absolute touch-none",
                  painterSourceId ? "cursor-copy" : isEditing ? "cursor-text" : "cursor-move",
                  inSelectedGroup ? "outline-1 outline-dashed outline-accent/70 z-10"
                    : isSelected ? "outline-[1.5px] outline-accent z-10"
                    : shaped ? "hover:outline-1 hover:outline-dashed hover:outline-neutral-400/90"
                      : "outline-1 outline-dashed outline-neutral-400/45 hover:outline-neutral-400/90"
                )}
                style={{
                  left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%",
                  transform: box.rotation ? "rotate(" + box.rotation + "deg)" : undefined,
                }}
              >
                {isLineShape(box.shape) && <span aria-hidden="true" className="absolute -inset-1.5" />}
                {isEditing && !box.table && hasShape(box) && <SlideShapeLayer box={shownBox(box)} />}
                {isEditing && box.table ? (
                  <TableEditor
                    box={shownBox(box)}
                    activeCell={editor.tableCell}
                    range={editor.tableRange}
                    onRange={(area) => editor.setCellRange(area ? { boxId: box.id, area } : null)}
                    onFocusCell={(row, column) => editor.setActiveCell({ boxId: box.id, row, column })}
                    onAddRow={() => editor.updateBox(box.id, (current) => insertTableRow(current, current.table?.length ?? 0))}
                    textSelection={editor.textSelection?.boxId === box.id ? editor.textSelection : null}
                    pendingStyle={editor.pendingStyle}
                    onText={(cell, value, range) => editor.setEditedText(box.id, cell, value, range)}
                    onTextRange={(cell, range) => editor.setTextSelection({ boxId: box.id, cell, range })}
                    onClearCells={(area) => editor.updateBox(box.id, (current) => clearTableCells(current, area))}
                    onShortcut={(keyEvent) => runBoxShortcut(editor, [box], keyEvent)}
                    onDone={() => { editor.setEditingBoxId(null); slideRef.current?.focus({ preventScroll: true }); }}
                  />
                ) : isEditing ? (
                  <BoxTextEditor
                    box={shownBox(box)}
                    range={editor.textSelection?.boxId === box.id && !editor.textSelection.cell ? editor.textSelection.range : null}
                    pendingStyle={editor.pendingStyle}
                    onChange={(value, range) => editor.setEditedText(box.id, null, value, range)}
                    onRange={(range) => editor.setTextSelection({ boxId: box.id, cell: null, range })}
                    onDone={() => { editor.setEditingBoxId(null); slideRef.current?.focus({ preventScroll: true }); }}
                    onShortcut={(keyEvent) => runBoxShortcut(editor, [box], keyEvent)}
                    onMenu={(mouseEvent) => openBoxMenu(mouseEvent, box)}
                  />
                ) : box.text || shaped || box.image ? (
                  <SlideTextBoxView box={framedBox(box, themeTextColor)} />
                ) : (
                  <div
                    className={cx("absolute inset-0 flex flex-col opacity-45 leading-[1.15]", fontClassOfStyle(boxCharStyle(box)))}
                    style={{ ...boxTextStyle(shownBox(box)), justifyContent: VERTICAL_ALIGNMENT[box.verticalAlign ?? "middle"] }}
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
                {box.table && editor.tableTool === "draw" && editor.tableBox?.id === box.id ? (
                  <TablePen box={box} slideRef={slideRef} onSplit={(change) => { editor.updateBox(box.id, change); editor.setCellRange(null); }} />
                ) : box.table && editor.tableTool === "erase" && editor.tableBox?.id === box.id ? (
                  <TableEraserLines
                    box={box}
                    onErase={(area) => { editor.updateBox(box.id, (current) => mergeTableCells(current, area)); editor.setCellRange(null); }}
                  />
                ) : box.table && (isEditing || (isSelected && selectedBoxes.length === 1)) && (
                  <TableTrackHandles box={box} onResize={(axis, index, pointerEvent) => startTrackResize(box, axis, index, pointerEvent)} />
                )}
                {isSelected && !isEditing && selectedBoxes.length === 1 && box.videoPlayback && <VideoBoxPlayer key={box.image} box={box} />}
                {isSelected && !isEditing && selectedBoxes.length === 1 && (
                  <>
                    <span aria-hidden="true" className="absolute left-1/2 -top-5 h-5 w-px bg-accent pointer-events-none" />
                    <span
                      onPointerDown={(pointerEvent) => startRotate(pointerEvent, box)}
                      title="Drag to rotate (Shift: 15° steps)"
                      aria-hidden="true"
                      className="absolute left-1/2 -top-7 -ml-1.5 w-3 h-3 rounded-full bg-white border border-accent cursor-grab touch-none"
                    />
                  </>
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
          {designed && !preview && groupFrame && (
            <div
              aria-hidden="true"
              className={cx("absolute z-[15] pointer-events-none", selectedGroup ? "outline-[1.5px] outline-accent" : "outline-1 outline-dashed outline-accent/60")}
              style={{ left: groupFrame.bounds.x + "%", top: groupFrame.bounds.y + "%", width: groupFrame.bounds.w + "%", height: groupFrame.bounds.h + "%" }}
            >
              {selectedGroup && HANDLES.map((handle) => (
                <span
                  key={handle.className}
                  onPointerDown={(pointerEvent) => startGroupResize(pointerEvent, groupFrame.members, handle.edges)}
                  onPointerMove={continueDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={cx("absolute w-2.5 h-2.5 bg-white border border-accent rounded-full touch-none pointer-events-auto", handle.className, handle.cursor)}
                />
              ))}
            </div>
          )}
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

const framedBoxes = new WeakMap<SlideTextBox, { textColor: string | null; framed: SlideTextBox }>();

// The box drawn inside its own frame, the same object until the box or the theme color changes, so unchanged boxes don't redraw.
function framedBox(box: SlideTextBox, textColor: string | null): SlideTextBox {
  const cached = framedBoxes.get(box);
  if (cached && cached.textColor === textColor) return cached.framed;
  const shown = textColor === null ? box : boxOnDefaultBackground(box, textColor);
  const framed = { ...shown, x: 0, y: 0, w: 100, h: 100, rotation: undefined };
  framedBoxes.set(box, { textColor, framed });
  return framed;
}
