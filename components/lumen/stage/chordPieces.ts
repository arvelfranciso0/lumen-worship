import type { ChordMark } from "../song/chords.ts";

// A word (with the chord above its first letter, or "") or a breakable space between words.
export type ChordPiece = { kind: "word"; chord: string; text: string } | { kind: "space" };

// Splits a lyric line into words with chords on top; keep in step with electron/stage/stage.js.
export function chordPieces(text: string, chords: ChordMark[]): ChordPiece[] {
  const sorted = chords.slice().sort((first, second) => first.at - second.at);
  const spans: { chord: string; text: string }[] = [];
  if (sorted.length === 0 || sorted[0].at > 0) spans.push({ chord: "", text: text.slice(0, sorted[0]?.at ?? text.length) });
  sorted.forEach((mark, markIndex) => {
    const end = markIndex + 1 < sorted.length ? sorted[markIndex + 1].at : text.length;
    spans.push({ chord: mark.chord, text: text.slice(mark.at, Math.max(mark.at, end)) });
  });

  const pieces: ChordPiece[] = [];
  for (const span of spans) {
    let chord = span.chord;
    const parts = span.text.split(/(\s+)/);
    parts.forEach((part, partIndex) => {
      if (/^\s+$/.test(part)) {
        if (chord) {
          pieces.push({ kind: "word", chord, text: "" });
          chord = "";
        }
        pieces.push({ kind: "space" });
        return;
      }
      if (part === "" && !(chord && partIndex === parts.length - 1)) return;
      pieces.push({ kind: "word", chord, text: part });
      chord = "";
    });
  }
  return pieces;
}
