import type { Section, SlideTextBox } from "../data";
import { lineStarts, normalizeParagraphs, replaceRange, type RichValue } from "../sermons/richText.ts";
import { animationsOf, freshCopyOf, shiftAnimationRanges } from "../sermons/slideAnimation.ts";
import { linesFromTextBoxes } from "../sermons/slideDesign.ts";

// The text box a designed song slide's lyrics are in: the plain text box with the most lines.
function lyricBoxOf(boxes: SlideTextBox[]): SlideTextBox | null {
  let best: SlideTextBox | null = null;
  let bestCount = 1;
  for (const box of boxes) {
    if (box.table || box.image) continue;
    const count = lineStarts(box.text).length;
    if (count > bestCount) {
      best = box;
      bestCount = count;
    }
  }
  return best;
}

export function canSplitSection(section: Section): boolean {
  return section.textBoxes ? !!lyricBoxOf(section.textBoxes) : section.lines.length >= 2;
}

// Splits a song slide in two, keeping its design; a designed slide splits its lyrics box at its middle line. Null when it can't.
export function splitSection(section: Section, atLineIndex = Math.ceil(section.lines.length / 2)): [Section, Section] | null {
  if (!section.textBoxes) {
    if (atLineIndex <= 0 || atLineIndex >= section.lines.length) return null;
    const half = (from: number, to?: number): Section => ({
      ...section,
      lines: section.lines.slice(from, to),
      lineHighlights: section.lineHighlights?.slice(from, to),
      ...(section.lineChords ? { lineChords: section.lineChords.slice(from, to) } : {}),
    });
    return [half(0, atLineIndex), freshCopyOf(half(atLineIndex))];
  }

  const boxes = section.textBoxes;
  const lyricBox = lyricBoxOf(boxes);
  if (!lyricBox) return null;
  const starts = lineStarts(lyricBox.text);
  const splitLine = Math.ceil(starts.length / 2);
  const cut = starts[splitLine];
  const value: RichValue = { text: lyricBox.text, runs: lyricBox.runs };
  const firstValue = replaceRange(value, cut - 1, value.text.length, "");
  const secondValue = replaceRange(value, 0, cut, "");
  firstValue.paragraphs = normalizeParagraphs(lyricBox.paragraphs?.slice(0, splitLine), splitLine);
  secondValue.paragraphs = normalizeParagraphs(lyricBox.paragraphs?.slice(splitLine), starts.length - splitLine);

  const withPart = (part: RichValue): SlideTextBox => {
    const box: SlideTextBox = { ...lyricBox, text: part.text, runs: part.runs, paragraphs: part.paragraphs };
    if (!box.runs) delete box.runs;
    if (!box.paragraphs) delete box.paragraphs;
    return box;
  };
  const half = (part: RichValue): Section => {
    const textBoxes = boxes.map((box) => (box.id === lyricBox.id ? withPart(part) : box));
    const animations = shiftAnimationRanges(animationsOf(section), boxes, textBoxes);
    const next: Section = { ...section, textBoxes, lines: linesFromTextBoxes(textBoxes) };
    delete next.lineHighlights;
    if (animations.length > 0) next.animations = animations;
    else delete next.animations;
    return next;
  };
  const first = half(firstValue);
  const second = half(secondValue);
  if (section.lineChords && section.lineChords.length === section.lines.length) {
    first.lineChords = section.lineChords.slice(0, first.lines.length);
    second.lineChords = section.lineChords.slice(first.lines.length);
  } else {
    delete first.lineChords;
    delete second.lineChords;
  }
  return [first, freshCopyOf(second)];
}
