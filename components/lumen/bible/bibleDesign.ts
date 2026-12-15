import { bookAbbreviation, LYRIC_FONTS, type HighlightRange, type LyricFontId, type LyricStyle, type TextAlign } from "../data";
import type { Slide } from "../lumenState";
import { CASE_CHANGES, changeCase, type CaseChange } from "../sermons/richText";
import { STAGE_LINE_HEIGHT, type SlideTextLayout } from "../presentation/stage";

export type BibleReferencePlace = "bottom" | "top" | "off";

// How every Bible verse looks on screen; the background is picked separately (`bibleLookId`).
export type BibleDesign = {
  font: LyricFontId;
  lyricStyle: LyricStyle;
  // The largest size; longer verses shrink to fit the screen.
  scale: number;
  align: TextAlign;
  lineHeight: number;
  // Change Case applied to the verse text; "none" shows it as the translation writes it.
  textCase: CaseChange | "none";
  reference: BibleReferencePlace;
  referenceScale: number;
  // "short" is the caption's usual label (GEN in English); "full" is the book's name in its translation.
  bookNames: "short" | "full";
  showTranslation: boolean;
  verseNumbers: boolean;
};

export const DEFAULT_BIBLE_DESIGN: BibleDesign = {
  font: "sans",
  lyricStyle: { bold: false, italic: false, outlineWidth: 0 },
  scale: 1,
  align: "center",
  lineHeight: STAGE_LINE_HEIGHT,
  textCase: "none",
  reference: "bottom",
  referenceScale: 1,
  bookNames: "short",
  showTranslation: true,
  verseNumbers: false,
};

export const BIBLE_SCALE_RANGE = { min: 0.5, max: 2 };
export const BIBLE_LINE_HEIGHT_RANGE = { min: 0.9, max: 2 };
export const BIBLE_REFERENCE_SCALE_RANGE = { min: 0.5, max: 2.5 };

const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value);
const numberIn = (value: unknown, range: { min: number; max: number }, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(range.max, Math.max(range.min, value)) : fallback;
const oneOf = <Choice extends string>(value: unknown, choices: readonly Choice[], fallback: Choice): Choice =>
  choices.includes(value as Choice) ? (value as Choice) : fallback;

// A saved design, with anything missing or broken put back to Lumen's.
export function cleanBibleDesign(value: unknown): BibleDesign {
  const saved = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof BibleDesign, unknown>>;
  const savedStyle = (saved.lyricStyle && typeof saved.lyricStyle === "object" ? saved.lyricStyle : {}) as Partial<Record<keyof LyricStyle, unknown>>;
  const defaults = DEFAULT_BIBLE_DESIGN;
  return {
    font: LYRIC_FONTS.some((font) => font.id === saved.font) ? (saved.font as LyricFontId) : defaults.font,
    lyricStyle: {
      bold: savedStyle.bold === true,
      italic: savedStyle.italic === true,
      ...(isColor(savedStyle.color) ? { color: savedStyle.color } : {}),
      ...(isColor(savedStyle.outlineColor) ? { outlineColor: savedStyle.outlineColor } : {}),
      outlineWidth: numberIn(savedStyle.outlineWidth, { min: 0, max: 12 }, 0),
    },
    scale: numberIn(saved.scale, BIBLE_SCALE_RANGE, defaults.scale),
    align: oneOf(saved.align, ["left", "center", "right", "justify"] as const, defaults.align),
    lineHeight: numberIn(saved.lineHeight, BIBLE_LINE_HEIGHT_RANGE, defaults.lineHeight),
    textCase: oneOf(saved.textCase, ["none", ...CASE_CHANGES.map((choice) => choice.id)], defaults.textCase),
    reference: oneOf(saved.reference, ["bottom", "top", "off"] as const, defaults.reference),
    referenceScale: numberIn(saved.referenceScale, BIBLE_REFERENCE_SCALE_RANGE, defaults.referenceScale),
    bookNames: oneOf(saved.bookNames, ["short", "full"] as const, defaults.bookNames),
    showTranslation: typeof saved.showTranslation === "boolean" ? saved.showTranslation : defaults.showTranslation,
    verseNumbers: saved.verseNumbers === true,
  };
}

export function isDefaultBibleDesign(design: BibleDesign): boolean {
  return JSON.stringify(design) === JSON.stringify(DEFAULT_BIBLE_DESIGN);
}

// The reference under a verse ("GEN 1:3 KJV"), or "" when the design hides it.
export function bibleCaption(
  design: BibleDesign, book: string, chapter: number, verseLabel: string, language: string | undefined, translationLabels: string[]
): string {
  if (design.reference === "off") return "";
  const bookName = design.bookNames === "full" ? book : bookAbbreviation(book, language);
  const reference = bookName + " " + chapter + ":" + verseLabel;
  return design.showTranslation && translationLabels.length > 0 ? reference + " " + translationLabels.join(" - ") : reference;
}

// The layout every verse slide carries; Compare slides number their verses themselves.
export function bibleTextLayout(design: BibleDesign, verseLabel: string, compare: boolean): SlideTextLayout {
  return {
    fitToArea: true,
    ...(design.align !== "center" ? { align: design.align } : {}),
    ...(design.lineHeight !== STAGE_LINE_HEIGHT ? { lineHeight: design.lineHeight } : {}),
    ...(design.reference === "top" ? { captionAt: "top" as const } : {}),
    ...(design.referenceScale !== 1 ? { captionScale: design.referenceScale } : {}),
    ...(design.verseNumbers && !compare ? { verseNumber: verseLabel } : {}),
  };
}

// A verse's text in the design's case; the length never changes, so highlights stay on the same words.
function casedText(design: BibleDesign, text: string): string {
  return design.textCase === "none" ? text : changeCase(text, 0, text.length, design.textCase);
}

// One verse as a slide, alone or beside the compared translation's wording.
export function bibleVerseSlide({
  design, book, chapter, verseIndex, verseLabel, text, compareText, language, translationLabel, compareLabel, highlights,
}: {
  design: BibleDesign;
  book: string;
  chapter: number;
  verseIndex: number;
  verseLabel: string;
  text: string;
  // Set when Compare shows a second translation.
  compareText?: string | null;
  language?: string;
  translationLabel: string;
  compareLabel?: string;
  highlights: HighlightRange[];
}): Slide {
  const comparing = !!compareText && !!compareLabel;
  const translationLabels = comparing ? [translationLabel, compareLabel] : [translationLabel];
  return {
    label: "v" + verseLabel,
    lines: comparing ? [casedText(design, text), casedText(design, compareText)] : [casedText(design, text)],
    // The compared translation has no highlight store; highlights are keyed by the primary reference.
    lineHighlights: comparing ? [highlights, []] : [highlights],
    slideNumber: verseIndex + 1,
    caption: bibleCaption(design, book, chapter, verseLabel, language, translationLabels),
    ...(comparing ? { compare: { verseNumber: verseLabel } } : {}),
    textLayout: bibleTextLayout(design, verseLabel, comparing),
  };
}
