"use client";

import { memo, useLayoutEffect, useRef } from "react";
import { chordPieces } from "./chordPieces";
import { STAGE_ELEMENT_CATALOG, type StageElement } from "./stageLayout";
import type { StageLine, StageSlide, StageState } from "./stageSnapshot";
import { TIMER_TONE_COLORS, type TimerTone } from "./stageTimer";

function LyricLine({ line, withChords }: { line: StageLine; withChords: boolean }) {
  if (!withChords || line.chords.length === 0) return <div className="min-h-[1.18em]">{line.text || " "}</div>;
  // Groups words between spaces so a line only wraps at spaces, as on the stage page.
  const groups: { chord: string; text: string }[][] = [[]];
  for (const piece of chordPieces(line.text, line.chords)) {
    if (piece.kind === "space") groups.push([]);
    else groups[groups.length - 1].push(piece);
  }
  return (
    <div className="leading-none mb-[0.12em]">
      {groups.map((group, groupIndex) => (
        <span key={groupIndex}>
          {groupIndex > 0 && " "}
          <span className="whitespace-nowrap">
            {group.map((piece, pieceIndex) => (
              <span key={pieceIndex} className="inline-flex flex-col align-bottom">
                <span className="text-[0.62em] font-bold leading-[1.15] min-h-[1.15em] pr-[0.35em] text-[#facc15] whitespace-pre">
                  {piece.chord || " "}
                </span>
                <span className="whitespace-pre leading-[1.12] min-h-[1.12em]">{piece.text}</span>
              </span>
            ))}
          </span>
        </span>
      ))}
    </div>
  );
}

function Lyrics({ slide, withChords }: { slide: StageSlide | null; withChords: boolean }) {
  if (!slide) return null;
  return <>{slide.lines.map((line, lineIndex) => <LyricLine key={lineIndex} line={line} withChords={withChords} />)}</>;
}

const SAMPLE_SLIDE: StageSlide = {
  label: "Verse 1",
  lines: [
    { text: "Amazing grace how sweet the sound", chords: [{ at: 0, chord: "G" }, { at: 14, chord: "C" }, { at: 28, chord: "G" }] },
    { text: "That saved a wretch like me", chords: [{ at: 18, chord: "D" }] },
  ],
};

// Text for a simple piece, or null for the lyric pieces.
function textFor(element: StageElement, state: StageState, clock: string, timerText: string): string | null {
  switch (element.kind) {
    case "section": return state.current?.label ?? "";
    case "nextSection": return state.next ? "Next: " + state.next.label : "";
    case "songInfo": return [state.songTitle, state.songKey].filter(Boolean).join(" · ");
    case "nextSong": return state.nextSong ? "Up next: " + state.nextSong : "";
    case "clock": return clock;
    case "timer": return timerText;
    case "message": return state.message;
    case "notes": return state.notes;
    default: return null;
  }
}

// One piece of a stage layout, drawn like the stage page; shows sample text when there is nothing live.
// timerText and timerTone matter only to the Countdown piece; pass them to it alone so other pieces don't redraw each second.
export const StageElementView = memo(function StageElementView({ element, state, clock, timerText = "", timerTone = "normal" }: {
  element: StageElement; state: StageState; clock: string; timerText?: string; timerTone?: TimerTone;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const liveText = textFor(element, state, clock, timerText);
  const color = element.kind === "timer" && timerTone !== "normal" ? TIMER_TONE_COLORS[timerTone] : element.color;
  const lyricSlide = element.kind === "currentLyrics" ? state.current : element.kind === "nextLyrics" ? state.next : null;
  const isLyrics = element.kind === "currentLyrics" || element.kind === "nextLyrics";
  const isEmpty = isLyrics ? !lyricSlide || lyricSlide.lines.every((line) => !line.text && line.chords.length === 0) : !liveText;
  const sample = STAGE_ELEMENT_CATALOG.find((entry) => entry.kind === element.kind)?.sample ?? "";

  // Shrinks the text until it fits the box; sizes are relative to the canvas so they follow it when it resizes.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let size = element.fontSize;
    box.style.fontSize = size + "cqh";
    while ((box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) && size > element.fontSize * 0.3) {
      size *= 0.92;
      box.style.fontSize = size + "cqh";
    }
  });

  return (
    <div
      ref={boxRef}
      className="absolute inset-0 overflow-hidden font-semibold leading-[1.18] text-left"
      style={{
        color, textAlign: element.align, opacity: isEmpty ? 0.45 : 1,
        ...(element.kind === "timer" ? { fontVariantNumeric: "tabular-nums" } : {}),
        ...(element.kind === "message" ? {
          display: "flex", alignItems: "center", padding: "0.3em 0.5em", border: "0.08em solid currentColor", borderRadius: "0.3em",
          justifyContent: { left: "flex-start", center: "center", right: "flex-end" }[element.align],
        } : {}),
      }}
    >
      {isLyrics
        ? <Lyrics slide={isEmpty ? SAMPLE_SLIDE : lyricSlide} withChords={!!element.chords} />
        : isEmpty ? sample : liveText}
    </div>
  );
});
