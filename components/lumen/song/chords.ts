import { transposeKey } from "./transpose.ts";

// A chord placed above the character at `at` in its lyric line (may sit past the line's end).
export type ChordMark = { at: number; chord: string };

const CHORD_PATTERN = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M|°|ø|\+|-|\d|#|b|\(|\))*(?:\/[A-G][#b♯♭]?)?$/;
// Bar lines and repeat marks that may sit between chords on a chord-only line.
const CHORD_LINE_FILLER = /^(?:\||\/|-|x\d+|\(x\d+\))$/i;
const INLINE_CHORD = /\[([^\]\s]{1,12})\]/g;

export function isChord(token: string): boolean {
  return CHORD_PATTERN.test(token);
}

// True for a line made only of chords (plus bar lines), like "G   D/F#  Em  C".
export function isChordOnlyLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  return tokens.some(isChord) && tokens.every((token) => isChord(token) || CHORD_LINE_FILLER.test(token));
}

// Splits "[G]Amazing [C]grace" into plain text and chord positions; non-chord brackets are kept as text.
export function parseInlineChords(line: string): { text: string; chords: ChordMark[] } {
  const chords: ChordMark[] = [];
  let text = "";
  let lastIndex = 0;
  for (const match of line.matchAll(INLINE_CHORD)) {
    if (!isChord(match[1])) continue;
    text += line.slice(lastIndex, match.index);
    chords.push({ at: text.length, chord: match[1] });
    lastIndex = match.index + match[0].length;
  }
  text += line.slice(lastIndex);
  return { text: text.trimEnd(), chords };
}

// Reads each chord's column on a chord-only line, shifted by the lyric line's indentation.
export function chordsFromChordLine(chordLine: string, lyricIndent = 0): ChordMark[] {
  const chords: ChordMark[] = [];
  for (const match of chordLine.matchAll(/\S+/g)) {
    if (!isChord(match[0])) continue;
    chords.push({ at: Math.max(0, match.index - lyricIndent), chord: match[0] });
  }
  return chords;
}

// Writes a lyric line with its chords inline, e.g. "[G]Amazing [C]grace"; pads with spaces past the end.
export function lineWithInlineChords(line: string, chords: ChordMark[] | undefined): string {
  if (!chords || chords.length === 0) return line;
  const sorted = chords.slice().sort((first, second) => first.at - second.at);
  let result = "";
  let position = 0;
  for (const mark of sorted) {
    if (mark.at > position) {
      result += line.slice(position, mark.at);
      if (mark.at > line.length) result += " ".repeat(mark.at - Math.max(position, line.length));
      position = mark.at;
    }
    result += "[" + mark.chord + "]";
  }
  return result + line.slice(position);
}

export function transposeChord(chord: string, semitones: number): string {
  if (!semitones) return chord;
  const [root, bass] = chord.split("/");
  return bass === undefined ? transposeKey(root, semitones) : transposeKey(root, semitones) + "/" + transposeKey(bass, semitones);
}

// The chords of a slide in order, consecutive repeats collapsed, transposed for display.
export function chordSummary(lineChords: ChordMark[][] | undefined, semitones = 0): string[] {
  const summary: string[] = [];
  for (const marks of lineChords ?? []) {
    for (const mark of marks.slice().sort((first, second) => first.at - second.at)) {
      const chord = transposeChord(mark.chord, semitones);
      if (summary[summary.length - 1] !== chord) summary.push(chord);
    }
  }
  return summary;
}

export function hasChords(lineChords: ChordMark[][] | undefined): boolean {
  return !!lineChords && lineChords.some((marks) => marks.length > 0);
}
