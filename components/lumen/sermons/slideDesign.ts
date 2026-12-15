import type { Section, SlideTextBox, TextAnimation } from "../data";

let textBoxCounter = 0;

export function createTextBoxId(): string {
  textBoxCounter += 1;
  return "box-" + Date.now().toString(36) + textBoxCounter.toString(36);
}

// A new box in the middle of the slide.
export function newTextBox(overrides: Partial<SlideTextBox> = {}): SlideTextBox {
  return {
    id: createTextBoxId(), text: "New text", x: 10, y: 38, w: 80, h: 24,
    fontSize: 8, align: "center", color: "#ffffff", ...overrides,
  };
}

// Starts a design from a plain slide's text: one box holding every line, sized to fit and centered.
export function textBoxesFromLines(lines: string[], color = "#ffffff"): SlideTextBox[] {
  const text = lines.join("\n").trim();
  if (!text) return [newTextBox({ text: "Your text here", color })];
  const lineCount = Math.max(1, text.split("\n").length);
  const fontSize = Math.min(9, Math.max(4, Math.round(60 / lineCount)));
  const height = Math.min(80, Math.round(lineCount * fontSize * 1.25 + 6));
  return [newTextBox({ text, x: 6, y: Math.round((100 - height) / 2), w: 88, h: height, fontSize, color })];
}

// Where a new box goes: under the lowest box when it fits, otherwise near the middle.
export function nextBoxTop(boxes: SlideTextBox[], height: number): number {
  if (boxes.length === 0) return Math.round((100 - height) / 2);
  const lowestBottom = Math.max(...boxes.map((box) => box.y + box.h));
  if (lowestBottom + 2 + height <= 98) return Math.round(lowestBottom + 2);
  return Math.min(100 - height, 38 + boxes.length * 6);
}

// The words on a designed slide, top to bottom then left to right, for stage screens, search, and the phone.
export function linesFromTextBoxes(boxes: SlideTextBox[]): string[] {
  const lines = inReadingOrder(boxes)
    .flatMap((box) => withoutBlankMarks(box.text).split(/[\n\u000b]/).map((line) => line.trimEnd()))
    .filter((line) => line.replace(/\u200b/g, "").trim());
  return lines.length > 0 ? lines : [""];
}

// A stretch of a line in one color.
export type ColoredSpan = { text: string; color: string };

// The same lines as linesFromTextBoxes, each split where its color changes (the box's color, or a run's own).
export function coloredLinesFromTextBoxes(boxes: SlideTextBox[]): ColoredSpan[][] {
  const lines: ColoredSpan[][] = [];
  for (const box of inReadingOrder(boxes)) {
    const colorAt = box.text.split("").map(() => box.color);
    for (const run of box.runs ?? []) {
      if (!run.color) continue;
      for (let charIndex = run.start; charIndex < Math.min(run.end, colorAt.length); charIndex++) colorAt[charIndex] = run.color;
    }
    // Drops the [[ ]] around fill-in blanks, keeping each letter's color.
    const dropped = new Set<number>();
    for (const match of box.text.matchAll(BLANK_MARK)) {
      const start = match.index ?? 0;
      for (const offset of [0, 1, match[0].length - 2, match[0].length - 1]) dropped.add(start + offset);
    }
    let line: ColoredSpan[] = [];
    const endLine = () => {
      const lastSpan = line.at(-1);
      if (lastSpan) lastSpan.text = lastSpan.text.trimEnd();
      const kept = line.filter((span) => span.text);
      if (kept.map((span) => span.text).join("").replace(/\u200b/g, "").trim()) lines.push(kept);
      line = [];
    };
    for (let charIndex = 0; charIndex < box.text.length; charIndex++) {
      if (dropped.has(charIndex)) continue;
      const char = box.text[charIndex];
      if (char === "\n" || char === "\u000b") {
        endLine();
        continue;
      }
      const lastSpan = line.at(-1);
      if (lastSpan && lastSpan.color === colorAt[charIndex]) lastSpan.text += char;
      else line.push({ text: char, color: colorAt[charIndex] });
    }
    endLine();
  }
  return lines;
}

export const TEXT_ANIMATIONS: { id: TextAnimation; label: string }[] = [
  { id: "fade", label: "Fade in" },
  { id: "rise", label: "Rise up" },
  { id: "drop", label: "Drop in" },
  { id: "zoom", label: "Zoom in" },
  { id: "wipe", label: "Wipe" },
];

export function isTextAnimation(value: unknown): value is TextAnimation {
  return TEXT_ANIMATIONS.some((animation) => animation.id === value);
}

const BLANK_MARK = /\[\[([^[\]\n]+?)\]\]/g;

// A run of a box's text; blanks are the words written as [[word]]. start is where its first letter is in the text.
export type TextPiece = { text: string; blankIndex: number | null; start: number };

export function textPieces(text: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  let lastEnd = 0;
  let blankIndex = 0;
  for (const match of text.matchAll(BLANK_MARK)) {
    const start = match.index ?? 0;
    if (start > lastEnd) pieces.push({ text: text.slice(lastEnd, start), blankIndex: null, start: lastEnd });
    pieces.push({ text: match[1], blankIndex, start: start + 2 });
    blankIndex += 1;
    lastEnd = start + match[0].length;
  }
  if (lastEnd < text.length) pieces.push({ text: text.slice(lastEnd), blankIndex: null, start: lastEnd });
  return pieces;
}

export function withoutBlankMarks(text: string): string {
  return text.replace(BLANK_MARK, "$1");
}

export function blankCountOf(text: string): number {
  return textPieces(text).filter((piece) => piece.blankIndex !== null).length;
}

export function inReadingOrder(boxes: SlideTextBox[]): SlideTextBox[] {
  return boxes.slice().sort((boxA, boxB) => boxA.y - boxB.y || boxA.x - boxB.x);
}

// Which edges a resize handle moves.
export type BoxEdges = { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean };

const MIN_BOX_SIZE = 4;
const roundTenth = (value: number) => Math.round(value * 10) / 10;

// Resizes a box by dragging the given edges, keeping a minimum size (none for lines, its own for a table) and staying on the slide.
export function resizeBoxFrom<TBox extends Pick<SlideTextBox, "x" | "y" | "w" | "h">>(
  box: TBox, edges: BoxEdges, deltaX: number, deltaY: number, minSize: number | { w: number; h: number } = MIN_BOX_SIZE
): TBox {
  const minWidth = typeof minSize === "number" ? minSize : minSize.w;
  const minHeight = typeof minSize === "number" ? minSize : minSize.h;
  let { x, y, w, h } = box;
  if (edges.left) {
    const left = Math.min(Math.max(box.x + deltaX, 0), box.x + box.w - minWidth);
    w = box.x + box.w - left;
    x = left;
  } else if (edges.right) {
    w = Math.min(Math.max(box.w + deltaX, minWidth), 100 - box.x);
  }
  if (edges.top) {
    const top = Math.min(Math.max(box.y + deltaY, 0), box.y + box.h - minHeight);
    h = box.y + box.h - top;
    y = top;
  } else if (edges.bottom) {
    h = Math.min(Math.max(box.h + deltaY, minHeight), 100 - box.y);
  }
  return { ...box, x: roundTenth(x), y: roundTenth(y), w: roundTenth(w), h: roundTenth(h) };
}

export type SlideLayoutId = "title" | "titleContent" | "sectionHeader" | "titleOnly" | "blank";

// New-slide layouts, like PowerPoint's; empty boxes show their placeholder in the editor only.
export const SLIDE_LAYOUTS: { id: SlideLayoutId; label: string; boxes: Omit<SlideTextBox, "id" | "text" | "color">[] }[] = [
  {
    id: "title", label: "Title Slide", boxes: [
      { x: 8, y: 26, w: 84, h: 26, fontSize: 11, align: "center", bold: true, placeholder: "Click to add title" },
      { x: 14, y: 56, w: 72, h: 14, fontSize: 5.5, align: "center", placeholder: "Click to add subtitle" },
    ],
  },
  {
    id: "titleContent", label: "Title and Content", boxes: [
      { x: 6, y: 6, w: 88, h: 18, fontSize: 8, align: "left", bold: true, placeholder: "Click to add title" },
      { x: 6, y: 28, w: 88, h: 64, fontSize: 5.5, align: "left", placeholder: "Click to add text" },
    ],
  },
  {
    id: "sectionHeader", label: "Section Header", boxes: [
      { x: 8, y: 36, w: 84, h: 20, fontSize: 10, align: "left", bold: true, placeholder: "Click to add title" },
      { x: 8, y: 58, w: 84, h: 12, fontSize: 4.5, align: "left", placeholder: "Click to add text" },
    ],
  },
  {
    id: "titleOnly", label: "Title Only", boxes: [
      { x: 6, y: 6, w: 88, h: 18, fontSize: 8, align: "left", bold: true, placeholder: "Click to add title" },
    ],
  },
  { id: "blank", label: "Blank", boxes: [] },
];

const THEME_TEXT_COLORS = new Set(["#ffffff", "#1a1a1a"]);

// A box on the default sermon background: white or near-black text follows the theme's text color.
export function boxOnDefaultBackground(box: SlideTextBox, textColor: string): SlideTextBox {
  const follows = (color: string | undefined) => !!color && color !== textColor && THEME_TEXT_COLORS.has(color.toLowerCase());
  const swapText = (!box.fill || !!box.table) && follows(box.color);
  const swapOutline = !box.fill && !box.table && follows(box.outlineColor);
  if (!swapText && !swapOutline) return box;
  return { ...box, ...(swapText ? { color: textColor } : {}), ...(swapOutline ? { outlineColor: textColor } : {}) };
}

// A song slide without its own background: only its text boxes take the theme's text color.
export function boxesOnDefaultBackground(section: Section, textColor: string): Section {
  if (section.lookId || !section.textBoxes) return section;
  return { ...section, textBoxes: section.textBoxes.map((box) => boxOnDefaultBackground(box, textColor)) };
}

// How a sermon slide without its own background shows: its text follows the theme, plain text becomes boxes in light mode.
export function onDefaultBackground(section: Section, textColor: string): Section {
  if (section.lookId) return section;
  if (section.textBoxes) return { ...section, textBoxes: section.textBoxes.map((box) => boxOnDefaultBackground(box, textColor)) };
  if (textColor === "#ffffff") return section;
  return { ...section, textBoxes: designFromPlain(section, textColor).map((box, boxIndex) => ({ ...box, id: "plain-" + boxIndex })) };
}

// A new slide in the given layout, its text in the given color.
export function slideFromLayout(layoutId: SlideLayoutId, label: string, color = "#ffffff"): Section {
  const layout = SLIDE_LAYOUTS.find((candidate) => candidate.id === layoutId) ?? SLIDE_LAYOUTS[1];
  return {
    label, lines: [""],
    textBoxes: layout.boxes.map((box) => ({ ...box, id: createTextBoxId(), text: "", color })),
  };
}

// Where a plain slide's lines are drawn, in percent of the slide.
export const PLAIN_TEXT_AREA = { x: 10, y: 8, w: 80, h: 84 };

// Turns a plain slide's centered lines (and reference line) into text boxes that can be moved and styled;
// with a font size, the lines' box covers the plain text area so it looks as it did.
export function designFromPlain(section: Section, color = "#ffffff", plainFontSize?: number): SlideTextBox[] {
  const hasText = section.lines.some((line) => line.trim());
  const text = section.lines.join("\n").trim();
  const asDrawn = plainFontSize ? [newTextBox({ ...PLAIN_TEXT_AREA, text, fontSize: plainFontSize, bold: true, color })] : null;
  const boxes = hasText ? asDrawn ?? textBoxesFromLines(section.lines, color) : [];
  if (section.caption?.trim()) {
    boxes.push(newTextBox({ text: section.caption.trim(), x: 10, y: 86, w: 80, h: 8, fontSize: 3.6, color }));
  }
  return boxes;
}
