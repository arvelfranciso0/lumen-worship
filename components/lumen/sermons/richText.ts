import type { BulletStyle, CharStyle, LyricFontId, ParagraphFormat, SlideTextBox, TextRun } from "../data";

// A line break inside a paragraph (Shift+Enter), as PowerPoint stores it; "\n" starts a new paragraph.
export const LINE_BREAK = "\u000b";

export const CHAR_KEYS = ["bold", "italic", "underline", "strike", "shadow", "color", "fontSize", "font", "spacing"] as const;
export type CharKey = (typeof CHAR_KEYS)[number];
const BOOLEAN_KEYS = new Set<CharKey>(["bold", "italic", "underline", "strike", "shadow"]);

// A box's or cell's text with its runs and paragraph formats.
export type RichValue = { text: string; runs?: TextRun[]; paragraphs?: ParagraphFormat[] };

// A stretch of text and the formatting it has of its own (empty when it follows the box).
export type Segment = { start: number; end: number; style: CharStyle };

// What a value means once unset ones take their defaults, so false and unset compare equal.
function shownValue(key: CharKey, value: unknown): unknown {
  if (BOOLEAN_KEYS.has(key)) return !!value;
  if (key === "spacing") return value ?? 0;
  if (key === "color" && typeof value === "string") return value.toLowerCase();
  return value ?? null;
}

// The character format a box gives all of its text.
export function boxCharStyle(box: Pick<SlideTextBox, "bold" | "italic" | "underline" | "strike" | "shadow" | "color" | "fontSize" | "font" | "spacing">): CharStyle {
  return {
    bold: !!box.bold, italic: !!box.italic, underline: !!box.underline, strike: !!box.strike, shadow: !!box.shadow,
    color: box.color, fontSize: box.fontSize, font: box.font, spacing: box.spacing ?? 0,
  };
}

// The box's character format written back onto it, leaving switches that are off unset.
export function withCharStyle<TBox extends SlideTextBox>(box: TBox, style: CharStyle): TBox {
  const next = { ...box, color: style.color ?? box.color, fontSize: style.fontSize ?? box.fontSize, font: style.font };
  for (const key of ["bold", "italic", "underline", "strike", "shadow"] as const) {
    if (style[key]) next[key] = true;
    else delete next[key];
  }
  if (style.spacing) next.spacing = style.spacing;
  else delete next.spacing;
  if (!style.font) delete next.font;
  return next;
}

// Only the character keys of a style that are set.
export function charStyleOf(source: CharStyle): CharStyle {
  const style: Record<string, unknown> = {};
  for (const key of CHAR_KEYS) if (source[key] !== undefined) style[key] = source[key];
  return style as CharStyle;
}

export function sameCharStyle(first: CharStyle, second: CharStyle): boolean {
  return CHAR_KEYS.every((key) => shownValue(key, first[key]) === shownValue(key, second[key]));
}

// The keys of style that differ from base: what a run must hold to look like style over that base.
export function styleOver(style: CharStyle, base: CharStyle): CharStyle {
  const own: Record<string, unknown> = {};
  for (const key of CHAR_KEYS) {
    if (shownValue(key, style[key]) !== shownValue(key, base[key])) own[key] = style[key] ?? (BOOLEAN_KEYS.has(key) ? false : undefined);
  }
  for (const key of Object.keys(own)) if (own[key] === undefined) delete own[key];
  return own as CharStyle;
}

const isEmptyStyle = (style: CharStyle) => CHAR_KEYS.every((key) => style[key] === undefined);

// Sorted, clipped to the text, without empty or overlapping runs, and with equal neighbours joined.
export function normalizeRuns(runs: TextRun[] | undefined, length: number): TextRun[] | undefined {
  if (!runs || runs.length === 0) return undefined;
  const sorted = runs
    .map((run) => ({ ...charStyleOf(run), start: Math.max(0, Math.min(length, run.start)), end: Math.max(0, Math.min(length, run.end)) }))
    .filter((run) => run.end > run.start && !isEmptyStyle(run))
    .sort((first, second) => first.start - second.start);
  const result: TextRun[] = [];
  for (const run of sorted) {
    const last = result[result.length - 1];
    const start = last ? Math.max(run.start, last.end) : run.start;
    if (run.end <= start) continue;
    if (last && last.end === start && sameCharStyle(last, run)) { last.end = run.end; continue; }
    result.push({ ...run, start });
  }
  return result.length > 0 ? result : undefined;
}

// The text from start to end cut where its formatting changes; parts without a run have an empty style.
export function segmentsOf(runs: TextRun[] | undefined, start: number, end: number): Segment[] {
  const segments: Segment[] = [];
  let at = start;
  for (const run of runs ?? []) {
    if (run.end <= at) continue;
    if (run.start >= end) break;
    if (run.start > at) segments.push({ start: at, end: run.start, style: {} });
    const runEnd = Math.min(run.end, end);
    segments.push({ start: Math.max(at, run.start), end: runEnd, style: charStyleOf(run) });
    at = runEnd;
  }
  if (at < end) segments.push({ start: at, end, style: {} });
  return segments;
}

const runsOfSegments = (segments: Segment[], length: number) =>
  normalizeRuns(segments.filter((segment) => !isEmptyStyle(segment.style)).map((segment) => ({ ...segment.style, start: segment.start, end: segment.end })), length);

// Gives the text from start to end new run styles, from each part's own style.
export function transformRuns(runs: TextRun[] | undefined, length: number, start: number, end: number, change: (own: CharStyle) => CharStyle): TextRun[] | undefined {
  const from = Math.max(0, Math.min(length, start));
  const to = Math.max(from, Math.min(length, end));
  return runsOfSegments([
    ...segmentsOf(runs, 0, from),
    ...segmentsOf(runs, from, to).map((segment) => ({ ...segment, style: charStyleOf(change(segment.style)) })),
    ...segmentsOf(runs, to, length),
  ], length);
}

// Restyles the text from start to end; change gets and returns each part's style as it shows over base.
export function restyleRange(runs: TextRun[] | undefined, length: number, base: CharStyle, start: number, end: number, change: (shown: CharStyle) => CharStyle): TextRun[] | undefined {
  return transformRuns(runs, length, start, end, (own) => styleOver(change({ ...base, ...own }), base));
}

// Restyles all of the text: the new base is change(base), and each run keeps only where it still differs from it.
export function restyleAll(runs: TextRun[] | undefined, length: number, base: CharStyle, change: (shown: CharStyle) => CharStyle): { base: CharStyle; runs: TextRun[] | undefined } {
  const nextBase = change(base);
  return { base: nextBase, runs: transformRuns(runs, length, 0, length, (own) => styleOver(change({ ...base, ...own }), nextBase)) };
}

// The character whose style the caret takes: the one before it on the same line, else the one after; on an empty
// line, the line break before it, which carries the format on from the line above as Enter was pressed.
export function caretStyleIndex(text: string, offset: number): number {
  if (offset > 0 && text[offset - 1] !== "\n") return offset - 1;
  if (offset < text.length && text[offset] !== "\n") return offset;
  return offset > 0 ? offset - 1 : -1;
}

export function ownStyleAt(runs: TextRun[] | undefined, index: number): CharStyle {
  if (index < 0) return {};
  const run = runs?.find((candidate) => candidate.start <= index && index < candidate.end);
  return run ? charStyleOf(run) : {};
}

// What the ribbon shows for start to end: a switch is on only when all of it has it; other values only when they agree.
export function summarizeStyle(value: RichValue, base: CharStyle, start: number, end: number): CharStyle {
  if (end <= start) return { ...base, ...ownStyleAt(value.runs, caretStyleIndex(value.text, start)) };
  const styles = segmentsOf(value.runs, start, end)
    .filter((segment) => value.text.slice(segment.start, segment.end).replace(/\n/g, "") !== "")
    .map((segment) => ({ ...base, ...segment.style }));
  if (styles.length === 0) return { ...base };
  return commonCharStyle(styles);
}

// The format several pieces of text share: a switch is on only if it's on for all, other values only if all agree.
export function commonCharStyle(styles: CharStyle[]): CharStyle {
  if (styles.length === 0) return {};
  const summary: Record<string, unknown> = {};
  for (const key of CHAR_KEYS) {
    if (BOOLEAN_KEYS.has(key)) { summary[key] = styles.every((style) => !!style[key]); continue; }
    const first = shownValue(key, styles[0][key]);
    if (styles.every((style) => shownValue(key, style[key]) === first)) summary[key] = styles[0][key];
  }
  return summary as CharStyle;
}

const WORD_CHARACTER = /[\p{L}\p{N}'’_-]/u;

// The word the caret sits inside (not at its edge), for formatting it as PowerPoint does; null between words.
export function wordAround(text: string, offset: number): { start: number; end: number } | null {
  if (offset <= 0 || offset >= text.length || !WORD_CHARACTER.test(text[offset - 1]) || !WORD_CHARACTER.test(text[offset])) return null;
  let start = offset;
  let end = offset;
  while (start > 0 && WORD_CHARACTER.test(text[start - 1])) start -= 1;
  while (end < text.length && WORD_CHARACTER.test(text[end])) end += 1;
  return { start, end };
}

const countBreaks = (text: string) => (text.match(/\n/g) ?? []).length;

// Paragraph formats with trailing plain ones dropped; undefined when every one is plain.
export function normalizeParagraphs(paragraphs: ParagraphFormat[] | undefined, count: number): ParagraphFormat[] | undefined {
  if (!paragraphs) return undefined;
  const cleaned = Array.from({ length: count }, (_unused, index) => cleanFormat(paragraphs[index] ?? {}));
  while (cleaned.length > 0 && Object.keys(cleaned[cleaned.length - 1]).length === 0) cleaned.pop();
  return cleaned.length > 0 ? cleaned : undefined;
}

function cleanFormat(format: ParagraphFormat): ParagraphFormat {
  const cleaned: ParagraphFormat = {};
  if (format.align) cleaned.align = format.align;
  if (format.bullet) cleaned.bullet = format.bullet;
  if (format.level) cleaned.level = Math.max(0, Math.min(MAX_LIST_LEVEL, Math.round(format.level)));
  if (format.lineSpacing && format.lineSpacing !== 1) cleaned.lineSpacing = format.lineSpacing;
  return cleaned;
}

export const MAX_LIST_LEVEL = 8;

// Every line's paragraph format, plain where none is set.
export function paragraphsOf(value: RichValue): ParagraphFormat[] {
  const count = countBreaks(value.text) + 1;
  return Array.from({ length: count }, (_unused, index) => value.paragraphs?.[index] ?? {});
}

// Where each line starts in the text.
export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) if (text[index] === "\n") starts.push(index + 1);
  return starts;
}

// The first and last lines that start to end touches.
export function paragraphSpan(text: string, start: number, end: number): { first: number; last: number } {
  const first = countBreaks(text.slice(0, start));
  return { first, last: first + countBreaks(text.slice(start, Math.max(start, end))) };
}

// Changes the format of lines first to last.
export function reformatParagraphs(value: RichValue, first: number, last: number, change: (format: ParagraphFormat) => ParagraphFormat): ParagraphFormat[] | undefined {
  const all = paragraphsOf(value).map((format, index) => (index >= first && index <= last ? change(format) : format));
  return normalizeParagraphs(all, all.length);
}

// Replaces deleteEnd - start characters at start with inserted, keeping runs and paragraph formats in step.
// The new text takes style; lines merged by the deletion keep the first one's format, and new lines copy it.
function splice(previous: RichValue, start: number, deleteEnd: number, inserted: string, style: CharStyle): RichValue {
  const oldText = previous.text;
  const nextText = oldText.slice(0, start) + inserted + oldText.slice(deleteEnd);
  const shift = inserted.length - (deleteEnd - start);
  const segments: Segment[] = [
    ...segmentsOf(previous.runs, 0, start),
    ...(inserted ? [{ start, end: start + inserted.length, style }] : []),
    ...segmentsOf(previous.runs, deleteEnd, oldText.length).map((segment) => ({ ...segment, start: segment.start + shift, end: segment.end + shift })),
  ];
  const result: RichValue = { text: nextText, runs: runsOfSegments(segments, nextText.length) };
  if (previous.paragraphs) {
    const formats = paragraphsOf(previous);
    const line = countBreaks(oldText.slice(0, start));
    const copies = Array.from({ length: countBreaks(inserted) }, () => ({ ...formats[line] }));
    const kept = [...formats.slice(0, line + 1), ...copies, ...formats.slice(line + 1 + countBreaks(oldText.slice(start, deleteEnd)))];
    result.paragraphs = normalizeParagraphs(kept, countBreaks(nextText) + 1);
  }
  return result;
}

// The style typed text takes at start: a replaced selection's first letter, else the letter before the caret.
const typingStyle = (value: RichValue, start: number, end: number) =>
  ownStyleAt(value.runs, end > start && value.text[start] !== "\n" ? start : caretStyleIndex(value.text, start));

// Keeps runs and paragraph formats in step with a text edit. Inserted text takes insertStyle, else the style of the
// character before it; caretAfter, where the caret ended up, picks the right spot when repeated letters make it unclear.
export function adjustForEdit(previous: RichValue, nextText: string, insertStyle?: CharStyle | null, caretAfter?: number): RichValue {
  const oldText = previous.text;
  if (oldText === nextText) return previous;
  const shortest = Math.min(oldText.length, nextText.length);
  let prefix = 0;
  while (prefix < shortest && oldText[prefix] === nextText[prefix]) prefix += 1;
  if (caretAfter !== undefined && nextText.length > oldText.length) {
    prefix = Math.max(0, Math.min(prefix, caretAfter - (nextText.length - oldText.length)));
  }
  let suffix = 0;
  while (suffix < shortest - prefix && oldText[oldText.length - 1 - suffix] === nextText[nextText.length - 1 - suffix]) suffix += 1;
  const deleteEnd = oldText.length - suffix;
  const inserted = nextText.slice(prefix, nextText.length - suffix);
  return splice(previous, prefix, deleteEnd, inserted, insertStyle ?? typingStyle(previous, prefix, deleteEnd));
}

// Replaces start to end with text; the new text takes style when given, else the style typing there would have.
export function replaceRange(value: RichValue, start: number, end: number, text: string, style?: CharStyle | null): RichValue {
  if (start === end && !text) return value;
  return splice(value, start, end, text, style ?? typingStyle(value, start, end));
}

// ---- Bullets and numbering ----

export const BULLET_SYMBOLS: Partial<Record<BulletStyle, string>> = {
  disc: "•", circle: "○", square: "■", hollowSquare: "□", star: "✦", arrow: "➢", check: "✓",
};

export const NUMBERING_STYLES: BulletStyle[] = ["number", "numberParen", "upperRoman", "upperLetter", "lowerLetterParen", "lowerLetter", "lowerRoman"];

export const isNumbering = (bullet: BulletStyle | undefined) => !!bullet && NUMBERING_STYLES.includes(bullet);

function roman(value: number): string {
  const numerals: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let left = value;
  let result = "";
  for (const [amount, numeral] of numerals) while (left >= amount) { result += numeral; left -= amount; }
  return result;
}

function letters(value: number): string {
  let left = value;
  let result = "";
  while (left > 0) { left -= 1; result = String.fromCharCode(65 + (left % 26)) + result; left = Math.floor(left / 26); }
  return result;
}

// A list number as it shows, like "3." or "c)".
export function numberLabel(style: BulletStyle, value: number): string {
  switch (style) {
    case "numberParen": return value + ")";
    case "upperRoman": return roman(value) + ".";
    case "lowerRoman": return roman(value).toLowerCase() + ".";
    case "upperLetter": return letters(value) + ".";
    case "lowerLetter": return letters(value).toLowerCase() + ".";
    case "lowerLetterParen": return letters(value).toLowerCase() + ")";
    default: return value + ".";
  }
}

// Each line's bullet or number, counting numbered lines per level; a line at a shallower level restarts deeper counts.
export function listMarkers(paragraphs: ParagraphFormat[]): string[] {
  const counters: { style: BulletStyle; count: number }[] = [];
  return paragraphs.map((format) => {
    const level = format.level ?? 0;
    if (!format.bullet) { counters.length = 0; return ""; }
    counters.length = Math.min(counters.length, level + 1);
    if (!isNumbering(format.bullet)) { counters.length = Math.min(counters.length, level); return BULLET_SYMBOLS[format.bullet] ?? "•"; }
    const current = counters[level];
    const count = current && current.style === format.bullet ? current.count + 1 : 1;
    counters[level] = { style: format.bullet, count };
    for (let index = 0; index < level; index += 1) counters[index] ??= { style: format.bullet, count: 0 };
    return numberLabel(format.bullet, count);
  });
}

// ---- Change Case ----

export type CaseChange = "sentence" | "lower" | "upper" | "title" | "toggle";

export const CASE_CHANGES: { id: CaseChange; label: string }[] = [
  { id: "sentence", label: "Sentence case." },
  { id: "lower", label: "lowercase" },
  { id: "upper", label: "UPPERCASE" },
  { id: "title", label: "Capitalize Each Word" },
  { id: "toggle", label: "tOGGLE cASE" },
];

// Changes one letter's case, leaving letters whose other case is a different length (like ß) alone.
const changed = (letter: string, upper: boolean) => {
  const result = upper ? letter.toUpperCase() : letter.toLowerCase();
  return result.length === letter.length ? result : letter;
};

// The text with start to end in another case; the length never changes, so formatting stays where it was.
export function changeCase(text: string, start: number, end: number, change: CaseChange): string {
  const part = Array.from(text.slice(start, end));
  const before = text.slice(0, start);
  let sentenceStart = !/[^\s]/.test(before.replace(/[.!?]\s*$/, "")) || /[.!?]\s*$/.test(before) || before === "";
  let wordStart = start === 0 || /\s/.test(text[start - 1]);
  const result = part.map((letter) => {
    const isLetter = /\p{L}/u.test(letter);
    let next = letter;
    if (change === "upper") next = changed(letter, true);
    else if (change === "lower") next = changed(letter, false);
    else if (change === "toggle") next = changed(letter, letter === letter.toLowerCase());
    else if (change === "title") next = isLetter && wordStart ? changed(letter, true) : letter;
    else if (change === "sentence") next = isLetter ? changed(letter, sentenceStart) : letter;
    if (isLetter) sentenceStart = false;
    if (/[.!?]/.test(letter)) sentenceStart = true;
    wordStart = /\s/.test(letter);
    return next;
  });
  return before + result.join("") + text.slice(end);
}

// ---- Font sizes, in points ----

// A slide is 7.5 inches (540 points) tall, and sizes are a share of its height.
export const POINTS_PER_SIZE = 5.4;
export const FONT_SIZE_POINTS = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 108, 120, 144, 168, 192];

export const pointsOf = (size: number) => Math.round(size * POINTS_PER_SIZE * 10) / 10;
export const sizeOfPoints = (points: number) => points / POINTS_PER_SIZE;

// The next size up or down PowerPoint's list, within min and max (shares of the slide's height).
export function stepSizeInPoints(size: number, direction: 1 | -1, min: number, max: number): number {
  const points = size * POINTS_PER_SIZE;
  const next = direction > 0
    ? FONT_SIZE_POINTS.find((candidate) => candidate > points + 0.05) ?? points + 24
    : [...FONT_SIZE_POINTS].reverse().find((candidate) => candidate < points - 0.05) ?? points - 1;
  return Math.min(max, Math.max(min, Math.round(sizeOfPoints(next) * 1000) / 1000));
}

// Letter spacing choices, in points, as in PowerPoint's Character Spacing menu.
export const SPACING_CHOICES: { id: string; label: string; points: number }[] = [
  { id: "veryTight", label: "Very Tight", points: -3 },
  { id: "tight", label: "Tight", points: -1.5 },
  { id: "normal", label: "Normal", points: 0 },
  { id: "loose", label: "Loose", points: 3 },
  { id: "veryLoose", label: "Very Loose", points: 6 },
];

// ---- Checking stored values ----

const asColor = (value: unknown) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined);

// One run's style from a file, keeping only valid values.
export function cleanCharStyle(value: unknown): CharStyle {
  const record = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const style: CharStyle = {};
  for (const key of ["bold", "italic", "underline", "strike", "shadow"] as const) if (typeof record[key] === "boolean") style[key] = record[key];
  const color = asColor(record.color);
  if (color) style.color = color;
  if (typeof record.fontSize === "number" && Number.isFinite(record.fontSize)) style.fontSize = Math.min(40, Math.max(1, record.fontSize));
  if (typeof record.font === "string" && /^[a-z]{1,20}$/.test(record.font)) style.font = record.font as LyricFontId;
  if (typeof record.spacing === "number" && Number.isFinite(record.spacing)) style.spacing = Math.min(30, Math.max(-10, record.spacing));
  return style;
}

export function cleanRuns(value: unknown, length: number): TextRun[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const runs = value.slice(0, 2000).flatMap((entry) => {
    const record = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    if (typeof record.start !== "number" || typeof record.end !== "number") return [];
    return [{ ...cleanCharStyle(record), start: Math.floor(record.start), end: Math.floor(record.end) }];
  });
  return normalizeRuns(runs, length);
}

const ALIGNS = new Set(["left", "center", "right", "justify"]);
const BULLETS = new Set<string>([...Object.keys(BULLET_SYMBOLS), ...NUMBERING_STYLES]);

export function cleanParagraphs(value: unknown, count: number): ParagraphFormat[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const formats = value.slice(0, count).map((entry) => {
    const record = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const format: ParagraphFormat = {};
    if (typeof record.align === "string" && ALIGNS.has(record.align)) format.align = record.align as ParagraphFormat["align"];
    if (typeof record.bullet === "string" && BULLETS.has(record.bullet)) format.bullet = record.bullet as BulletStyle;
    if (typeof record.level === "number" && Number.isFinite(record.level)) format.level = record.level;
    if (typeof record.lineSpacing === "number" && Number.isFinite(record.lineSpacing)) format.lineSpacing = Math.min(5, Math.max(0.5, record.lineSpacing));
    return format;
  });
  return normalizeParagraphs(formats, count);
}
