import type { Section } from "../data";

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
