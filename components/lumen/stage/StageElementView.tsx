"use client";

import { memo, useLayoutEffect, useRef } from "react";
import { cx } from "../cx";
import { chordPieces } from "./chordPieces";
import {
  boxBackground, OVERLAY_FONTS, overlayContentOf, overlayTextShadow, STAGE_ELEMENT_CATALOG, type OverlaySettings, type StageElement,
} from "./stageLayout";
import type { StageLine, StageSlide, StageState } from "./stageSnapshot";
import { TIMER_TONE_COLORS, type TimerTone } from "./stageTimer";

function LyricLine({ line, withChords, slideColors }: { line: StageLine; withChords: boolean; slideColors: boolean }) {
  if (slideColors && line.spans?.length) {
    return (
      <div className="min-h-[1.18em]">
        {line.spans.map((span, spanIndex) => <span key={spanIndex} style={{ color: span.color }}>{span.text}</span>)}
      </div>
    );
  }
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

function Lyrics({ slide, withChords, slideColors = false }: { slide: StageSlide | null; withChords: boolean; slideColors?: boolean }) {
  if (!slide) return null;
  return <>{slide.lines.map((line, lineIndex) => <LyricLine key={lineIndex} line={line} withChords={withChords} slideColors={slideColors} />)}</>;
}

const SAMPLE_SLIDE: StageSlide = {
  label: "Verse 1",
  lines: [
    { text: "Amazing grace how sweet the sound", chords: [{ at: 0, chord: "G" }, { at: 14, chord: "C" }, { at: 28, chord: "G" }] },
    { text: "That saved a wretch like me", chords: [{ at: 18, chord: "D" }] },
  ],
};

const SAMPLE_VERSE: StageSlide = {
  label: "v16", lines: [{ text: "For God so loved the world, that he gave his only begotten Son", chords: [] }],
};

const SAMPLE_SERMON: StageSlide = {
  label: "1", lines: [{
    text: "Grace changes everything", chords: [],
    spans: [{ text: "Grace ", color: "#facc15" }, { text: "changes everything", color: "#ffffff" }],
  }],
};

const SAMPLE_LYRICS: Partial<Record<StageElement["kind"], StageSlide>> = { verse: SAMPLE_VERSE, sermonText: SAMPLE_SERMON };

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
    case "reference":
    case "sermonTitle": return state.songTitle;
    default: return null;
  }
}

// How an overlay piece looks: its font, shadow and bar, centred in its box as on the OBS page.
function overlayStyle(element: StageElement, overlay: OverlaySettings): React.CSSProperties {
  return {
    display: "flex", flexDirection: "column", justifyContent: "safe center",
    fontFamily: OVERLAY_FONTS.find((font) => font.id === overlay.font)?.stack,
    textShadow: overlayTextShadow(overlay),
    ...(element.box ? { background: boxBackground(element.box), padding: "0.15em 0.5em", borderRadius: "0.12em" } : {}),
  };
}

// One piece of a stage layout, drawn like the stage page; shows sample text when there is nothing live.
// timerText and timerTone matter only to the Countdown piece; pass them to it alone so other pieces don't redraw each second.
// overlay is set for a livestream overlay's pieces; sample is false where live content alone should show.
export const StageElementView = memo(function StageElementView({
  element, state, clock, timerText = "", timerTone = "normal", overlay, sample: showSample = true,
}: {
  element: StageElement; state: StageState; clock: string; timerText?: string; timerTone?: TimerTone; overlay?: OverlaySettings; sample?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  // On an overlay, song pieces stay empty during a verse and Bible pieces during a song.
  const pieceContent = overlay ? overlayContentOf(element.kind) : null;
  const otherContent = !!pieceContent && pieceContent !== state.contentKind;
  const liveText = otherContent ? "" : textFor(element, state, clock, timerText);
  const color = element.kind === "timer" && timerTone !== "normal" ? TIMER_TONE_COLORS[timerTone] : element.color;
  const isLyrics = element.kind === "currentLyrics" || element.kind === "nextLyrics" || element.kind === "verse" || element.kind === "sermonText";
  const lyricSlide = otherContent ? null : element.kind === "nextLyrics" ? state.next : isLyrics ? state.current : null;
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

  if (isEmpty && !showSample) return null;

  return (
    <div
      ref={boxRef}
      className={cx("absolute inset-0 overflow-hidden font-semibold leading-[1.18] text-left", overlay && "*:shrink-0")}
      style={{
        color, textAlign: element.align, opacity: isEmpty ? 0.45 : 1,
        ...(element.kind === "timer" ? { fontVariantNumeric: "tabular-nums" } : {}),
        ...(overlay ? overlayStyle(element, overlay) : {}),
        ...(element.kind === "message" ? {
          display: "flex", alignItems: "center", padding: "0.3em 0.5em", border: "0.08em solid currentColor", borderRadius: "0.3em",
          justifyContent: { left: "flex-start", center: "center", right: "flex-end" }[element.align],
        } : {}),
      }}
    >
      {isLyrics
        ? (
          <Lyrics
            slide={isEmpty ? SAMPLE_LYRICS[element.kind] ?? SAMPLE_SLIDE : lyricSlide}
            withChords={!!element.chords}
            slideColors={!!element.slideColors}
          />
        )
        : isEmpty ? sample : liveText}
    </div>
  );
});
