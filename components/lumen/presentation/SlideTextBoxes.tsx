"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cx } from "../cx";
import type { CharStyle, SlideAnimation, SlideTextBox } from "../data";
import {
  animationCss, animationsOf, boxStatesAt, buildTimeline, mediaScheduleOf, movesOutside, playingStyle, textLayout,
  type BoxState, type ElementState, type TextPart, type TextToken,
} from "../sermons/slideAnimation";
import { LINE_BREAK, lineStarts, listMarkers, ownStyleAt, paragraphsOf, segmentsOf } from "../sermons/richText";
import { boxCharStyle, boxTextCss, fontClassOfStyle, MARKER_CLASS, paragraphCss, runCss, textFlowCss } from "./richTextCss";
import { hasShape } from "../sermons/slideShapes";
import { shapeTextPadding, SlideImageView, SlideShapeLayer, SlideTableView, VERTICAL_ALIGNMENT } from "./SlideShapeLayer";
import { useShrinkToFit } from "./useShrinkToFit";
import { SLIDE_FRAME_STYLE } from "./stage";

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
      <div className="absolute inset-0 m-auto overflow-hidden" style={SLIDE_FRAME_STYLE}>
        {boxes.map((box) => {
          const state = states?.get(box.id);
          const playKey = state && hasPlaying(state) ? "@" + revealStep : "";
          // A picture or video box keeps its element, so an emphasis doesn't restart its video; its animations restart instead.
          if (box.image) return <SlideTextBoxView key={box.id} box={box} state={state} playKey={playKey} />;
          return <SlideTextBoxView key={box.id + playKey} box={box} state={state} />;
        })}
      </div>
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
    ...(element.look as CSSProperties | undefined),
    ...(element.hidden ? { visibility: "hidden" } : {}),
    ...(element.textColor ? { color: element.textColor } : {}),
  };
}

const changesShape = (element: ElementState) => !!(element.look?.rotate || element.look?.scale);

// One text box; state says what's showing and playing, and leaving it out shows the whole box still.
// Memoized, so typing in one box leaves the slide's other boxes alone.
export const SlideTextBoxView = memo(function SlideTextBoxView({ box, state, playKey }: { box: SlideTextBox; state?: BoxState; playKey?: string }) {
  const base = boxCharStyle(box);
  const fontClassName = fontClassOfStyle(base);
  const unitsMove = !!state && [...state.lines, ...state.words, ...state.letters]
    .some((element) => movesOutside(element.playing) || changesShape(element));
  const textRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!playKey) return;
    for (const animation of textRef.current?.getAnimations() ?? []) { animation.cancel(); animation.play(); }
  }, [playKey]);
  const fitFrameRef = useRef<HTMLDivElement>(null);
  const fitContentRef = useRef<HTMLDivElement>(null);
  const writtenText = !box.image && !box.table;
  useShrinkToFit(fitFrameRef, fitContentRef, box, writtenText);
  const shaped = hasShape(box);
  return (
    <div
      className="absolute"
      style={{
        left: box.x + "%", top: box.y + "%", width: box.w + "%", height: box.h + "%",
        transform: box.rotation ? "rotate(" + box.rotation + "deg)" : undefined,
      }}
    >
      <div
        ref={textRef}
        className={cx("absolute inset-0 leading-[1.15]", fontClassName)}
        style={{ ...boxTextCss(base, shaped || !!box.table), textAlign: box.align, ...elementStyle(state?.box) }}
      >
        {shaped && <SlideShapeLayer box={box} />}
        {box.image ? <SlideImageView box={box} schedule={mediaScheduleOf(state?.box)} /> : box.table ? <SlideTableView box={box} /> : (
          <div
            ref={fitFrameRef}
            className={cx(
              "absolute inset-0 flex flex-col whitespace-pre-wrap wrap-break-word",
              unitsMove ? "overflow-visible" : "overflow-hidden"
            )}
            style={{ ...shapeTextPadding(box), justifyContent: VERTICAL_ALIGNMENT[box.verticalAlign ?? "middle"] }}
          >
            <BoxText box={box} state={state} contentRef={fitContentRef} />
          </div>
        )}
      </div>
    </div>
  );
});

type TextContext = { box: SlideTextBox; base: CharStyle; shadowless: boolean; state?: BoxState; dimmed: boolean };

// The box's lines as paragraphs, with their bullets, and every word in its own formatting.
function BoxText({ box, state, contentRef }: { box: SlideTextBox; state?: BoxState; contentRef?: RefObject<HTMLDivElement | null> }) {
  const layout = useMemo(() => state?.layout ?? textLayout(box.text), [state?.layout, box.text]);
  const formats = paragraphsOf(box);
  const markers = listMarkers(formats);
  const base = boxCharStyle(box);
  const starts = lineStarts(box.text);
  const shadowless = hasShape(box);
  return (
    <div ref={contentRef} style={textFlowCss(box)}>
      {layout.lines.map((tokens, lineIndex) => {
        const lineState = state?.lines[lineIndex];
        const context: TextContext = { box, base, shadowless, state, dimmed: !!(state?.box.recolor || lineState?.recolor) };
        const marker = tokens.length > 0 ? markers[lineIndex] : "";
        const markerStyle = { ...base, ...ownStyleAt(box.runs, starts[lineIndex] ?? 0) };
        const endsWithBreak = box.text.split("\n")[lineIndex]?.endsWith(LINE_BREAK) ?? false;
        return (
          <div
            key={lineIndex}
            data-marker={marker || undefined}
            className={marker ? MARKER_CLASS : undefined}
            style={{ ...paragraphCss(formats[lineIndex] ?? {}, box, markerStyle.color), ...elementStyle(lineState) }}
          >
            {tokens.length > 0 ? tokens.map((token, tokenIndex) => <Token key={tokenIndex} token={token} context={context} />) : "\u200b"}
            {endsWithBreak && "\u200b"}
          </div>
        );
      })}
    </div>
  );
}

// Line breaks inside a paragraph draw as new lines in the box's pre-wrapped text.
const shownText = (text: string) => text.replace(/\u000b/g, "\n");

function Token({ token, context }: { token: TextToken; context: TextContext }) {
  const { state } = context;
  const word = !token.space && state?.splitWords ? state.words[token.wordIndex] : undefined;
  const wordContext = word?.recolor ? { ...context, dimmed: true } : context;
  const parts = <Parts parts={token.parts} context={wordContext} splitLetters={!token.space && !!state?.splitLetters} />;
  if (token.space || !state?.splitWords) return parts;
  return <span className="inline-block" style={elementStyle(word)}>{parts}</span>;
}

// A part's letters in their runs' formatting; split letters each get a span of their own.
function StyledText({ part, context, splitLetters }: { part: TextPart; context: TextContext; splitLetters: boolean }) {
  const { box, base, shadowless, state, dimmed } = context;
  const styleOf = (own: CharStyle) => runCss(own, base, shadowless, dimmed);
  if (splitLetters) {
    let textIndex = part.textStart;
    return (
      <>
        {Array.from(part.text).map((letter, letterIndex) => {
          const own = ownStyleAt(box.runs, textIndex);
          textIndex += letter.length;
          return (
            <span key={letterIndex} className={cx("inline-block", fontClassOfStyle(own))} style={{ ...styleOf(own), ...elementStyle(state?.letters[part.letterStart + letterIndex]) }}>
              {shownText(letter)}
            </span>
          );
        })}
      </>
    );
  }
  const segments = segmentsOf(box.runs, part.textStart, part.textStart + part.text.length);
  return (
    <>
      {segments.map((segment) => (
        <span key={segment.start} className={fontClassOfStyle(segment.style)} style={styleOf(segment.style)}>
          {shownText(part.text.slice(segment.start - part.textStart, segment.end - part.textStart))}
        </span>
      ))}
    </>
  );
}

function Parts({ parts, context, splitLetters = false }: { parts: TextPart[]; context: TextContext; splitLetters?: boolean }) {
  const { box, state } = context;
  return (
    <>
      {parts.map((part, partIndex) => {
        const content: ReactNode = <StyledText part={part} context={context} splitLetters={splitLetters} />;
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
