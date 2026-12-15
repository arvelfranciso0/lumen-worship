"use client";

import { memo, type CSSProperties, type Ref } from "react";
import { cx } from "../cx";
import type { HighlightRange, LyricStyle, SlideAnimation, SlideTextBox } from "../data";
import { HighlightedLine } from "./HighlightedLine";
import { SlideCaption } from "./SlideCaption";
import { SlideTextBoxes } from "./SlideTextBoxes";
import {
  fitForLines, stageLineStyle, VERSE_NUMBER_CLASS,
  STAGE_CANVAS_BOX, STAGE_CAPTION_EDGE_BOX, STAGE_LINE_GAP_BOX, type SlideTextLayout,
} from "./stage";

type SlideStageProps = {
  lines: string[];
  lineHighlights?: HighlightRange[][];
  // Bible Compare: the shared verse number, rendered as a superscript.
  compareVerseNumber?: string;
  caption: string;
  lyricStyle: LyricStyle;
  fontClassName: string;
  scale: number;
  // Fades the text out without disturbing layout, and suppresses the caption.
  hidden?: boolean;
  transitionStyle?: CSSProperties;
  transitionKey?: string | number;
  // Live output only: lets the operator select lyric text on the box.
  stageRef?: Ref<HTMLDivElement>;
  selectable?: boolean;
  // Floor for the caption size on small surfaces.
  captionMinFontSize?: string;
  // A designed slide's placed text, shown instead of the centered lines.
  textBoxes?: SlideTextBox[];
  animations?: SlideAnimation[];
  // How far Next has revealed the text boxes; unset shows them all.
  revealStep?: number;
  animate?: boolean;
  // Alignment, spacing, caption place and verse number of the centered lines.
  textLayout?: SlideTextLayout;
};

// The lyric/verse lines and reference caption, sized in container-query units.
export const SlideStage = memo(function SlideStage({
  lines, lineHighlights, compareVerseNumber, caption, lyricStyle, fontClassName, scale,
  hidden = false, transitionStyle, transitionKey, stageRef, selectable = false, captionMinFontSize, textBoxes, animations, revealStep, animate, textLayout,
}: SlideStageProps) {
  if (textBoxes && textBoxes.length > 0) {
    return (
      <div className={cx("absolute inset-0 transition-opacity duration-180 ease-in-out", hidden ? "opacity-0" : "opacity-100")}>
        <SlideTextBoxes key={transitionKey} boxes={textBoxes} animations={animations} revealStep={revealStep} animate={animate} style={transitionStyle} className={fontClassName} />
      </div>
    );
  }
  const fit = fitForLines(lines, scale, textLayout);
  const lineStyle = stageLineStyle(lyricStyle, scale, fit, "cqw", textLayout);
  const hasText = lines.some((line) => line.trim().length > 0);
  const visibleCaption = hidden || !hasText ? "" : caption;

  return (
    <>
      <div
        ref={stageRef}
        className={cx(
          STAGE_CANVAS_BOX, fontClassName,
          "transition-opacity duration-180 ease-in-out",
          hidden ? "opacity-0" : "opacity-100"
        )}
      >
        <div key={transitionKey} style={transitionStyle} className={cx("flex flex-col items-center w-full", STAGE_LINE_GAP_BOX)}>
          {lines.map((line, lineIndex) => (
            // Compare slides are never tagged for selection.
            <div
              key={lineIndex}
              data-line-index={selectable && !compareVerseNumber ? lineIndex : undefined}
              data-verse-number={lineIndex === 0 && !compareVerseNumber ? textLayout?.verseNumber : undefined}
              className={lineIndex === 0 && !compareVerseNumber && textLayout?.verseNumber ? VERSE_NUMBER_CLASS : undefined}
              style={lineStyle}
            >
              {compareVerseNumber && <span className="text-[0.55em] align-super mr-[0.25em]">{compareVerseNumber}</span>}
              <HighlightedLine line={line} highlights={lineHighlights?.[lineIndex]} />
            </div>
          ))}
        </div>
      </div>
      <SlideCaption
        caption={visibleCaption}
        lyricStyle={lyricStyle}
        fontClassName={fontClassName}
        scale={scale}
        fit={fit}
        layout={textLayout}
        minFontSize={captionMinFontSize}
        edge={STAGE_CAPTION_EDGE_BOX}
      />
    </>
  );
}, sameStageProps);

const sameList = <Item,>(first: readonly Item[] | undefined, second: readonly Item[] | undefined) =>
  first === second || (!!first && !!second && first.length === second.length && first.every((item, index) => item === second[index]));

const sameStyle = (first: object | undefined, second: object | undefined) => {
  if (first === second) return true;
  if (!first || !second) return false;
  const firstEntries = Object.entries(first);
  return firstEntries.length === Object.keys(second).length
    && firstEntries.every(([key, value]) => (second as Record<string, unknown>)[key] === value);
};

// Skips a redraw when nothing changed but the identity of rebuilt lines, highlights or styles.
function sameStageProps(previous: SlideStageProps, next: SlideStageProps): boolean {
  for (const key of Object.keys({ ...previous, ...next }) as (keyof SlideStageProps)[]) {
    if (previous[key] === next[key]) continue;
    if (key === "lines" || key === "lineHighlights") { if (!sameList<unknown>(previous[key], next[key])) return false; continue; }
    if (key === "lyricStyle" || key === "transitionStyle" || key === "textLayout") { if (!sameStyle(previous[key], next[key])) return false; continue; }
    return false;
  }
  return true;
}
