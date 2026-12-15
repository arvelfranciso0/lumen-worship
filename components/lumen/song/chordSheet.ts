import type { Section } from "../data";
import { transposeChord, type ChordMark } from "./chords.ts";

export type ChordSheetLine = { chords: string; words: string };

// Lays a line's chords out above its words, nudging a chord right when it would touch the one before.
export function chordSheetLine(words: string, marks: ChordMark[] | undefined, semitones = 0): ChordSheetLine {
  let chords = "";
  for (const mark of (marks ?? []).slice().sort((first, second) => first.at - second.at)) {
    const column = chords.length === 0 ? mark.at : Math.max(mark.at, chords.length + 1);
    chords = chords.padEnd(column, " ") + transposeChord(mark.chord, semitones);
  }
  return { chords, words };
}

export function transposeSections(sections: Section[], semitones: number): Section[] {
  if (!semitones) return sections;
  return sections.map((section) => section.lineChords
    ? { ...section, lineChords: section.lineChords.map((marks) => marks.map((mark) => ({ ...mark, chord: transposeChord(mark.chord, semitones) }))) }
    : section);
}

export function withoutChords(sections: Section[]): Section[] {
  return sections.map((section) => {
    if (!section.lineChords) return section;
    const next = { ...section };
    delete next.lineChords;
    return next;
  });
}

// The whole song as plain text with chords on the line above the words, for the band.
export function chordSheetText(title: string, songKey: string, sections: Section[]): string {
  const blocks: string[] = [];
  let previousLabel = "";
  for (const section of sections) {
    const lines: string[] = [];
    if (section.label !== previousLabel) lines.push("[" + section.label + "]");
    previousLabel = section.label;
    section.lines.forEach((words, lineIndex) => {
      const sheetLine = chordSheetLine(words, section.lineChords?.[lineIndex]);
      if (sheetLine.chords) lines.push(sheetLine.chords);
      if (words || !sheetLine.chords) lines.push(words);
    });
    blocks.push(lines.join("\n"));
  }
  const heading = [title, songKey ? "Key: " + songKey : ""].filter(Boolean).join("\n");
  return (heading ? heading + "\n\n" : "") + blocks.join("\n\n") + "\n";
}
