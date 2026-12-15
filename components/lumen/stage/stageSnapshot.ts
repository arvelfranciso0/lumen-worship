import type { LineupEntry } from "../data";
import type { Slide } from "../lumenState";
import { transposeChord, type ChordMark } from "../song/chords.ts";
import { transposeKey } from "../song/transpose.ts";
import { lineupItemTitle } from "../song/lineupItems.ts";
import { coloredLinesFromTextBoxes, type ColoredSpan } from "../sermons/slideDesign.ts";
import type { StageTimer } from "./stageTimer.ts";

// spans: a designed slide's line in its own colors; only livestream overlays that keep the slide's colors use them.
export type StageLine = { text: string; chords: ChordMark[]; spans?: ColoredSpan[] };
export type StageSlide = { label: string; lines: StageLine[] };
export type StageContentKind = "song" | "bible" | "sermon";

// Everything a stage screen can show; sent to every stage screen on each change.
export type StageState = {
  current: StageSlide | null;
  next: StageSlide | null;
  songTitle: string;
  songKey: string;
  nextSong: string;
  notes: string;
  message: string;
  // endsAt is on the operator's clock; stage pages correct for their own clock with the server's time.
  timer: Pick<StageTimer, "endsAt" | "remainingMs">;
  // The audience sees no words (Blank, Black or not presenting); livestream overlays follow it, stage screens don't.
  hidden: boolean;
  contentKind: StageContentKind;
  // The show has started (Present); OBS scene switching waits for it.
  presenting: boolean;
};

// A designed slide's colored lines, when they match its lines word for word.
function coloredLinesOf(slide: Slide): ColoredSpan[][] | null {
  if (!slide.textBoxes?.length) return null;
  const colored = coloredLinesFromTextBoxes(slide.textBoxes);
  const matches = colored.length === slide.lines.length
    && colored.every((spans, lineIndex) => spans.map((span) => span.text).join("") === slide.lines[lineIndex]);
  return matches ? colored : null;
}

export function toStageSlide(slide: Slide | undefined, semitones: number): StageSlide | null {
  if (!slide) return null;
  const colored = coloredLinesOf(slide);
  return {
    label: slide.label,
    lines: slide.lines.map((text, lineIndex) => ({
      text,
      chords: (slide.lineChords?.[lineIndex] ?? []).map((mark) => ({ at: mark.at, chord: transposeChord(mark.chord, semitones) })),
      ...(colored ? { spans: colored[lineIndex] } : {}),
    })),
  };
}

// Title of the lineup entry after the live one, or "" at the end of the set.
export function nextEntryTitle(
  entries: LineupEntry[], liveEntryId: string | null, titleOfSong: (songId: string) => string | undefined,
): string {
  if (!liveEntryId) return "";
  const liveIndex = entries.findIndex((entry) => entry.id === liveEntryId);
  const nextEntry = liveIndex >= 0 ? entries[liveIndex + 1] : undefined;
  if (!nextEntry) return "";
  return nextEntry.item ? lineupItemTitle(nextEntry.item) : titleOfSong(nextEntry.songId) ?? "";
}

export function buildStageState(input: {
  current: Slide | undefined;
  next: Slide | undefined;
  semitones: number;
  songTitle: string;
  songKey: string;
  nextSong: string;
  message: string;
  timer?: StageTimer;
  hidden?: boolean;
  contentKind?: StageContentKind;
  presenting?: boolean;
}): StageState {
  const { current, next, semitones } = input;
  return {
    current: toStageSlide(current, semitones),
    next: toStageSlide(next, semitones),
    songTitle: input.songTitle,
    songKey: input.songKey ? transposeKey(input.songKey, semitones) : "",
    nextSong: input.nextSong,
    notes: current?.note?.trim() ?? "",
    message: input.message.trim(),
    timer: { endsAt: input.timer?.endsAt ?? null, remainingMs: input.timer?.remainingMs ?? 0 },
    hidden: input.hidden ?? false,
    contentKind: input.contentKind ?? "song",
    presenting: input.presenting ?? true,
  };
}
