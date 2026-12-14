"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type Ref } from "react";
import type { CharStyle, ParagraphFormat, TextAlign } from "../data";
import {
  charStyleOf, LINE_BREAK, listMarkers, MAX_LIST_LEVEL, normalizeParagraphs, normalizeRuns, ownStyleAt, paragraphSpan, paragraphsOf,
  lineStarts, reformatParagraphs, replaceRange, adjustForEdit, segmentsOf, type RichValue,
} from "../sermons/richText";
import { fontClassOfStyle, MARKER_CLASS, paragraphCss, runCss } from "../presentation/richTextCss";

// A selection as offsets into the text; anchor is where it started, so a backward selection keeps its direction.
export type TextRange = { anchor: number; focus: number };

export const rangeStart = (range: TextRange) => Math.min(range.anchor, range.focus);
export const rangeEnd = (range: TextRange) => Math.max(range.anchor, range.focus);

// Typing within this long of the last keystroke undoes together.
const TYPING_BURST_MS = 1000;
const HISTORY_LIMIT = 200;

// ---- Reading and placing the caret in the editable's paragraphs ----

// The editable's lines: one per paragraph element, skipping stray line breaks and empty text the browser leaves.
function lineNodes(root: HTMLElement): Node[] {
  return Array.from(root.childNodes).filter((node) => (node.nodeType === Node.ELEMENT_NODE ? node.nodeName !== "BR" : (node.textContent ?? "") !== ""));
}

// The text shown in an editable, a line per paragraph; a line break drawn inside a paragraph is a LINE_BREAK.
export function editableText(root: HTMLElement): string {
  return lineNodes(root).map((line) => (line.textContent ?? "").replace(/\n/g, LINE_BREAK)).join("\n");
}

// How many characters of the text come before a point in the editable.
export function offsetIn(root: HTMLElement, node: Node, offset: number): number {
  const lines = lineNodes(root);
  let start = 0;
  if (node === root) {
    for (const child of Array.from(root.childNodes).slice(0, offset)) {
      if (lines.includes(child)) start += (child.textContent ?? "").length + 1;
    }
    return Math.max(0, Math.min(start, editableText(root).length));
  }
  for (const line of lines) {
    if (line === node || line.contains(node)) {
      const range = document.createRange();
      range.setStart(line, 0);
      range.setEnd(node, offset);
      return start + range.toString().length;
    }
    start += (line.textContent ?? "").length + 1;
  }
  return editableText(root).length;
}

// The point in the editable at a text offset; between two runs it's the end of the first, where typing takes its style.
function pointAt(root: HTMLElement, offset: number): { node: Node; offset: number } {
  const lines = lineNodes(root);
  let start = 0;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const length = (line.textContent ?? "").length;
    if (offset <= start + length || lineIndex === lines.length - 1) {
      const local = Math.max(0, Math.min(offset - start, length));
      if (line.nodeType === Node.TEXT_NODE) return { node: line, offset: local };
      // After a line break that ends the paragraph, the caret goes before the break element that holds the empty line open.
      const last = line.lastChild;
      if (local === length && length > 0 && last?.nodeName === "BR" && (line.textContent ?? "").endsWith("\n")) {
        return { node: line, offset: line.childNodes.length - 1 };
      }
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let seen = 0;
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const textLength = (text.textContent ?? "").length;
        if (textLength > 0 && local <= seen + textLength) return { node: text, offset: local - seen };
        seen += textLength;
      }
      return { node: line, offset: 0 };
    }
    start += length + 1;
  }
  return { node: root, offset: 0 };
}

// Where the selection is in the editable, or null when it's somewhere else.
export function selectionIn(root: HTMLElement): TextRange | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.anchorNode || !selection.focusNode) return null;
  if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
  return { anchor: offsetIn(root, selection.anchorNode, selection.anchorOffset), focus: offsetIn(root, selection.focusNode, selection.focusOffset) };
}

export function selectIn(root: HTMLElement, range: TextRange) {
  const anchor = pointAt(root, range.anchor);
  const focus = pointAt(root, range.focus);
  window.getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
}

// ---- Drawing the text ----

type ShownSpan = { key: string; text: string; style: CharStyle };
// endsWithBreak: the paragraph ends in a line break, so a break element keeps the empty line after it showing.
type ShownParagraph = { key: string; marker: string; css: CSSProperties; spans: ShownSpan[]; endsWithBreak: boolean };

// The paragraphs and runs the editable should hold for a value.
function shownParagraphs(value: RichValue, base: CharStyle, align: TextAlign, paragraphMode: boolean): ShownParagraph[] {
  const formats = paragraphMode ? paragraphsOf(value) : [];
  const markers = paragraphMode ? listMarkers(formats) : [];
  const starts = lineStarts(value.text);
  return value.text.split("\n").map((line, lineIndex) => {
    const start = starts[lineIndex];
    const format: ParagraphFormat = formats[lineIndex] ?? {};
    const marker = markers[lineIndex] ?? "";
    const markerColor = { ...base, ...ownStyleAt(value.runs, start) }.color;
    const css = paragraphCss(format, { align }, markerColor);
    const spans = line ? segmentsOf(value.runs, start, start + line.length).map((segment) => ({
      key: JSON.stringify(charStyleOf(segment.style)), text: value.text.slice(segment.start, segment.end).replace(/\u000b/g, "\n"), style: segment.style,
    })) : [];
    return { key: JSON.stringify([marker, css]), marker, css, spans, endsWithBreak: line.endsWith(LINE_BREAK) };
  });
}

function applyCss(element: HTMLElement, css: CSSProperties) {
  for (const [property, value] of Object.entries(css)) {
    if (value === undefined || value === null) continue;
    if (property.startsWith("--")) element.style.setProperty(property, String(value));
    else (element.style as unknown as Record<string, string>)[property] = String(value);
  }
}

function drawParagraphs(root: HTMLElement, paragraphs: ShownParagraph[], base: CharStyle, shadowless: boolean) {
  const fragment = document.createDocumentFragment();
  for (const paragraph of paragraphs) {
    const element = document.createElement("div");
    element.dataset.paragraph = paragraph.key;
    if (paragraph.marker) {
      element.dataset.marker = paragraph.marker;
      element.className = MARKER_CLASS;
    }
    applyCss(element, paragraph.css);
    for (const shown of paragraph.spans) {
      const span = document.createElement("span");
      span.dataset.key = shown.key;
      const fontClassName = fontClassOfStyle(shown.style);
      if (fontClassName) span.className = fontClassName;
      applyCss(span, runCss(shown.style, base, shadowless));
      span.textContent = shown.text;
      element.appendChild(span);
    }
    if (paragraph.spans.length === 0 || paragraph.endsWithBreak) element.appendChild(document.createElement("br"));
    fragment.appendChild(element);
  }
  root.replaceChildren(fragment);
}

// Whether the editable already holds these paragraphs and runs, so typing the browser did itself can stay.
function holds(root: HTMLElement, paragraphs: ShownParagraph[]): boolean {
  const children = Array.from(root.childNodes);
  if (children.length !== paragraphs.length) return false;
  return paragraphs.every((paragraph, paragraphIndex) => {
    const element = children[paragraphIndex];
    if (!(element instanceof HTMLElement) || element.dataset.paragraph !== paragraph.key) return false;
    const nodes = Array.from(element.childNodes);
    if (paragraph.spans.length === 0) return nodes.length === 1 && nodes[0].nodeName === "BR";
    const endsInBreak = nodes[nodes.length - 1]?.nodeName === "BR";
    if (paragraph.endsWithBreak && !endsInBreak) return false;
    const parts = endsInBreak ? nodes.slice(0, -1) : nodes;
    return parts.length === paragraph.spans.length && parts.every((node, partIndex) => (
      node instanceof HTMLElement && node.nodeName === "SPAN" && node.children.length === 0
      && node.dataset.key === paragraph.spans[partIndex].key && node.textContent === paragraph.spans[partIndex].text
    ));
  });
}

const sameValue = (first: RichValue, second: RichValue) => {
  if (first.text !== second.text) return false;
  const lineCount = first.text.split("\n").length;
  return JSON.stringify(normalizeRuns(first.runs, first.text.length) ?? []) === JSON.stringify(normalizeRuns(second.runs, second.text.length) ?? [])
    && JSON.stringify(normalizeParagraphs(first.paragraphs, lineCount) ?? []) === JSON.stringify(normalizeParagraphs(second.paragraphs, lineCount) ?? []);
};

type HistoryEntry = { value: RichValue; range: TextRange };

export type RichTextEditableProps = Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "onSelect" | "onKeyDown" | "children"> & {
  ref?: Ref<HTMLDivElement>;
  value: RichValue;
  // The format all of the text has unless a run changes it.
  base: CharStyle;
  align: TextAlign;
  shadowless: boolean;
  // Bullets, numbering and list levels: on for text boxes, off for table cells.
  paragraphMode: boolean;
  // Where the selection goes when the value is changed from outside, as by the ribbon.
  range: TextRange | null;
  // A format picked with nothing selected, which the next typed letters take.
  pendingStyle: CharStyle | null;
  onChange: (value: RichValue, range: TextRange) => void;
  onRange: (range: TextRange) => void;
  // Runs first; calling preventDefault skips the editor's own handling of the key.
  onKeyDown?: (keyEvent: React.KeyboardEvent<HTMLDivElement>) => void;
};

// Editable text with per-letter formatting and paragraph formats, as in PowerPoint: one element per paragraph and one
// span per run. The browser types letters itself; line breaks, joining lines, pasting and undo are done here.
export function RichTextEditable({
  ref, value, base, align, shadowless, paragraphMode, range, pendingStyle, onChange, onRange, onKeyDown, ...elementProps
}: RichTextEditableProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  // The value the paragraphs show, and the drawing settings they were made with.
  const shownRef = useRef<RichValue | null>(null);
  const drawnWithRef = useRef("");
  const composingRef = useRef(false);
  const undoRef = useRef<HistoryEntry[]>([]);
  const redoRef = useRef<HistoryEntry[]>([]);
  const lastTypingRef = useRef(0);
  // A selection to put back when the editable gets the focus again, after being redrawn while a ribbon field had it.
  const unplacedRef = useRef<TextRange | null>(null);
  const latest = useRef({ value, base, align, shadowless, paragraphMode, range, pendingStyle, onChange, onRange });
  useLayoutEffect(() => {
    latest.current = { value, base, align, shadowless, paragraphMode, range, pendingStyle, onChange, onRange };
  });

  const setRoot = (element: HTMLDivElement | null) => {
    rootRef.current = element;
    if (typeof ref === "function") ref(element);
    else if (ref) ref.current = element;
  };

  const draw = (root: HTMLElement, shown: RichValue) => {
    const { base: drawBase, align: drawAlign, shadowless: drawShadowless, paragraphMode: drawParagraphMode } = latest.current;
    drawParagraphs(root, shownParagraphs(shown, drawBase, drawAlign, drawParagraphMode), drawBase, drawShadowless);
  };

  // Redraws when the value or how it's drawn changes from outside, putting the selection where the editor says.
  const drawnWith = JSON.stringify([base, align, shadowless, paragraphMode]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || composingRef.current) return;
    const shown = shownRef.current;
    const valueChanged = !shown || !sameValue(shown, value);
    if (!valueChanged && drawnWithRef.current === drawnWith) return;
    const keptRange = selectionIn(root);
    if (shown && valueChanged) {
      undoRef.current = [...undoRef.current, { value: shown, range: keptRange ?? range ?? { anchor: 0, focus: 0 } }].slice(-HISTORY_LIMIT);
      redoRef.current = [];
      lastTypingRef.current = 0;
    }
    shownRef.current = value;
    drawnWithRef.current = drawnWith;
    draw(root, value);
    const target = valueChanged ? range ?? keptRange : keptRange ?? range;
    if (target && document.activeElement === root) selectIn(root, clampRange(target, value.text.length));
    else unplacedRef.current = target;
  }, [value, drawnWith, range]);

  // Tells the editor where the selection is whenever it moves inside the editable.
  useEffect(() => {
    let last = "";
    const report = () => {
      const root = rootRef.current;
      if (!root || composingRef.current) return;
      const current = selectionIn(root);
      if (!current) return;
      const key = current.anchor + ":" + current.focus;
      if (key === last) return;
      last = key;
      latest.current.onRange(current);
    };
    document.addEventListener("selectionchange", report);
    return () => document.removeEventListener("selectionchange", report);
  }, []);

  // Records an edit's value and tells the editor, redrawing only when the browser's own typing doesn't match it.
  const commit = (next: RichValue, nextRange: TextRange, kind: "typing" | "edit") => {
    const root = rootRef.current;
    const shown = shownRef.current ?? latest.current.value;
    if (!root) return;
    const now = Date.now();
    if (!sameValue(shown, next) && (kind === "edit" || now - lastTypingRef.current > TYPING_BURST_MS)) {
      undoRef.current = [...undoRef.current, { value: shown, range: latest.current.range ?? nextRange }].slice(-HISTORY_LIMIT);
      redoRef.current = [];
    }
    lastTypingRef.current = kind === "typing" ? now : 0;
    shownRef.current = next;
    const paragraphs = shownParagraphs(next, latest.current.base, latest.current.align, latest.current.paragraphMode);
    if (kind === "edit" || !holds(root, paragraphs)) {
      drawParagraphs(root, paragraphs, latest.current.base, latest.current.shadowless);
      selectIn(root, nextRange);
    }
    latest.current.onChange(next, nextRange);
  };

  // Reads what the browser typed and keeps the formatting in step with it.
  const syncFromDom = () => {
    const root = rootRef.current;
    if (!root || composingRef.current) return;
    const shown = shownRef.current ?? latest.current.value;
    const text = editableText(root);
    const caret = selectionIn(root) ?? { anchor: text.length, focus: text.length };
    const pending = latest.current.pendingStyle;
    const next = adjustForEdit(shown, text, pending, rangeEnd(caret));
    commit(next, caret, "typing");
  };

  // Replaces the selection with text (or deletes it), as one undo step.
  const replaceSelection = (text: string, selection: TextRange) => {
    const shown = shownRef.current ?? latest.current.value;
    const start = rangeStart(selection);
    const end = rangeEnd(selection);
    const pending = start === end ? latest.current.pendingStyle : null;
    const next = replaceRange(shown, start, end, text, pending);
    const caret = start + text.length;
    commit(next, { anchor: caret, focus: caret }, "edit");
  };

  const restore = (from: HistoryEntry[], to: HistoryEntry[]) => {
    const entry = from.pop();
    const root = rootRef.current;
    if (!entry || !root) return;
    to.push({ value: shownRef.current ?? latest.current.value, range: selectionIn(root) ?? entry.range });
    shownRef.current = entry.value;
    lastTypingRef.current = 0;
    draw(root, entry.value);
    const caret = clampRange(entry.range, entry.value.text.length);
    selectIn(root, caret);
    latest.current.onChange(entry.value, caret);
  };

  // Changes the list level of the lines the selection touches.
  const shiftLevel = (selection: TextRange, direction: 1 | -1) => {
    const shown = shownRef.current ?? latest.current.value;
    const { first, last } = paragraphSpan(shown.text, rangeStart(selection), rangeEnd(selection));
    const paragraphs = reformatParagraphs(shown, first, last, (format) => ({
      ...format, level: Math.max(0, Math.min(MAX_LIST_LEVEL, (format.level ?? 0) + direction)),
    }));
    commit({ ...shown, paragraphs }, selection, "edit");
  };

  const handleKeyDown = (keyEvent: React.KeyboardEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    // Shortcuts act on the selection as it is now, which the browser reports a moment later.
    const now = root ? selectionIn(root) : null;
    if (now) onRange(now);
    // Moving the caret ends a run of typing, so undo takes back only what was typed since.
    if (/^(Arrow|Home|End|Page)/.test(keyEvent.key)) lastTypingRef.current = 0;
    onKeyDown?.(keyEvent);
    if (keyEvent.defaultPrevented || !root || composingRef.current || keyEvent.nativeEvent.isComposing) return;
    const selection = selectionIn(root);
    if (!selection) return;
    const shown = shownRef.current ?? value;
    const start = rangeStart(selection);
    const end = rangeEnd(selection);
    const collapsed = start === end;
    const ctrl = keyEvent.ctrlKey || keyEvent.metaKey;
    const key = keyEvent.key.toLowerCase();
    const starts = lineStarts(shown.text);
    const lineIndex = paragraphSpan(shown.text, start, start).first;
    const format = paragraphsOf(shown)[lineIndex] ?? {};

    if (ctrl && !keyEvent.altKey && (key === "z" || key === "y")) {
      keyEvent.preventDefault();
      if (key === "y" || keyEvent.shiftKey) restore(redoRef.current, undoRef.current);
      else restore(undoRef.current, redoRef.current);
      return;
    }
    if (keyEvent.key === "Enter") {
      keyEvent.preventDefault();
      const lineIsEmpty = collapsed && shown.text.split("\n")[lineIndex] === "";
      if (paragraphMode && lineIsEmpty && format.bullet) {
        commit({ ...shown, paragraphs: reformatParagraphs(shown, lineIndex, lineIndex, withoutBullet) }, selection, "edit");
        return;
      }
      replaceSelection(keyEvent.shiftKey && paragraphMode ? LINE_BREAK : "\n", selection);
      return;
    }
    if (keyEvent.key === "Tab" && paragraphMode && !ctrl && !keyEvent.altKey) {
      keyEvent.preventDefault();
      const atLineStart = collapsed && starts[lineIndex] === start;
      if (keyEvent.shiftKey || !collapsed || atLineStart || format.bullet) shiftLevel(selection, keyEvent.shiftKey ? -1 : 1);
      else replaceSelection("\t", selection);
      return;
    }
    if (keyEvent.key === "Backspace" || keyEvent.key === "Delete") {
      if (!collapsed) {
        keyEvent.preventDefault();
        replaceSelection("", selection);
        return;
      }
      if (keyEvent.key === "Backspace" && start === starts[lineIndex]) {
        keyEvent.preventDefault();
        if (paragraphMode && format.bullet) {
          commit({ ...shown, paragraphs: reformatParagraphs(shown, lineIndex, lineIndex, (current) => ({ ...withoutBullet(current), level: current.level })) }, selection, "edit");
        } else if (paragraphMode && (format.level ?? 0) > 0) {
          shiftLevel(selection, -1);
        } else if (start > 0) {
          replaceSelection("", { anchor: start - 1, focus: start });
        }
        return;
      }
      const lineEnd = (starts[lineIndex + 1] ?? shown.text.length + 1) - 1;
      if (keyEvent.key === "Delete" && start === lineEnd) {
        keyEvent.preventDefault();
        if (start < shown.text.length) replaceSelection("", { anchor: start, focus: start + 1 });
      }
    }
  };

  // Typing over a selection, spelling fixes and anything else that would cross paragraphs is done here, not by the browser.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onBeforeInput = (inputEvent: InputEvent) => {
      if (inputEvent.isComposing || composingRef.current) return;
      const type = inputEvent.inputType;
      if (type.startsWith("format") || type === "historyUndo" || type === "historyRedo" || type === "insertFromDrop" || type === "deleteByDrag") {
        inputEvent.preventDefault();
        return;
      }
      const selection = selectionIn(root);
      if (!selection) return;
      const targets = inputEvent.getTargetRanges();
      const target = targets[0];
      const targetRange = target && root.contains(target.startContainer) && root.contains(target.endContainer)
        ? { anchor: offsetIn(root, target.startContainer, target.startOffset), focus: offsetIn(root, target.endContainer, target.endOffset) }
        : selection;
      const typed = inputEvent.data ?? inputEvent.dataTransfer?.getData("text/plain") ?? "";
      if (type === "insertParagraph" || type === "insertLineBreak") {
        inputEvent.preventDefault();
        replaceSelection("\n", selection);
        return;
      }
      if (type === "insertText" || type === "insertReplacementText") {
        const crosses = rangeStart(targetRange) !== rangeEnd(targetRange) || rangeStart(selection) !== rangeEnd(selection) || /[\r\n]/.test(typed);
        if (type === "insertReplacementText" || crosses) {
          inputEvent.preventDefault();
          replaceSelection(typed.replace(/\r\n?/g, "\n"), type === "insertReplacementText" ? targetRange : selection);
        }
        return;
      }
      if (type.startsWith("delete")) {
        const shown = shownRef.current ?? latest.current.value;
        const from = rangeStart(targetRange);
        const to = rangeEnd(targetRange);
        if (shown.text.slice(from, to).includes("\n")) {
          inputEvent.preventDefault();
          replaceSelection("", targetRange);
        }
      }
    };
    root.addEventListener("beforeinput", onBeforeInput);
    return () => root.removeEventListener("beforeinput", onBeforeInput);
    // replaceSelection reads everything it needs from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      {...elementProps}
      ref={setRoot}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      onKeyDown={handleKeyDown}
      onPointerDown={(pointerEvent) => {
        lastTypingRef.current = 0;
        elementProps.onPointerDown?.(pointerEvent);
      }}
      onFocus={(focusEvent) => {
        elementProps.onFocus?.(focusEvent);
        lastTypingRef.current = 0;
        const root = rootRef.current;
        const unplaced = unplacedRef.current;
        unplacedRef.current = null;
        if (root && unplaced) selectIn(root, clampRange(unplaced, (shownRef.current ?? value).text.length));
      }}
      onInput={() => syncFromDom()}
      onCompositionStart={() => { composingRef.current = true; }}
      onCompositionEnd={() => { composingRef.current = false; syncFromDom(); }}
      onPaste={(clipboardEvent) => {
        elementProps.onPaste?.(clipboardEvent);
        const root = rootRef.current;
        const selection = root && selectionIn(root);
        if (clipboardEvent.defaultPrevented || !selection) return;
        clipboardEvent.preventDefault();
        replaceSelection(clipboardEvent.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"), selection);
      }}
      onCut={(clipboardEvent) => {
        const root = rootRef.current;
        const selection = root && selectionIn(root);
        if (!selection || rangeStart(selection) === rangeEnd(selection)) return;
        clipboardEvent.preventDefault();
        const shown = shownRef.current ?? value;
        clipboardEvent.clipboardData.setData("text/plain", shown.text.slice(rangeStart(selection), rangeEnd(selection)));
        replaceSelection("", selection);
      }}
      onCopy={(clipboardEvent) => {
        const root = rootRef.current;
        const selection = root && selectionIn(root);
        if (!selection || rangeStart(selection) === rangeEnd(selection)) return;
        clipboardEvent.preventDefault();
        const shown = shownRef.current ?? value;
        clipboardEvent.clipboardData.setData("text/plain", shown.text.slice(rangeStart(selection), rangeEnd(selection)));
      }}
      onDragStart={(dragEvent) => dragEvent.preventDefault()}
      onDrop={(dragEvent) => dragEvent.preventDefault()}
    />
  );
}

const withoutBullet = (format: ParagraphFormat): ParagraphFormat => {
  const next = { ...format };
  delete next.bullet;
  delete next.level;
  return next;
};

const clampRange = (range: TextRange, length: number): TextRange => ({
  anchor: Math.max(0, Math.min(length, range.anchor)), focus: Math.max(0, Math.min(length, range.focus)),
});
