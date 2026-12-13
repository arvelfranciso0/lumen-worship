"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "../cx";
import { LYRIC_FONTS, type SlideAnimation, type SlideTextBox } from "../data";
import {
  animationCss, animationsOf, boxStatesAt, buildTimeline, movesOutside, playingStyle,
  type BoxState, type ElementState, type TextPart, type TextToken,
} from "../sermons/slideAnimation";

// A designed slide's text boxes, sized in container-query units so they scale with whatever box holds them.
// revealStep shows the slide after that many Next presses; leave it out to show every word.
export function SlideTextBoxes({ boxes, animations, revealStep, animate = false, className, style }: {
  boxes: SlideTextBox[]; animations?: SlideAnimation[]; revealStep?: number; animate?: boolean; className?: string; style?: CSSProperties;
}) {
  const timeline = useMemo(() => buildTimeline(boxes, animationsOf({ textBoxes: boxes, animations })), [boxes, animations]);
  // Only a step reached by going forward plays; coming back, or opening mid-slide, shows it finished.
  const [seen, setSeen] = useState({ step: revealStep, play: animate && revealStep === 0 });
  if (seen.step !== revealStep) {
    setSeen({ step: revealStep, play: animate && revealStep !== undefined && seen.step !== undefined && revealStep > seen.step });
  }
  const play = seen.step === revealStep ? seen.play : false;
  const states = revealStep === undefined ? null : boxStatesAt(boxes, timeline, revealStep, play);
  return (
    <div className={cx("absolute inset-0 pointer-events-none", className)} style={{ containerType: "size", ...style }}>
      {boxes.map((box) => {
        const state = states?.get(box.id);
        const playingHere = !!state && hasPlaying(state);
        return <SlideTextBoxView key={box.id + (playingHere ? "@" + revealStep : "")} box={box} state={state} />;
      })}
    </div>
  );
}

function hasPlaying(state: BoxState): boolean {
  return [state.box, ...state.lines, ...state.words, ...state.letters].some((element) => element.playing.length > 0)
    || state.blanks.some((blank) => blank.playing);
}

function elementStyle(element: ElementState | undefined): CSSProperties {
  if (!element) return {};
  return {
    ...(playingStyle(element.playing) as CSSProperties),
    ...(element.hidden ? { visibility: "hidden" } : {}),
    ...(element.dimColor ? { color: element.dimColor } : {}),
  };
}

// One text box; state says what's showing and playing, and leaving it out shows the whole box still.
export function SlideTextBoxView({ box, state }: { box: SlideTextBox; state?: BoxState }) {
  const fontClassName = box.font ? LYRIC_FONTS.find((font) => font.id === box.font)?.className : undefined;
  const lines = state?.layout.lines ?? null;
  const unitsMove = !!state && [...state.lines, ...state.words, ...state.letters].some((element) => movesOutside(element.playing));
  return (
    <div
      className={cx(
        "absolute flex flex-col justify-center whitespace-pre-wrap wrap-break-word leading-[1.15]",
        unitsMove ? "overflow-visible" : "overflow-hidden", fontClassName
      )}
      style={{
        left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%",
        fontSize: box.fontSize + "cqh", color: box.color, textAlign: box.align,
        fontWeight: box.bold ? 700 : 400, fontStyle: box.italic ? "italic" : "normal",
        textShadow: "0 0.03em 0.15em rgba(0,0,0,.45)",
        ...elementStyle(state?.box),
      }}
    >
      <div>
        {lines && state
          ? lines.map((tokens, lineIndex) => (
            <div key={lineIndex} style={elementStyle(state.lines[lineIndex])}>
              {tokens.length > 0 ? tokens.map((token, tokenIndex) => <Token key={tokenIndex} token={token} box={box} state={state} />) : "​"}
            </div>
          ))
          : <StillText box={box} />}
      </div>
    </div>
  );
}

// The box's text with every blank filled, for thumbnails and the designer.
function StillText({ box }: { box: SlideTextBox }) {
  return (
    <>
      {box.text.split("\n").map((line, lineIndex) => (
        <div key={lineIndex}>{line ? <Parts parts={partsOfLine(line)} box={box} /> : "​"}</div>
      ))}
    </>
  );
}

function partsOfLine(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let lastEnd = 0;
  for (const match of line.matchAll(/\[\[([^[\]\n]+?)\]\]/g)) {
    const start = match.index ?? 0;
    if (start > lastEnd) parts.push({ text: line.slice(lastEnd, start), blankIndex: null, letterStart: 0 });
    parts.push({ text: match[1], blankIndex: 0, letterStart: 0 });
    lastEnd = start + match[0].length;
  }
  if (lastEnd < line.length) parts.push({ text: line.slice(lastEnd), blankIndex: null, letterStart: 0 });
  return parts;
}

function Token({ token, box, state }: { token: TextToken; box: SlideTextBox; state: BoxState }) {
  const parts = <Parts parts={token.parts} box={box} state={state} splitLetters={!token.space && state.splitLetters} />;
  if (token.space || !state.splitWords) return parts;
  return <span className="inline-block" style={elementStyle(state.words[token.wordIndex])}>{parts}</span>;
}

function Parts({ parts, box, state, splitLetters = false }: { parts: TextPart[]; box: SlideTextBox; state?: BoxState; splitLetters?: boolean }) {
  return (
    <>
      {parts.map((part, partIndex) => {
        const content: ReactNode = splitLetters
          ? Array.from(part.text).map((letter, letterIndex) => (
            <span key={letterIndex} className="inline-block" style={elementStyle(state?.letters[part.letterStart + letterIndex])}>{letter}</span>
          ))
          : part.text;
        if (part.blankIndex === null) return <span key={partIndex}>{content}</span>;
        const blank = state?.blanks[part.blankIndex];
        const filled = blank ? blank.filled : true;
        return (
          <span
            key={partIndex + (filled ? "-filled" : "-empty")}
            className="inline-block underline decoration-[0.06em] underline-offset-[0.18em]"
            style={{
              textDecorationColor: box.color,
              textDecorationSkipInk: "none",
              color: filled ? undefined : "transparent",
              textShadow: filled ? undefined : "none",
              ...(blank?.playing ? { animation: animationCss(blank.playing).animation } : {}),
            }}
          >
            {content}
          </span>
        );
      })}
    </>
  );
}
