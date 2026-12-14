import type { BulletStyle, LyricFontId, Section, SlideTextBox } from "../data";
import { newTextBox } from "./slideDesign.ts";
import { tableText } from "./slideShapes.ts";
import { colorSchemeById, isLightColor } from "./themeColors.ts";
import {
  accentBar, bulleted, circleAt, eyebrow, KJV_NOTE, labelRuns, rule, shapeBox, slide, subtitleOf, textBox, verseSize,
  type Palette, type SermonDetails,
} from "./templateParts.ts";

// A palette with a panel color for the kit's blocks, the text colors that read on the panel and the accent, and
// an accent for the panel (its text color when the panel is the accent).
export type KitPalette = Palette & { panel: string; panelText: string; panelAccent: string; onAccent: string };

const contrastOn = (color: string) => (isLightColor(color) ? "#16181d" : "#ffffff");

// A kit palette on a background; `panel` is the scheme's dark 2 ("card"), its accent ("accent") or a color.
export function kitPalette(lookId: string, schemeId: string, accentIndex: number, fonts: [LyricFontId, LyricFontId], onLight: boolean, panel: "card" | "accent" | string = "card"): KitPalette {
  const scheme = colorSchemeById(schemeId);
  const accent = scheme.accents[accentIndex];
  const panelColor = panel === "card" ? scheme.dark2 : panel === "accent" ? accent : panel;
  return {
    lookId, colorScheme: scheme.id, heading: fonts[0], body: fonts[1],
    text: onLight ? "#1f2430" : "#ffffff", soft: onLight ? "#4b5260" : "#d0d5de",
    accent, card: scheme.dark2, panel: panelColor, panelText: contrastOn(panelColor), onAccent: contrastOn(accent),
    panelAccent: panelColor === accent ? contrastOn(panelColor) : accent,
  };
}

// What goes on each slide of a template, before a kit lays it out.
export type SlideSpec =
  | { kind: "title"; kicker: string }
  | { kind: "statement"; label: string; kicker: string; text: string; placeholder: string; note?: string }
  | { kind: "scripture"; label: string; reference: string; verse: string; note?: string }
  | { kind: "points"; count: number }
  | { kind: "list"; label: string; kicker: string; heading: string; items: string[]; placeholder: string; bullet: BulletStyle; note?: string }
  | { kind: "cards"; label: string; heading: string; cards: [string, string][]; note?: string }
  | { kind: "table"; label: string; heading: string; rows: string[][]; note?: string };

export const titleSpec = (kicker: string): SlideSpec => ({ kind: "title", kicker });
export const statementSpec = (label: string, kicker: string, text: string, placeholder = "", note?: string): SlideSpec =>
  ({ kind: "statement", label, kicker, text, placeholder, note });
// A verse slide; a verse given here is KJV sample text, an empty one is left for the preacher.
export const scriptureSpec = (label: string, reference: string, verse: string, note?: string): SlideSpec =>
  ({ kind: "scripture", label, reference, verse, note: note ?? (verse ? KJV_NOTE : undefined) });
export const pointsSpec = (count: number): SlideSpec => ({ kind: "points", count });
export const listSpec = (label: string, kicker: string, heading: string, items: string[], placeholder = "", bullet: BulletStyle = "disc", note?: string): SlideSpec =>
  ({ kind: "list", label, kicker, heading, items, placeholder, bullet, note });
export const cardsSpec = (label: string, heading: string, cards: [string, string][], note?: string): SlideSpec => ({ kind: "cards", label, heading, cards, note });
export const tableSpec = (label: string, heading: string, header: string[], rows = 3, note?: string): SlideSpec =>
  ({ kind: "table", label, heading, rows: [header, ...Array.from({ length: rows }, () => header.map(() => ""))], note });

type Area = { x: number; y: number; w: number; h: number };

// How a kit draws each kind of slide.
export type Kit = {
  title: (palette: KitPalette, details: SermonDetails, kicker: string) => SlideTextBox[];
  statement: (palette: KitPalette, kicker: string, text: string, placeholder: string) => SlideTextBox[];
  scripture: (palette: KitPalette, reference: string, verse: string) => SlideTextBox[];
  point: (palette: KitPalette, number: number) => SlideTextBox[];
  list: (palette: KitPalette, kicker: string, heading: string, items: string[], placeholder: string, bullet: BulletStyle) => SlideTextBox[];
  cards: (palette: KitPalette, heading: string, cards: [string, string][]) => SlideTextBox[];
  table: (palette: KitPalette, heading: string, rows: string[][]) => SlideTextBox[];
};

const VERSE_PLACEHOLDER = "Paste the verse here (Insert → Bible Verses)";
const REFERENCE_PLACEHOLDER = "Book 1:1";
const SUBTITLE_PLACEHOLDER = "Preacher · date";

// A statement's size: large for a short line, smaller as it grows.
function statementSize(text: string, scale = 1): number {
  const lineCount = text.split(/[\n\u000b]/).length;
  const size = lineCount > 2 || text.length > 90 ? 4.6 : text.length > 40 ? 6 : 7.5;
  return Math.round(size * scale * 10) / 10;
}

const titleText = (palette: KitPalette, details: SermonDetails, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { text: details.title, ...area, fontSize: 8, bold: true, font: palette.heading, placeholder: "Sermon title", ...extra });
const subtitleText = (palette: KitPalette, details: SermonDetails, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { text: subtitleOf(details), ...area, fontSize: 3.4, color: palette.soft, placeholder: SUBTITLE_PLACEHOLDER, ...extra });
const verseText = (palette: KitPalette, verse: string, area: Area, size: number, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { text: verse, ...area, fontSize: verseSize(verse, size), italic: true, font: palette.heading, placeholder: VERSE_PLACEHOLDER, ...extra });
const referenceText = (palette: KitPalette, reference: string, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { text: reference, ...area, fontSize: 3.6, bold: true, spacing: 2, color: palette.accent, placeholder: REFERENCE_PLACEHOLDER, ...extra });
const pointHeading = (palette: KitPalette, number: number, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { ...area, fontSize: 6.5, bold: true, font: palette.heading, verticalAlign: "top", placeholder: "Main point " + number, ...extra });
const pointBody = (palette: KitPalette, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { ...area, fontSize: 4, color: palette.soft, verticalAlign: "top", paragraphs: bulleted(1), placeholder: "Scripture, a story or an example", ...extra });
const statementText = (palette: KitPalette, text: string, placeholder: string, area: Area, extra: Partial<SlideTextBox> = {}) =>
  textBox(palette, { text, ...area, fontSize: statementSize(text), bold: true, font: palette.heading, placeholder, ...extra });

function listText(palette: KitPalette, items: string[], placeholder: string, bullet: BulletStyle, area: Area, extra: Partial<SlideTextBox> = {}): SlideTextBox {
  return textBox(palette, {
    text: items.join("\n"), runs: labelRuns(items), ...area, fontSize: items.length > 5 ? 3.8 : 4.3, verticalAlign: "top",
    paragraphs: bulleted(Math.max(1, items.length), bullet).map((format) => ({ ...format, lineSpacing: 1.3 })), placeholder, ...extra,
  });
}

function tableBox(palette: KitPalette, rows: string[][], area: Omit<Area, "h">, look: "light" | "medium" = "medium"): SlideTextBox {
  return newTextBox({
    text: tableText(rows), table: rows, ...area, h: Math.min(60, rows.length * 11), fontSize: 3.5, align: "left", color: palette.text, font: palette.body,
    fill: palette.accent, tableLook: look, outlineColor: "#ffffff", tableBorders: "all",
  });
}

// Places `count` cards side by side across the area.
function cardSlots(count: number, left: number, right: number, gap = 3): { x: number; w: number }[] {
  const width = (right - left - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_unused, index) => ({ x: Math.round((left + index * (width + gap)) * 100) / 100, w: Math.round(width * 100) / 100 }));
}

// A card: its shape, a title and a space to write in.
function cardBoxes(palette: KitPalette, card: [string, string], area: Area, options: { shape?: "rect" | "roundRect" | "parallelogram"; fill?: string; outline?: boolean; text?: string; titleColor?: string; effect?: "shadow" }): SlideTextBox[] {
  const [title, placeholder] = card;
  const inset = options.shape === "parallelogram" ? area.w * 0.18 : 2;
  return [
    shapeBox(palette, options.shape ?? "roundRect", {
      ...area, fill: options.fill, ...(options.outline ? { outlineColor: palette.accent, outlineWidth: 1 } : {}), ...(options.effect ? { effect: options.effect } : {}),
    }),
    textBox(palette, { text: title.toUpperCase(), x: area.x + inset, y: area.y + 4, w: area.w - inset * 2, h: 9, fontSize: 3.2, bold: true, spacing: 2, align: "center", color: options.titleColor ?? palette.accent }),
    textBox(palette, { x: area.x + inset, y: area.y + 14, w: area.w - inset * 2, h: area.h - 18, fontSize: 3.6, align: "center", verticalAlign: "top", color: options.text ?? palette.text, placeholder }),
  ];
}

// ---- Split: a block of color down the left side with the title or heading in it ----

const split: Kit = {
  title: (palette, details, kicker) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 42, h: 100, fill: palette.panel }),
    shapeBox(palette, "ellipse", { ...circleAt(71, 50, 34), outlineColor: palette.accent, outlineWidth: 2 }),
    shapeBox(palette, "ellipse", { ...circleAt(86, 24, 7), fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 26, w: 32, h: 6, color: palette.panelText }),
    titleText(palette, details, { x: 6, y: 33, w: 33, h: 34 }, { fontSize: 7.5, color: palette.panelText, verticalAlign: "top" }),
    shapeBox(palette, "rect", { x: 6, y: 69, w: 6, h: 0.8, fill: palette.panelAccent }),
    subtitleText(palette, details, { x: 6, y: 72, w: 33, h: 10 }, { color: palette.panelText }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 10, h: 100, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 10, y: 0, w: 1.2, h: 100, fill: palette.panelAccent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 17, y: 24, w: 76, h: 6 }),
    statementText(palette, text, placeholder, { x: 17, y: 31, w: 76, h: 44 }, { verticalAlign: "top" }),
  ],
  scripture: (palette, reference, verse) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 36, h: 100, fill: palette.panel }),
    textBox(palette, { text: "“", x: 4, y: 12, w: 28, h: 32, fontSize: 22, bold: true, font: palette.heading, color: palette.panelAccent }),
    referenceText(palette, reference, { x: 4, y: 56, w: 28, h: 18 }, { fontSize: 4.4, color: palette.panelText }),
    verseText(palette, verse, { x: 42, y: 14, w: 52, h: 72 }, 4.8),
  ],
  point: (palette, number) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 26, h: 100, fill: palette.panel }),
    textBox(palette, { text: String(number), x: 0, y: 28, w: 26, h: 44, fontSize: 24, bold: true, align: "center", font: palette.heading, color: palette.panelText }),
    eyebrow(palette, "POINT " + number, { x: 32, y: 20, w: 60, h: 6 }),
    pointHeading(palette, number, { x: 32, y: 27, w: 62, h: 20 }),
    pointBody(palette, { x: 32, y: 50, w: 62, h: 38 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 36, h: 100, fill: palette.panel }),
    eyebrow(palette, kicker.toUpperCase(), { x: 5, y: 30, w: 28, h: 6, color: palette.panelAccent }),
    textBox(palette, { text: heading, x: 5, y: 37, w: 28, h: 34, fontSize: 6, bold: true, font: palette.heading, color: palette.panelText, verticalAlign: "top" }),
    listText(palette, items, placeholder, bullet, { x: 42, y: 14, w: 52, h: 74 }),
  ],
  cards: (palette, heading, cards) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 3, h: 100, fill: palette.panel }),
    textBox(palette, { text: heading, x: 8, y: 7, w: 84, h: 13, fontSize: 6.5, bold: true, font: palette.heading }),
    accentBar(palette, { x: 8, y: 21, w: 8, h: 0.8 }),
    ...cardSlots(cards.length, 8, 94).flatMap((slot, cardIndex) =>
      cardBoxes(palette, cards[cardIndex], { ...slot, y: 28, h: 60 }, { shape: "rect", fill: palette.panel, text: palette.panelText, titleColor: palette.panelAccent })),
  ],
  table: (palette, heading, rows) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 3, h: 100, fill: palette.panel }),
    textBox(palette, { text: heading, x: 8, y: 8, w: 84, h: 13, fontSize: 6.5, bold: true, font: palette.heading }),
    accentBar(palette, { x: 8, y: 22, w: 8, h: 0.8 }),
    tableBox(palette, rows, { x: 8, y: 28, w: 86 }),
  ],
};

// ---- Frame: a double border with diamonds, everything centered ----

function frameBoxes(palette: KitPalette): SlideTextBox[] {
  return [
    shapeBox(palette, "rect", { x: 3, y: 5, w: 94, h: 90, outlineColor: palette.accent, outlineWidth: 1.5 }),
    shapeBox(palette, "rect", { x: 4.5, y: 7.7, w: 91, h: 84.6, outlineColor: palette.accent, outlineWidth: 0.5 }),
    shapeBox(palette, "diamond", { ...circleAt(50, 5, 3), fill: palette.accent }),
    shapeBox(palette, "diamond", { ...circleAt(50, 95, 3), fill: palette.accent }),
  ];
}

// Two short lines with a small diamond between them.
const ornament = (palette: KitPalette, y: number): SlideTextBox[] => [
  rule(palette, { x: 30, y, w: 16, h: 0 }),
  shapeBox(palette, "diamond", { ...circleAt(50, y, 2), fill: palette.accent }),
  rule(palette, { x: 54, y, w: 16, h: 0 }),
];

const frame: Kit = {
  title: (palette, details, kicker) => [
    ...frameBoxes(palette),
    eyebrow(palette, kicker.toUpperCase(), { x: 15, y: 24, w: 70, h: 6, align: "center" }),
    titleText(palette, details, { x: 12, y: 31, w: 76, h: 28 }, { fontSize: 9, align: "center" }),
    ...ornament(palette, 63),
    subtitleText(palette, details, { x: 15, y: 67, w: 70, h: 8 }, { align: "center" }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    ...frameBoxes(palette),
    eyebrow(palette, kicker.toUpperCase(), { x: 15, y: 24, w: 70, h: 6, align: "center" }),
    statementText(palette, text, placeholder, { x: 12, y: 31, w: 76, h: 38 }, { align: "center" }),
    ...ornament(palette, 74),
  ],
  scripture: (palette, reference, verse) => [
    ...frameBoxes(palette),
    textBox(palette, { text: "“", x: 40, y: 9, w: 20, h: 20, fontSize: 14, bold: true, align: "center", font: palette.heading, color: palette.accent }),
    verseText(palette, verse, { x: 12, y: 27, w: 76, h: 45 }, 5, { align: "center" }),
    ...ornament(palette, 76),
    referenceText(palette, reference, { x: 20, y: 79, w: 60, h: 8 }, { align: "center" }),
  ],
  point: (palette, number) => [
    ...frameBoxes(palette),
    shapeBox(palette, "diamond", { ...circleAt(50, 22, 10), fill: palette.accent, text: String(number), fontSize: 5.5, bold: true, font: palette.heading, color: palette.onAccent }),
    pointHeading(palette, number, { x: 12, y: 36, w: 76, h: 16 }, { align: "center" }),
    pointBody(palette, { x: 16, y: 55, w: 68, h: 32 }, { align: "center", paragraphs: undefined }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    ...frameBoxes(palette),
    eyebrow(palette, kicker.toUpperCase(), { x: 15, y: 13, w: 70, h: 6, align: "center" }),
    textBox(palette, { text: heading, x: 12, y: 19, w: 76, h: 13, fontSize: 6.5, bold: true, align: "center", font: palette.heading }),
    ...ornament(palette, 35),
    listText(palette, items, placeholder, bullet, { x: 18, y: 40, w: 64, h: 48 }),
  ],
  cards: (palette, heading, cards) => [
    ...frameBoxes(palette),
    textBox(palette, { text: heading, x: 12, y: 13, w: 76, h: 13, fontSize: 6.5, bold: true, align: "center", font: palette.heading }),
    ...cardSlots(cards.length, 10, 90).flatMap((slot, cardIndex) => cardBoxes(palette, cards[cardIndex], { ...slot, y: 31, h: 55 }, { shape: "rect", outline: true })),
  ],
  table: (palette, heading, rows) => [
    ...frameBoxes(palette),
    textBox(palette, { text: heading, x: 12, y: 13, w: 76, h: 12, fontSize: 6.5, bold: true, align: "center", font: palette.heading }),
    tableBox(palette, rows, { x: 10, y: 30, w: 80 }),
  ],
};

// ---- Band: a wide stripe of color across the slide ----

const band: Kit = {
  title: (palette, details, kicker) => [
    eyebrow(palette, kicker.toUpperCase(), { x: 8, y: 22, w: 84, h: 6, align: "center" }),
    shapeBox(palette, "rect", { x: 0, y: 31, w: 100, h: 30, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 61, w: 100, h: 1, fill: palette.accent }),
    titleText(palette, details, { x: 6, y: 32, w: 88, h: 28 }, { fontSize: 8.5, align: "center", color: palette.panelText }),
    subtitleText(palette, details, { x: 10, y: 67, w: 80, h: 8 }, { align: "center" }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    eyebrow(palette, kicker.toUpperCase(), { x: 8, y: 21, w: 84, h: 6, align: "center" }),
    shapeBox(palette, "rect", { x: 0, y: 30, w: 100, h: 36, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 66, w: 100, h: 1, fill: palette.accent }),
    statementText(palette, text, placeholder, { x: 6, y: 31, w: 88, h: 34 }, { align: "center", color: palette.panelText }),
  ],
  scripture: (palette, reference, verse) => [
    verseText(palette, verse, { x: 10, y: 10, w: 80, h: 58 }, 5, { align: "center" }),
    shapeBox(palette, "roundRect", { x: 30, y: 73, w: 40, h: 11, fill: palette.panel }),
    referenceText(palette, reference, { x: 30, y: 73, w: 40, h: 11 }, { align: "center", color: palette.panelText }),
  ],
  point: (palette, number) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 100, h: 32, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 32, w: 100, h: 1, fill: palette.accent }),
    eyebrow(palette, "POINT " + number, { x: 6, y: 6, w: 88, h: 6, color: palette.panelAccent }),
    pointHeading(palette, number, { x: 6, y: 12, w: 88, h: 18 }, { color: palette.panelText, verticalAlign: "middle" }),
    pointBody(palette, { x: 6, y: 40, w: 88, h: 48 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 100, h: 27, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 27, w: 100, h: 1, fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 5, w: 88, h: 6, color: palette.panelAccent }),
    textBox(palette, { text: heading, x: 6, y: 11, w: 88, h: 14, fontSize: 6.5, bold: true, font: palette.heading, color: palette.panelText }),
    listText(palette, items, placeholder, bullet, { x: 6, y: 34, w: 88, h: 58 }),
  ],
  cards: (palette, heading, cards) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 100, h: 22, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 22, w: 100, h: 1, fill: palette.accent }),
    textBox(palette, { text: heading, x: 6, y: 4, w: 88, h: 14, fontSize: 6.5, bold: true, font: palette.heading, color: palette.panelText, align: "center" }),
    ...cardSlots(cards.length, 6, 94).flatMap((slot, cardIndex) => cardBoxes(palette, cards[cardIndex], { ...slot, y: 30, h: 60 }, { shape: "roundRect", outline: true })),
  ],
  table: (palette, heading, rows) => [
    shapeBox(palette, "rect", { x: 0, y: 0, w: 100, h: 22, fill: palette.panel }),
    shapeBox(palette, "rect", { x: 0, y: 22, w: 100, h: 1, fill: palette.accent }),
    textBox(palette, { text: heading, x: 6, y: 4, w: 88, h: 14, fontSize: 6.5, bold: true, font: palette.heading, color: palette.panelText }),
    tableBox(palette, rows, { x: 6, y: 30, w: 88 }),
  ],
};

// ---- Circle: big round shapes beside the text, numbers in circles ----

const circle: Kit = {
  title: (palette, details, kicker) => [
    shapeBox(palette, "ellipse", { ...circleAt(76, 50, 46), outlineColor: palette.accent, outlineWidth: 1 }),
    shapeBox(palette, "ellipse", { ...circleAt(76, 50, 38), fill: palette.panel }),
    shapeBox(palette, "ellipse", { ...circleAt(57, 20, 6), fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 26, w: 46, h: 6 }),
    titleText(palette, details, { x: 6, y: 33, w: 47, h: 34 }, { verticalAlign: "top" }),
    accentBar(palette, { x: 6, y: 69, w: 8, h: 0.8 }),
    subtitleText(palette, details, { x: 6, y: 73, w: 47, h: 8 }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    shapeBox(palette, "ellipse", { ...circleAt(50, 50, 52), outlineColor: palette.accent, outlineWidth: 1 }),
    shapeBox(palette, "ellipse", { ...circleAt(50, 6, 2.4), fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 26, y: 27, w: 48, h: 6, align: "center" }),
    statementText(palette, text, placeholder, { x: 25, y: 34, w: 50, h: 34 }, { align: "center", fontSize: Math.min(6.5, statementSize(text)) }),
  ],
  scripture: (palette, reference, verse) => [
    shapeBox(palette, "ellipse", { ...circleAt(19, 50, 26), fill: palette.panel }),
    textBox(palette, { text: "“", x: 6, y: 30, w: 26, h: 34, fontSize: 18, bold: true, align: "center", font: palette.heading, color: palette.accent }),
    verseText(palette, verse, { x: 38, y: 16, w: 56, h: 58 }, 4.8),
    referenceText(palette, reference, { x: 38, y: 76, w: 56, h: 8 }),
  ],
  point: (palette, number) => [
    shapeBox(palette, "ellipse", { ...circleAt(16, 32, 20), outlineColor: palette.accent, outlineWidth: 1 }),
    shapeBox(palette, "ellipse", { ...circleAt(16, 32, 15), fill: palette.accent, text: String(number), fontSize: 9, bold: true, font: palette.heading, color: palette.onAccent }),
    eyebrow(palette, "POINT " + number, { x: 31, y: 18, w: 62, h: 6 }),
    pointHeading(palette, number, { x: 31, y: 25, w: 63, h: 20 }),
    pointBody(palette, { x: 31, y: 48, w: 63, h: 40 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    shapeBox(palette, "ellipse", { ...circleAt(83, 58, 30), outlineColor: palette.accent, outlineWidth: 1 }),
    shapeBox(palette, "ellipse", { ...circleAt(83, 58, 23), fill: palette.panel }),
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 9, w: 60, h: 6 }),
    textBox(palette, { text: heading, x: 6, y: 15, w: 60, h: 14, fontSize: 6.5, bold: true, font: palette.heading }),
    listText(palette, items, placeholder, bullet, { x: 6, y: 32, w: 60, h: 60 }),
  ],
  cards: (palette, heading, cards) => {
    const slots = cardSlots(cards.length, 6, 94, 4);
    const size = Math.min(22, slots[0].w - 2);
    return [
      textBox(palette, { text: heading, x: 8, y: 6, w: 84, h: 13, fontSize: 6.5, bold: true, align: "center", font: palette.heading }),
      ...slots.flatMap((slot, cardIndex) => {
        const centerX = slot.x + slot.w / 2;
        const [title, placeholder] = cards[cardIndex];
        return [
          shapeBox(palette, "ellipse", { ...circleAt(centerX, 42, size), fill: palette.panel, text: title.toUpperCase(), fontSize: 3, bold: true, spacing: 1, color: palette.panelText }),
          textBox(palette, { x: slot.x, y: 65, w: slot.w, h: 26, fontSize: 3.6, align: "center", verticalAlign: "top", placeholder }),
        ];
      }),
    ];
  },
  table: (palette, heading, rows) => [
    shapeBox(palette, "ellipse", { ...circleAt(89, 15, 10), fill: palette.accent }),
    shapeBox(palette, "ellipse", { ...circleAt(80, 11, 4), fill: palette.panel }),
    textBox(palette, { text: heading, x: 6, y: 8, w: 66, h: 13, fontSize: 6.5, bold: true, font: palette.heading }),
    tableBox(palette, rows, { x: 6, y: 30, w: 88 }),
  ],
};

// ---- Bold: oversized type, slanted blocks and giant numbers ----

const bold: Kit = {
  title: (palette, details, kicker) => [
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 13, w: 88, h: 6 }),
    titleText(palette, details, { x: 6, y: 20, w: 88, h: 42 }, { fontSize: 12, verticalAlign: "top" }),
    shapeBox(palette, "parallelogram", { x: 0, y: 66, w: 62, h: 15, fill: palette.panel }),
    shapeBox(palette, "parallelogram", { x: 60, y: 66, w: 10, h: 15, fill: palette.accent }),
    subtitleText(palette, details, { x: 6, y: 68, w: 46, h: 11 }, { color: palette.panelText }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    shapeBox(palette, "rect", { x: 6, y: 26, w: 1.6, h: 48, fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { x: 11, y: 26, w: 80, h: 6 }),
    statementText(palette, text, placeholder, { x: 11, y: 33, w: 83, h: 41 }, { fontSize: statementSize(text, 1.15), verticalAlign: "top" }),
  ],
  scripture: (palette, reference, verse) => [
    referenceText(palette, reference, { x: 6, y: 9, w: 88, h: 14 }, { fontSize: 7, spacing: 1, font: palette.heading }),
    shapeBox(palette, "parallelogram", { x: 6, y: 25, w: 16, h: 2.4, fill: palette.accent }),
    verseText(palette, verse, { x: 6, y: 31, w: 88, h: 60 }, 4.8, { italic: false, verticalAlign: "top", font: palette.body }),
  ],
  point: (palette, number) => [
    textBox(palette, { text: String(number), x: 2, y: 8, w: 28, h: 84, fontSize: 36, bold: true, align: "center", font: palette.heading, color: palette.accent }),
    eyebrow(palette, "POINT " + number, { x: 32, y: 24, w: 62, h: 6 }),
    pointHeading(palette, number, { x: 32, y: 31, w: 62, h: 24 }, { fontSize: 7 }),
    pointBody(palette, { x: 32, y: 58, w: 62, h: 32 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    eyebrow(palette, kicker.toUpperCase(), { x: 6, y: 7, w: 88, h: 6 }),
    textBox(palette, { text: heading, x: 6, y: 13, w: 88, h: 15, fontSize: 8, bold: true, font: palette.heading }),
    shapeBox(palette, "parallelogram", { x: 6, y: 29, w: 20, h: 2.4, fill: palette.accent }),
    listText(palette, items, placeholder, bullet === "disc" ? "arrow" : bullet, { x: 6, y: 36, w: 88, h: 58 }),
  ],
  cards: (palette, heading, cards) => [
    textBox(palette, { text: heading, x: 6, y: 6, w: 88, h: 15, fontSize: 8, bold: true, font: palette.heading }),
    shapeBox(palette, "parallelogram", { x: 6, y: 22, w: 20, h: 2.4, fill: palette.accent }),
    ...cardSlots(cards.length, 4, 96, 1).flatMap((slot, cardIndex) =>
      cardBoxes(palette, cards[cardIndex], { ...slot, y: 31, h: 58 }, { shape: "parallelogram", fill: cardIndex % 2 === 0 ? palette.panel : palette.accent, text: cardIndex % 2 === 0 ? palette.panelText : palette.onAccent, titleColor: cardIndex % 2 === 0 ? palette.accent : palette.onAccent })),
  ],
  table: (palette, heading, rows) => [
    textBox(palette, { text: heading, x: 6, y: 6, w: 88, h: 15, fontSize: 8, bold: true, font: palette.heading }),
    shapeBox(palette, "parallelogram", { x: 6, y: 22, w: 20, h: 2.4, fill: palette.accent }),
    tableBox(palette, rows, { x: 6, y: 30, w: 88 }),
  ],
};

// ---- Card: the words on a raised card in the middle of the background ----

const raisedCard = (palette: KitPalette, area: Area = { x: 7, y: 9, w: 86, h: 82 }) =>
  shapeBox(palette, "roundRect", { ...area, fill: palette.panel, effect: "shadow" });

const card: Kit = {
  title: (palette, details, kicker) => [
    raisedCard(palette),
    shapeBox(palette, "ellipse", { ...circleAt(15, 22, 5), fill: palette.accent }),
    shapeBox(palette, "ellipse", { ...circleAt(20, 22, 2.4), fill: palette.accent }),
    eyebrow(palette, kicker.toUpperCase(), { color: palette.panelAccent, x: 12, y: 31, w: 76, h: 6 }),
    titleText(palette, details, { x: 12, y: 38, w: 76, h: 25 }, { color: palette.panelText, verticalAlign: "top" }),
    accentBar(palette, { x: 12, y: 66, w: 8, h: 0.8 }),
    subtitleText(palette, details, { x: 12, y: 70, w: 76, h: 8 }, { color: palette.panelText }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    raisedCard(palette),
    eyebrow(palette, kicker.toUpperCase(), { color: palette.panelAccent, x: 12, y: 26, w: 76, h: 6, align: "center" }),
    statementText(palette, text, placeholder, { x: 12, y: 33, w: 76, h: 38 }, { align: "center", color: palette.panelText }),
  ],
  scripture: (palette, reference, verse) => [
    raisedCard(palette),
    textBox(palette, { text: "“", x: 10, y: 11, w: 12, h: 20, fontSize: 14, bold: true, font: palette.heading, color: palette.accent }),
    verseText(palette, verse, { x: 14, y: 24, w: 72, h: 46 }, 4.8, { align: "center", color: palette.panelText }),
    referenceText(palette, reference, { x: 14, y: 74, w: 72, h: 8 }, { align: "center", color: palette.panelAccent }),
  ],
  point: (palette, number) => [
    raisedCard(palette),
    shapeBox(palette, "roundRect", { x: 12, y: 16, w: 13, h: 12, fill: palette.accent, text: String(number).padStart(2, "0"), fontSize: 4.6, bold: true, color: palette.onAccent }),
    pointHeading(palette, number, { x: 12, y: 32, w: 76, h: 20 }, { color: palette.panelText }),
    pointBody(palette, { x: 12, y: 54, w: 76, h: 32 }, { color: palette.panelText }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    raisedCard(palette),
    eyebrow(palette, kicker.toUpperCase(), { color: palette.panelAccent, x: 12, y: 15, w: 76, h: 6 }),
    textBox(palette, { text: heading, x: 12, y: 21, w: 76, h: 13, fontSize: 6, bold: true, font: palette.heading, color: palette.panelText }),
    listText(palette, items, placeholder, bullet, { x: 12, y: 37, w: 76, h: 50 }, { color: palette.panelText }),
  ],
  cards: (palette, heading, cards) => [
    textBox(palette, { text: heading, x: 8, y: 6, w: 84, h: 14, fontSize: 6.5, bold: true, align: "center", font: palette.heading }),
    ...cardSlots(cards.length, 6, 94).flatMap((slot, cardIndex) =>
      cardBoxes(palette, cards[cardIndex], { ...slot, y: 26, h: 64 }, { shape: "roundRect", fill: palette.panel, text: palette.panelText, effect: "shadow" })),
  ],
  table: (palette, heading, rows) => [
    raisedCard(palette),
    textBox(palette, { text: heading, x: 12, y: 14, w: 76, h: 12, fontSize: 6, bold: true, font: palette.heading, color: palette.panelText }),
    tableBox(palette, rows, { x: 12, y: 30, w: 76 }),
  ],
};

// ---- Minimal: a thin rule, plenty of space, everything left-aligned ----

const minimal: Kit = {
  title: (palette, details, kicker) => [
    rule(palette, { x: 6, y: 22, w: 0, h: 56, outlineWidth: 2 }),
    eyebrow(palette, kicker.toUpperCase(), { x: 9, y: 24, w: 80, h: 6 }),
    titleText(palette, details, { x: 9, y: 31, w: 82, h: 32 }, { fontSize: 9, bold: false, verticalAlign: "top" }),
    subtitleText(palette, details, { x: 9, y: 68, w: 80, h: 8 }),
    shapeBox(palette, "rect", { ...circleAt(91, 88, 2), fill: palette.accent }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    rule(palette, { x: 6, y: 28, w: 0, h: 44, outlineWidth: 2 }),
    eyebrow(palette, kicker.toUpperCase(), { x: 9, y: 28, w: 80, h: 6 }),
    statementText(palette, text, placeholder, { x: 9, y: 35, w: 82, h: 37 }, { bold: false, verticalAlign: "top" }),
  ],
  scripture: (palette, reference, verse) => [
    referenceText(palette, reference, { x: 9, y: 14, w: 80, h: 8 }),
    rule(palette, { x: 9, y: 24, w: 10, h: 0, outlineWidth: 2 }),
    verseText(palette, verse, { x: 9, y: 29, w: 82, h: 60 }, 5.2, { italic: false, verticalAlign: "top" }),
  ],
  point: (palette, number) => [
    textBox(palette, { text: String(number).padStart(2, "0") + " /", x: 9, y: 14, w: 30, h: 10, fontSize: 5, bold: true, color: palette.accent, font: palette.heading }),
    rule(palette, { x: 9, y: 27, w: 82, h: 0, outlineWidth: 0.75 }),
    pointHeading(palette, number, { x: 9, y: 31, w: 82, h: 20 }, { fontSize: 7, bold: false }),
    pointBody(palette, { x: 9, y: 54, w: 82, h: 34 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    eyebrow(palette, kicker.toUpperCase(), { x: 9, y: 11, w: 80, h: 6 }),
    textBox(palette, { text: heading, x: 9, y: 17, w: 82, h: 14, fontSize: 7, font: palette.heading }),
    rule(palette, { x: 9, y: 33, w: 82, h: 0, outlineWidth: 0.75 }),
    listText(palette, items, placeholder, bullet === "disc" ? "number" : bullet, { x: 9, y: 37, w: 82, h: 56 }),
  ],
  cards: (palette, heading, cards) => {
    const slots = cardSlots(cards.length, 9, 91, 4);
    return [
      textBox(palette, { text: heading, x: 9, y: 9, w: 82, h: 13, fontSize: 6.5, font: palette.heading }),
      rule(palette, { x: 9, y: 24, w: 82, h: 0, outlineWidth: 0.75 }),
      ...slots.flatMap((slot, cardIndex) => [
        ...(cardIndex > 0 ? [rule(palette, { x: slot.x - 2, y: 32, w: 0, h: 52 })] : []),
        textBox(palette, { text: cards[cardIndex][0].toUpperCase(), x: slot.x, y: 32, w: slot.w, h: 8, fontSize: 3.2, bold: true, spacing: 2, color: palette.accent }),
        textBox(palette, { x: slot.x, y: 42, w: slot.w, h: 44, fontSize: 3.8, verticalAlign: "top", placeholder: cards[cardIndex][1] }),
      ]),
    ];
  },
  table: (palette, heading, rows) => [
    textBox(palette, { text: heading, x: 9, y: 9, w: 82, h: 13, fontSize: 6.5, font: palette.heading }),
    rule(palette, { x: 9, y: 24, w: 82, h: 0, outlineWidth: 0.75 }),
    tableBox(palette, rows, { x: 9, y: 29, w: 82 }, "light"),
  ],
};

// ---- Corner: triangles of color in opposite corners ----

const topLeftTriangle = (palette: KitPalette, w: number, h: number, fill: string) => shapeBox(palette, "rightTriangle", { x: 0, y: 0, w, h, fill, flipV: true });
const bottomRightTriangle = (palette: KitPalette, w: number, h: number, fill: string) => shapeBox(palette, "rightTriangle", { x: 100 - w, y: 100 - h, w, h, fill, flipH: true });

const corner: Kit = {
  title: (palette, details, kicker) => [
    topLeftTriangle(palette, 26, 46, palette.panel),
    bottomRightTriangle(palette, 32, 52, palette.accent),
    bottomRightTriangle(palette, 20, 34, palette.panel),
    eyebrow(palette, kicker.toUpperCase(), { x: 10, y: 32, w: 60, h: 6 }),
    titleText(palette, details, { x: 10, y: 39, w: 62, h: 28 }, { fontSize: 8.5, verticalAlign: "top" }),
    accentBar(palette, { x: 10, y: 69, w: 8, h: 0.8 }),
    subtitleText(palette, details, { x: 10, y: 73, w: 56, h: 8 }),
  ],
  statement: (palette, kicker, text, placeholder) => [
    topLeftTriangle(palette, 16, 28, palette.accent),
    bottomRightTriangle(palette, 16, 28, palette.panel),
    eyebrow(palette, kicker.toUpperCase(), { x: 12, y: 26, w: 76, h: 6, align: "center" }),
    statementText(palette, text, placeholder, { x: 12, y: 33, w: 76, h: 37 }, { align: "center" }),
  ],
  scripture: (palette, reference, verse) => [
    bottomRightTriangle(palette, 38, 60, palette.panel),
    bottomRightTriangle(palette, 16, 26, palette.accent),
    textBox(palette, { text: "“", x: 4, y: 6, w: 14, h: 22, fontSize: 16, bold: true, font: palette.heading, color: palette.accent }),
    verseText(palette, verse, { x: 8, y: 18, w: 62, h: 54 }, 4.8),
    referenceText(palette, reference, { x: 8, y: 76, w: 50, h: 8 }),
  ],
  point: (palette, number) => [
    topLeftTriangle(palette, 24, 42, palette.accent),
    textBox(palette, { text: String(number), x: 1, y: 2, w: 11, h: 16, fontSize: 8, bold: true, align: "center", font: palette.heading, color: palette.onAccent }),
    bottomRightTriangle(palette, 12, 22, palette.panel),
    eyebrow(palette, "POINT " + number, { x: 26, y: 18, w: 66, h: 6 }),
    pointHeading(palette, number, { x: 26, y: 25, w: 66, h: 20 }),
    pointBody(palette, { x: 26, y: 48, w: 62, h: 38 }),
  ],
  list: (palette, kicker, heading, items, placeholder, bullet) => [
    topLeftTriangle(palette, 10, 18, palette.accent),
    bottomRightTriangle(palette, 22, 38, palette.panel),
    eyebrow(palette, kicker.toUpperCase(), { x: 14, y: 9, w: 70, h: 6 }),
    textBox(palette, { text: heading, x: 14, y: 15, w: 70, h: 14, fontSize: 6.5, bold: true, font: palette.heading }),
    listText(palette, items, placeholder, bullet === "disc" ? "check" : bullet, { x: 14, y: 32, w: 62, h: 60 }),
  ],
  cards: (palette, heading, cards) => [
    topLeftTriangle(palette, 10, 18, palette.accent),
    textBox(palette, { text: heading, x: 14, y: 7, w: 72, h: 14, fontSize: 6.5, bold: true, font: palette.heading }),
    ...cardSlots(cards.length, 8, 92).flatMap((slot, cardIndex) => [
      ...cardBoxes(palette, cards[cardIndex], { ...slot, y: 27, h: 62 }, { shape: "rect", fill: palette.panel, text: palette.panelText, titleColor: palette.panelAccent }),
      shapeBox(palette, "rightTriangle", { x: slot.x, y: 27, w: 5, h: 9, fill: palette.accent, flipV: true }),
    ]),
  ],
  table: (palette, heading, rows) => [
    topLeftTriangle(palette, 10, 18, palette.accent),
    textBox(palette, { text: heading, x: 14, y: 7, w: 72, h: 14, fontSize: 6.5, bold: true, font: palette.heading }),
    tableBox(palette, rows, { x: 8, y: 28, w: 84 }),
  ],
};

export const KITS = { split, frame, band, circle, bold, card, minimal, corner };
export type KitId = keyof typeof KITS;

// A template's slides: each spec drawn by the kit in the palette.
export function kitSlides(kitId: KitId, palette: KitPalette, specs: SlideSpec[], details: SermonDetails): Section[] {
  const kit = KITS[kitId];
  return specs.flatMap((spec): Section[] => {
    switch (spec.kind) {
      case "title": return [slide(palette, "Title", kit.title(palette, details, spec.kicker))];
      case "statement": return [slide(palette, spec.label, kit.statement(palette, spec.kicker, spec.text, spec.placeholder), spec.note)];
      case "scripture": return [slide(palette, spec.label, kit.scripture(palette, spec.reference, spec.verse), spec.note)];
      case "points": return Array.from({ length: spec.count }, (_unused, index) => slide(palette, "Point " + (index + 1), kit.point(palette, index + 1)));
      case "list": return [slide(palette, spec.label, kit.list(palette, spec.kicker, spec.heading, spec.items, spec.placeholder, spec.bullet), spec.note)];
      case "cards": return [slide(palette, spec.label, kit.cards(palette, spec.heading, spec.cards), spec.note)];
      case "table": return [slide(palette, spec.label, kit.table(palette, spec.heading, spec.rows), spec.note)];
    }
  });
}
