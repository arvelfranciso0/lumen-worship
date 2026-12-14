import type { LyricFontId, ParagraphFormat, Section, Sermon, SlideShape, SlideTextBox, TextRun } from "../data";
import { formatSermonDate } from "./sermons.ts";
import { linesFromTextBoxes, newTextBox } from "./slideDesign.ts";
import { colorSchemeById } from "./themeColors.ts";

export type SermonDetails = Pick<Sermon, "title" | "preacher" | "date" | "series">;

export const SERMON_TEMPLATE_LABELS = ["Sunday Service", "Bible Study", "Youth", "Special Services", "Seasonal", "Church Life"];

export type SermonTemplate = {
  id: string;
  name: string;
  // The group it's shown under on the New page, one of SERMON_TEMPLATE_LABELS.
  label: string;
  description: string;
  build: (details: SermonDetails) => Section[];
};

// A template's colors and fonts, chosen to sit on its background; accent and card come from its color scheme.
export type Palette = {
  lookId: string;
  colorScheme: string;
  heading: LyricFontId;
  body: LyricFontId;
  text: string;
  accent: string;
  soft: string;
  card: string;
};

export type BoxSpec = Partial<SlideTextBox> & Pick<SlideTextBox, "x" | "y" | "w" | "h">;

export const KJV_NOTE = "Sample text is from the KJV; swap in your translation from Insert → Bible Verses.";

// A palette whose accent is one of the scheme's accents and whose cards are its dark 2, so Design → Colors recolors them.
export function palette(lookId: string, schemeId: string, accentIndex: number, fonts: Pick<Palette, "heading" | "body">, text: string, soft: string): Palette {
  const scheme = colorSchemeById(schemeId);
  return { lookId, colorScheme: scheme.id, ...fonts, text, soft, accent: scheme.accents[accentIndex], card: scheme.dark2 };
}

export const textBox = (palette: Palette, spec: BoxSpec): SlideTextBox =>
  newTextBox({ text: "", fontSize: 4.5, align: "left", color: palette.text, font: palette.body, ...spec });

export const shapeBox = (palette: Palette, shape: SlideShape, spec: BoxSpec): SlideTextBox =>
  newTextBox({ text: "", shape, fontSize: 4, align: "center", color: palette.text, font: palette.body, ...spec });

export const accentBar = (palette: Palette, spec: BoxSpec): SlideTextBox => shapeBox(palette, "rect", { fill: palette.accent, ...spec });

// A straight line from (x, y) across w and down h, in the accent color unless told otherwise.
export const rule = (palette: Palette, spec: BoxSpec): SlideTextBox =>
  shapeBox(palette, "line", { outlineColor: palette.accent, outlineWidth: 1, ...spec });

export const eyebrow = (palette: Palette, text: string, spec: BoxSpec): SlideTextBox =>
  textBox(palette, { text, fontSize: 2.8, bold: true, spacing: 4, color: palette.accent, ...spec });

// The box of a circle centered on (centerX, centerY) on a 16:9 slide.
export function circleAt(centerX: number, centerY: number, width: number): Pick<SlideTextBox, "x" | "y" | "w" | "h"> {
  const height = (width * 16) / 9;
  return { x: centerX - width / 2, y: centerY - height / 2, w: width, h: height };
}

export const bulleted = (count: number, bullet: ParagraphFormat["bullet"] = "disc"): ParagraphFormat[] =>
  Array.from({ length: count }, () => ({ bullet }));

export function slide(palette: Palette, label: string, boxes: SlideTextBox[], note?: string): Section {
  return { label, lines: linesFromTextBoxes(boxes), lookId: palette.lookId, colorScheme: palette.colorScheme, textBoxes: boxes, ...(note ? { note } : {}) };
}

export const subtitleOf = (details: SermonDetails) => [details.preacher, formatSermonDate(details.date)].filter(Boolean).join("  ·  ");

// Bold "Label:" at the start of each item that has one.
export function labelRuns(items: string[]): TextRun[] | undefined {
  const runs: TextRun[] = [];
  let offset = 0;
  for (const item of items) {
    const colon = item.indexOf(":");
    if (colon > 0) runs.push({ start: offset, end: offset + colon + 1, bold: true });
    offset += item.length + 1;
  }
  return runs.length > 0 ? runs : undefined;
}

// A verse's size: smaller as it grows, so long passages still fit their box.
export const verseSize = (verse: string, size: number) => (verse.length > 200 ? size * 0.85 : size);
