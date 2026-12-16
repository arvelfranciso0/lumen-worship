"use client";

import { deleteTableColumn, deleteTableRow, insertTableColumn, insertTableRow, mergeTableCells } from "../sermons/slideTables";
import type { SlideTextBox } from "../data";
import {
  CLIP_MIME, clipBoxes, clipSlides, copyBoxFormat, sermonClipboard, type SermonClip,
} from "../sermons/sermonClipboard";
import type { SlideLayoutId } from "../sermons/slideDesign";
import { masterOf, slideFromMaster } from "../sermons/slideMaster";
import { stepSizeInPoints } from "../sermons/richText";
import { canSplitSection } from "../song/slideSplit";
import type { MenuEntry } from "./ContextMenu";
import { presentSermon, showSermonLive } from "./ribbon/SlideShowTab";
import type { SermonEditor } from "./useSermonEditor";
import type { SlideImport } from "./useSlideImport";
import type { UseLumen } from "../useLumen";

// Where a cut, copy or paste happens: on the slide being edited, or in the slide list.
export type ClipboardPlace = "canvas" | "slides";

export const MIN_FONT_SIZE = 1;
export const MAX_FONT_SIZE = 40;

// The next font size up or down PowerPoint's list of sizes.
export const stepFontSize = (size: number, direction: 1 | -1) => stepSizeInPoints(size, direction, MIN_FONT_SIZE, MAX_FONT_SIZE);

// Adds a slide in the given layout after the selected one.
// The design new slides take: what most of this document's slides share, like PowerPoint's slide master.
export function masterOfEditor(editor: SermonEditor) {
  return masterOf(editor.slides.map((slide) => slide.section), editor.textColor, editor.display.isPage);
}

export function addSlideWithLayout(editor: SermonEditor, layoutId: SlideLayoutId) {
  editor.insertSlides([slideFromMaster(layoutId, "Slide " + (editor.slides.length + 1), masterOfEditor(editor))]);
}

// Puts a copy on the system clipboard too: through the copy event when there is one, so other apps get the words.
function putOnSystemClipboard(clip: SermonClip, data?: DataTransfer | null) {
  if (data) {
    data.setData("text/plain", clip.text);
    data.setData(CLIP_MIME, clip.id);
  } else {
    navigator.clipboard?.writeText(clip.text).catch(() => undefined);
  }
}

const idsOf = (boxes: SlideTextBox[]) => boxes.map((box) => box.id);

export function copyBoxes(editor: SermonEditor, boxes: SlideTextBox[], data?: DataTransfer | null) {
  const boxIds = idsOf(boxes);
  putOnSystemClipboard(clipBoxes(boxes, editor.animations.filter((animation) => boxIds.includes(animation.boxId))), data);
}

export function cutBoxes(editor: SermonEditor, boxes: SlideTextBox[], data?: DataTransfer | null) {
  copyBoxes(editor, boxes, data);
  editor.removeBoxes(idsOf(boxes));
}

export function copySlides(editor: SermonEditor, data?: DataTransfer | null) {
  const sections = editor.selectedSlideIndexes.map((index) => editor.slides[index].section);
  if (sections.length > 0) putOnSystemClipboard(clipSlides(sections), data);
}

// A sermon keeps at least one slide, so cutting every slide only copies them.
export function cutSlides(editor: SermonEditor, data?: DataTransfer | null) {
  copySlides(editor, data);
  if (editor.selectedSlideIndexes.length < editor.slides.length) editor.deleteSlides(editor.selectedSlideIndexes);
}

// Ctrl+Up / Ctrl+Down move the selected slides one place; with Shift, to the start or end.
export function moveSelectedSlides(editor: SermonEditor, upward: boolean, toEnd: boolean) {
  const indexes = editor.selectedSlideIndexes;
  const insertAt = toEnd
    ? (upward ? 0 : editor.slides.length)
    : (upward ? Math.min(...indexes) - 1 : Math.max(...indexes) + 2);
  editor.moveSlides(indexes, Math.max(0, Math.min(editor.slides.length, insertAt)));
}

function pasteClip(editor: SermonEditor, clip: SermonClip) {
  if (clip.kind === "slides") editor.pasteSlides(clip.sections);
  else editor.pasteBoxes(clip.boxes, clip.animations);
}

// Text copied from elsewhere becomes a text box on the slide, or a new slide when pasted in the slide list.
function pasteText(editor: SermonEditor, text: string, place: ClipboardPlace) {
  if (place === "slides") editor.insertSlides([{ label: "Slide " + (editor.slides.length + 1), lines: text.split(/\r?\n/) }]);
  else editor.addTextBox(text.replace(/\r\n/g, "\n"));
}

// Ctrl+V: Lumen's own copy, a picture or video placed on the slide, or text from another app.
export function pasteFromEvent(editor: SermonEditor, slideImport: SlideImport, data: DataTransfer, place: ClipboardPlace) {
  const { clip } = sermonClipboard();
  if (clip && data.getData(CLIP_MIME) === clip.id) { pasteClip(editor, clip); return; }
  const media = [...data.files].filter((file) => /^(image|video)\//.test(file.type));
  if (media.length > 0) {
    if (place === "slides") slideImport.importDesignedSlides(media);
    else if (media[0].type.startsWith("image/")) slideImport.insertPicture(media);
    else slideImport.insertVideo(media);
    return;
  }
  const text = data.getData("text/plain").trim();
  if (clip && (!text || text === clip.text.trim())) pasteClip(editor, clip);
  else if (text) pasteText(editor, text, place);
}

// Paste from a right-click menu, which has no paste event, so the system clipboard is read instead.
export async function pasteFromMenu(editor: SermonEditor, place: ClipboardPlace) {
  const { clip } = sermonClipboard();
  let text = "";
  try {
    text = (await navigator.clipboard.readText()).trim();
  } catch {
    text = "";
  }
  if (clip && (!text || text === clip.text.trim())) pasteClip(editor, clip);
  else if (text) pasteText(editor, text, place);
}

// Copy Formatting: the format of the selected text, or of the selected box.
export function copyFormat(editor: SermonEditor) {
  const style = editor.charFormat;
  if (!style) return;
  copyBoxFormat({ style, align: editor.paragraphFormat?.align, verticalAlign: editor.formatBox?.verticalAlign });
}

// Paste Formatting: onto the selected text, or onto the selected boxes.
export function pasteFormat(editor: SermonEditor) {
  const { format } = sermonClipboard();
  if (!format) return;
  editor.formatCharacters((shown) => ({ ...shown, ...format.style }));
  if (format.align) editor.alignText(format.align);
  if (format.verticalAlign) editor.styleSelection((box) => ({ ...box, verticalAlign: format.verticalAlign }));
}

// Grows or shrinks each part of the text to the next size in PowerPoint's list.
export function stepSelectionSize(editor: SermonEditor, direction: 1 | -1) {
  editor.formatCharacters((shown) => ({ ...shown, fontSize: stepFontSize(shown.fontSize ?? 6, direction) }));
}

// Ctrl shortcuts for the selected boxes or the text being typed, as in PowerPoint; in a table they format the cells picked
// or typed in. True when the key was one of them.
export function runBoxShortcut(editor: SermonEditor, boxes: SlideTextBox[], keyEvent: React.KeyboardEvent): boolean {
  if (!(keyEvent.ctrlKey || keyEvent.metaKey) || keyEvent.altKey || boxes.length === 0) return false;
  const key = keyEvent.key.toLowerCase();
  const boxIds = idsOf(boxes);
  const toggle = editor.toggleFormat;
  if (keyEvent.shiftKey) {
    if (keyEvent.code === "BracketRight") editor.arrangeBoxes(boxIds, "front");
    else if (keyEvent.code === "BracketLeft") editor.arrangeBoxes(boxIds, "back");
    else if (keyEvent.code === "Period" || key === ">") stepSelectionSize(editor, 1);
    else if (keyEvent.code === "Comma" || key === "<") stepSelectionSize(editor, -1);
    else if (key === "c") copyFormat(editor);
    else if (key === "v") pasteFormat(editor);
    else return false;
  } else if (key === "b") toggle("bold");
  else if (key === "i") toggle("italic");
  else if (key === "u") toggle("underline");
  else if (key === "l") editor.alignText("left");
  else if (key === "e") editor.alignText("center");
  else if (key === "r") editor.alignText("right");
  else if (key === "j") editor.alignText("justify");
  else if (keyEvent.code === "Space") editor.clearFormatting();
  else if (keyEvent.code === "BracketRight") stepSelectionSize(editor, 1);
  else if (keyEvent.code === "BracketLeft") stepSelectionSize(editor, -1);
  else return false;
  keyEvent.preventDefault();
  return true;
}

// The right-click menu of the selected text boxes on the slide.
export function boxMenuEntries(lumen: UseLumen, editor: SermonEditor, boxes: SlideTextBox[]): MenuEntry[] {
  const { format } = sermonClipboard();
  const boxIds = idsOf(boxes);
  const primary = boxes.find((box) => box.id === editor.selectedBoxId) ?? boxes[boxes.length - 1];
  const tableEntries = tableMenuEntries(editor, boxes.length === 1 ? primary : null);
  return [
    { label: "Cut", shortcut: "Ctrl+X", onSelect: () => cutBoxes(editor, boxes) },
    { label: "Copy", shortcut: "Ctrl+C", onSelect: () => copyBoxes(editor, boxes) },
    { label: "Paste", shortcut: "Ctrl+V", onSelect: () => { void pasteFromMenu(editor, "canvas"); } },
    "separator",
    {
      label: "Edit Text", shortcut: "Enter", disabled: boxes.length !== 1 || !!primary.image,
      onSelect: () => { editor.selectBox(primary.id); editor.setEditingBoxId(primary.id); },
    },
    { label: "Duplicate", shortcut: "Ctrl+D", onSelect: () => editor.duplicateBoxes(boxIds) },
    { label: "Delete", shortcut: "Del", danger: true, onSelect: () => editor.removeBoxes(boxIds) },
    "separator",
    { label: "Group", shortcut: "Ctrl+G", disabled: !editor.canGroupSelection, onSelect: editor.groupSelection },
    { label: "Ungroup", shortcut: "Ctrl+Shift+G", disabled: !editor.canUngroupSelection, onSelect: editor.ungroupSelection },
    { label: "Regroup", disabled: !editor.canRegroup, onSelect: editor.regroup },
    "separator",
    { label: "Bring to Front", shortcut: "Ctrl+Shift+]", onSelect: () => editor.arrangeBoxes(boxIds, "front") },
    { label: "Bring Forward", onSelect: () => editor.arrangeBoxes(boxIds, "forward") },
    { label: "Send Backward", onSelect: () => editor.arrangeBoxes(boxIds, "backward") },
    { label: "Send to Back", shortcut: "Ctrl+Shift+[", onSelect: () => editor.arrangeBoxes(boxIds, "back") },
    "separator",
    { label: "Copy Formatting", shortcut: "Ctrl+Shift+C", onSelect: () => copyFormat(editor) },
    { label: "Paste Formatting", shortcut: "Ctrl+Shift+V", disabled: !format, onSelect: () => pasteFormat(editor) },
    "separator",
    ...(tableEntries.length > 0 ? [...tableEntries, "separator" as const] : []),
    { label: "Font…", onSelect: () => editor.openTab("home") },
    { label: "Animate…", onSelect: () => editor.openTab("animations") },
  ];
}

// A table's own commands for its right-click menu, working on the cell last typed in (or the last cell).
export function tableMenuEntries(editor: SermonEditor, box: SlideTextBox | null): MenuEntry[] {
  if (!box?.table) return [];
  const rows = box.table.length;
  const columns = box.table[0]?.length ?? 0;
  const ownTable = editor.tableBox?.id === box.id;
  const cell = ownTable && editor.tableCell ? editor.tableCell : { row: rows - 1, column: columns - 1 };
  const range = ownTable ? editor.tableRange : null;
  const replace = (next: SlideTextBox | null) => {
    editor.setCellRange(null);
    if (next) editor.updateBox(box.id, () => next);
    else editor.removeBoxes([box.id]);
  };
  return [
    { label: "Insert Row Below", onSelect: () => replace(insertTableRow(box, cell.row + 1, cell.row)) },
    { label: "Insert Column Right", onSelect: () => replace(insertTableColumn(box, cell.column + 1, cell.column)) },
    { label: "Delete Row", disabled: rows <= 1, onSelect: () => replace(deleteTableRow(box, cell.row)) },
    { label: "Delete Column", disabled: columns <= 1, onSelect: () => replace(deleteTableColumn(box, cell.column)) },
    {
      label: "Merge Cells", disabled: !range || (range.top === range.bottom && range.left === range.right),
      onSelect: () => { if (range) replace(mergeTableCells(box, range)); },
    },
    { label: "Table Design…", onSelect: () => editor.openTab("tableDesign") },
  ];
}

// The right-click menu of a slide, in the slide list or on the slide's background.
export function slideMenuEntries(lumen: UseLumen, editor: SermonEditor, place: ClipboardPlace, slideIndex: number): MenuEntry[] {
  const targets = place === "slides" ? editor.selectedSlideIndexes : [slideIndex];
  const plural = targets.length > 1 ? "Slides" : "Slide";
  const clipboardEntries: MenuEntry[] = place === "slides"
    ? [
      { label: "Cut", shortcut: "Ctrl+X", onSelect: () => cutSlides(editor) },
      { label: "Copy", shortcut: "Ctrl+C", onSelect: () => copySlides(editor) },
    ]
    : [];
  return [
    ...clipboardEntries,
    { label: "Paste", shortcut: "Ctrl+V", onSelect: () => { void pasteFromMenu(editor, place); } },
    "separator",
    ...(place === "canvas" ? [{ label: "Insert Text Box", onSelect: () => editor.addTextBox() }] : []),
    { label: "New Slide", shortcut: "Ctrl+M", onSelect: () => addSlideWithLayout(editor, "titleContent") },
    { label: "Duplicate " + plural, shortcut: "Ctrl+D", onSelect: () => editor.duplicateSlides(targets) },
    ...(editor.display.canSplitSlides ? [{
      label: "Split Slide", disabled: targets.length !== 1 || !canSplitSection(editor.slides[slideIndex]?.section ?? { label: "", lines: [] }),
      onSelect: () => editor.splitSlide(slideIndex),
    }] : []),
    {
      label: "Delete " + plural, shortcut: place === "slides" ? "Del" : undefined, danger: true,
      disabled: targets.length >= editor.slides.length, onSelect: () => editor.deleteSlides(targets),
    },
    ...(place === "slides" ? [
      "separator" as const,
      { label: "Select All", shortcut: "Ctrl+A", onSelect: () => editor.selectAllSlides() },
      { label: "Move Up", shortcut: "Ctrl+↑", disabled: Math.min(...targets) === 0, onSelect: () => moveSelectedSlides(editor, true, false) },
      {
        label: "Move Down", shortcut: "Ctrl+↓", disabled: Math.max(...targets) >= editor.slides.length - 1,
        onSelect: () => moveSelectedSlides(editor, false, false),
      },
    ] : []),
    "separator",
    { label: "Format Background…", onSelect: () => editor.openTab("insert") },
    { label: "Transition…", onSelect: () => editor.openTab("transitions") },
    ...(editor.display.canPresent ? [
      "separator" as const,
      { label: "Show This Slide", onSelect: () => showSermonLive(lumen, editor, slideIndex) },
      { label: "Present From This Slide", shortcut: "Shift+F5", onSelect: () => presentSermon(lumen, editor, slideIndex) },
    ] : []),
  ];
}

// Cut, Copy, Paste and Select All for a text field or the box being typed in.
export function textEditEntries(element: HTMLElement): MenuEntry[] {
  const selection = window.getSelection();
  const field = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element : null;
  const savedRange = !field && selection && selection.rangeCount > 0 && element.contains(selection.anchorNode)
    ? selection.getRangeAt(0).cloneRange()
    : null;
  const hasSelection = field ? field.selectionStart !== field.selectionEnd : !!savedRange && !savedRange.collapsed;
  const restore = () => {
    element.focus({ preventScroll: true });
    if (!savedRange) return;
    const current = window.getSelection();
    current?.removeAllRanges();
    current?.addRange(savedRange);
  };
  return [
    { label: "Cut", shortcut: "Ctrl+X", disabled: !hasSelection, onSelect: () => { restore(); document.execCommand("cut"); } },
    { label: "Copy", shortcut: "Ctrl+C", disabled: !hasSelection, onSelect: () => { restore(); document.execCommand("copy"); } },
    {
      label: "Paste", shortcut: "Ctrl+V",
      onSelect: () => {
        navigator.clipboard.readText()
          .then((text) => { restore(); document.execCommand("insertText", false, text); })
          .catch(() => restore());
      },
    },
    "separator",
    {
      label: "Select All", shortcut: "Ctrl+A",
      onSelect: () => {
        element.focus({ preventScroll: true });
        if (field) field.select();
        else window.getSelection()?.selectAllChildren(element);
      },
    },
  ];
}
