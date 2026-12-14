import type { Section, SlideTextBox } from "../data";
import { inReadingOrder, withoutBlankMarks } from "../sermons/slideDesign.ts";
import { adjustForEdit } from "../sermons/richText.ts";

// A box given new words, its runs and line formats moved along with the edit.
function retyped(box: SlideTextBox, text: string): SlideTextBox {
  if (!box.runs && !box.paragraphs) return { ...box, text };
  const value = adjustForEdit({ text: box.text, runs: box.runs, paragraphs: box.paragraphs }, text);
  const next: SlideTextBox = { ...box, text, runs: value.runs, paragraphs: value.paragraphs };
  if (!next.runs) delete next.runs;
  if (!next.paragraphs) delete next.paragraphs;
  return next;
}

// For each new section, the index of the old section it replaces: the k-th occurrence of a label
// matches the k-th occurrence of that label before, or null when there was none.
export function matchSectionsByLabel(previous: Section[], next: Section[]): (number | null)[] {
  const previousIndexesByLabel = new Map<string, number[]>();
  previous.forEach((section, index) => {
    const indexes = previousIndexesByLabel.get(section.label) ?? [];
    indexes.push(index);
    previousIndexesByLabel.set(section.label, indexes);
  });
  const occurrenceByLabel = new Map<string, number>();
  return next.map((section) => {
    const occurrence = occurrenceByLabel.get(section.label) ?? 0;
    occurrenceByLabel.set(section.label, occurrence + 1);
    return previousIndexesByLabel.get(section.label)?.[occurrence] ?? null;
  });
}

// Carries each matched slide's background and note onto re-parsed lyrics; highlights only when its lines are unchanged.
export function carrySectionExtras(previous: Section[], next: Section[], matches: (number | null)[]): Section[] {
  return next.map((section, index) => {
    const previousIndex = matches[index];
    const previousSection = previousIndex === null ? undefined : previous[previousIndex];
    if (!previousSection) return section;
    const linesUnchanged = previousSection.lines.length === section.lines.length
      && previousSection.lines.every((line, lineIndex) => line === section.lines[lineIndex]);
    return {
      ...section,
      ...(previousSection.lookId !== undefined ? { lookId: previousSection.lookId } : {}),
      ...(previousSection.note !== undefined ? { note: previousSection.note } : {}),
      ...(linesUnchanged && previousSection.lineHighlights ? { lineHighlights: previousSection.lineHighlights } : {}),
    };
  });
}

const textLinesOf = (text: string) => withoutBlankMarks(text).split(/[\n\u000b]/).map((line) => line.trimEnd()).filter((line) => line.trim());

// Puts re-typed words into a designed slide's boxes; null when they can't be placed without guessing.
function boxesWithLines(boxes: SlideTextBox[], oldLines: string[], newLines: string[]): SlideTextBox[] | null {
  const ordered = inReadingOrder(boxes).filter((box) => textLinesOf(box.text).length > 0);
  if (ordered.length === 1) {
    return boxes.map((box) => (box === ordered[0] ? retyped(box, newLines.join("\n")) : box));
  }
  if (newLines.length !== oldLines.length) return null;
  const replaced = new Map<SlideTextBox, SlideTextBox>();
  let lineIndex = 0;
  for (const box of ordered) {
    const count = textLinesOf(box.text).length;
    const boxLines = newLines.slice(lineIndex, lineIndex + count);
    const unchanged = boxLines.every((line, offset) => line === oldLines[lineIndex + offset]);
    if (!unchanged) replaced.set(box, retyped(box, boxLines.join("\n")));
    lineIndex += count;
  }
  return boxes.map((box) => replaced.get(box) ?? box);
}

// Applies re-typed lyrics to slides: a matched slide keeps its design, and its boxes get the new words.
export function mergeLyricsIntoSlides(previous: Section[], parsed: Section[]): Section[] {
  const matches = matchSectionsByLabel(previous, parsed);
  return parsed.map((next, index) => {
    const previousIndex = matches[index];
    const before = previousIndex === null ? undefined : previous[previousIndex];
    if (!before) return next;
    const merged: Section = { ...before, label: next.label, lines: next.lines };
    if (next.lineChords) merged.lineChords = next.lineChords;
    else delete merged.lineChords;
    if (before.lines.join("\n") === next.lines.join("\n")) return merged;
    delete merged.lineHighlights;
    if (!before.textBoxes) return merged;
    const textBoxes = boxesWithLines(before.textBoxes, before.lines, next.lines);
    if (textBoxes) return { ...merged, textBoxes };
    delete merged.textBoxes;
    delete merged.animations;
    return merged;
  });
}
