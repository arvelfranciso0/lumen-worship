import type { CSSProperties } from "react";
import { lyricStyleCss, type LookOption, type LyricStyle, type TextAlign } from "../data";
import { WHITE_LOOK } from "../sampleLooks";

// Shared slide layout (sizes as fractions of the surface, never fixed px), used by every surface that renders slide text.

// Width over height of every designed slide; other screen shapes show it centered.
export const SLIDE_ASPECT = 16 / 9;
// Where a designed slide's boxes sit inside a surface of any shape (its parent must be a size container).
export const SLIDE_FRAME_STYLE: CSSProperties = {
  width: "min(100cqw, calc(100cqh * 16 / 9))", height: "min(100cqh, calc(100cqw * 9 / 16))", containerType: "size",
};

// Lyric size, as a percentage of a 16:9 surface's width.
export const STAGE_FONT_SIZE_RATIO = 4.4;
export const STAGE_LINE_HEIGHT = 1.24;
export const STAGE_LETTER_SPACING = "-0.02em";
// Reference caption size, as a fraction of the lyric size above.
export const STAGE_CAPTION_RATIO = 0.3;

// Unit variants spelled out literally since Tailwind can't compile assembled class names.
export const STAGE_CANVAS_BOX =
  "absolute inset-0 flex flex-col items-center justify-center gap-[2.2cqh] p-[8cqh_10cqw] text-center z-[1]";
export const STAGE_LINE_GAP_BOX = "gap-[2.2cqh]";
export const STAGE_CAPTION_EDGE_BOX = "4cqh";
export const STAGE_CANVAS_SCREEN =
  "absolute inset-0 flex flex-col items-center justify-center gap-[2.2vh] p-[8vh_10vw] text-center z-[1]";
export const STAGE_LINE_GAP_SCREEN = "gap-[2.2vh]";
export const STAGE_CAPTION_EDGE_SCREEN = "4vh";

// Lyrics with no color of their own, like Lumen's design: dark on a light background, white on any other.
export function lyricStyleOn(lyricStyle: LyricStyle, look: LookOption): LyricStyle {
  const light = look.id === WHITE_LOOK.id || ("light" in look && !!look.light);
  return lyricStyle.color ? lyricStyle : { ...lyricStyle, color: light ? "#1a1a1a" : "#ffffff" };
}

// Lyric size in pixels on a 1920-wide screen, which is what an outline's pixel width is meant for.
const OUTLINE_REFERENCE_FONT_PX = STAGE_FONT_SIZE_RATIO * 19.2;

// A lyric style's outline: sized in em so it shrinks with the text, and drawn behind the letters so it never thins them.
export function lyricOutlineStyle(lyricStyle: LyricStyle): CSSProperties {
  if (!lyricStyle.outlineWidth) return {};
  const width = (lyricStyle.outlineWidth / OUTLINE_REFERENCE_FONT_PX).toFixed(4) + "em";
  return { WebkitTextStroke: width + " " + (lyricStyle.outlineColor || "rgba(0,0,0,.55)"), paintOrder: "stroke fill" };
}

// Width unit: cqw measures against a preview box, vw against the real screen.
export type StageWidthUnit = "cqw" | "vw";

// How a slide's centered lines and reference caption are laid out; anything unset keeps Lumen's layout.
export type SlideTextLayout = {
  align?: TextAlign;
  lineHeight?: number;
  captionAt?: "top" | "bottom";
  // Multiplies the caption's usual size.
  captionScale?: number;
  // Shown small and raised before the first line.
  verseNumber?: string;
  // Sizes the text by its whole length so it fills the area, never past the chosen size.
  fitToArea?: boolean;
};

// The verse number drawn before a line by CSS, so it stays out of the line's text (and the live box's selection offsets).
export const VERSE_NUMBER_CLASS =
  "before:content-[attr(data-verse-number)] before:text-[0.55em] before:align-super before:mr-[0.3em] before:font-semibold before:opacity-80";

// Characters × size² (size as a share of the width) that fill the text area at Lumen's line height, with room for wrapping.
const AREA_FIT_CAPACITY = 0.44;
// Extra characters counted for each line break, for the space it leaves.
const AREA_FIT_LINE_BREAK = 30;
// How much wider a capital letter is than an average lowercase one.
const CAPITAL_WIDTH = 1.35;
const MIN_AREA_FIT = 0.3;

// A line's length in average lowercase letters, so text in capitals counts as the wider text it is.
function lineWidthInLetters(line: string): number {
  let width = 0;
  for (const letter of line) width += letter !== letter.toLowerCase() ? CAPITAL_WIDTH : 1;
  return width;
}

// Shrinks long lines, by character count, so a wordy verse still fits the surface.
export function fitForLines(lines: string[], scale = 1, layout?: SlideTextLayout): number {
  if (layout?.fitToArea) {
    const characters = lines.reduce((total, line) => total + lineWidthInLetters(line), 0) + Math.max(lines.length - 1, 0) * AREA_FIT_LINE_BREAK;
    if (characters === 0) return 1;
    const lineHeightShare = STAGE_LINE_HEIGHT / (layout.lineHeight ?? STAGE_LINE_HEIGHT);
    const largestPercent = Math.sqrt((AREA_FIT_CAPACITY * lineHeightShare) / characters) * 100;
    return Math.max(MIN_AREA_FIT, Math.min(1, largestPercent / (STAGE_FONT_SIZE_RATIO * scale)));
  }
  const longestLineLength = lines.reduce((maxLength, line) => Math.max(maxLength, line.length), 0);
  return longestLineLength > 200 ? 0.72 : longestLineLength > 150 ? 0.88 : 1;
}

// Follows the width, but never taller than on a 16:9 surface of the same height, so wide screens don't cut lines off.
export function stageFontSize(scale: number, fit: number, unit: StageWidthUnit = "cqw"): string {
  const size = STAGE_FONT_SIZE_RATIO * scale * fit;
  const heightUnit = unit === "vw" ? "vh" : "cqh";
  return "min(" + size + unit + ", " + Math.round(size * SLIDE_ASPECT * 10000) / 10000 + heightUnit + ")";
}

// Merges the operator's lyric style, and the slide's alignment and line spacing, on top of the stage defaults.
export function stageLineStyle(
  lyricStyle: LyricStyle, scale: number, fit: number, unit: StageWidthUnit = "cqw", layout?: SlideTextLayout
): CSSProperties {
  const styleCss = lyricStyleCss(lyricStyle);
  return {
    fontSize: stageFontSize(scale, fit, unit),
    lineHeight: layout?.lineHeight ?? STAGE_LINE_HEIGHT,
    letterSpacing: STAGE_LETTER_SPACING,
    fontWeight: styleCss.fontWeight ?? 600,
    fontStyle: styleCss.fontStyle,
    color: styleCss.color ?? "#fff",
    ...lyricOutlineStyle(lyricStyle),
    // In em, not px, so the halo scales with the surface.
    textShadow: "0 0.047em 0.71em rgba(0,0,0,.55)",
    ...(layout?.align ? { textAlign: layout.align, alignSelf: "stretch" } : {}),
  };
}
