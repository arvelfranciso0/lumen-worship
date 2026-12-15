"use client";

import { cx } from "../cx";
import type { LyricStyle } from "../data";
import { lyricOutlineStyle, stageFontSize, STAGE_CAPTION_RATIO, type SlideTextLayout, type StageWidthUnit } from "./stage";

type SlideCaptionProps = {
  caption: string;
  lyricStyle: LyricStyle;
  fontClassName: string;
  // The lyric size it's measured from.
  scale: number;
  fit: number;
  unit?: StageWidthUnit;
  layout?: SlideTextLayout;
  // Distance from the top or bottom edge of the surface, as a CSS length.
  edge: string;
  // Floor for the computed size, as a CSS length.
  minFontSize?: string;
};

const CAPTION_JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end", justify: "justify-start" } as const;

// The Bible reference shown under (or above) the verse ("PSA 23:2 KJV"), styled to match the operator's lyric style.
export function SlideCaption({ caption, lyricStyle, fontClassName, scale, fit, unit = "cqw", layout, edge, minFontSize }: SlideCaptionProps) {
  if (!caption) return null;

  // A verse sized to fit its area keeps its reference at the chosen size.
  const baseFontSize = stageFontSize(scale, layout?.fitToArea ? 1 : fit, unit);
  const scaledFontSize = "calc(" + baseFontSize + " * " + STAGE_CAPTION_RATIO * (layout?.captionScale ?? 1) + ")";
  const fontSize = minFontSize ? "max(" + scaledFontSize + ", " + minFontSize + ")" : scaledFontSize;
  return (
    <div
      className={cx("absolute inset-x-0 flex z-2 pointer-events-none px-[6%]", CAPTION_JUSTIFY[layout?.align ?? "center"])}
      style={layout?.captionAt === "top" ? { top: edge } : { bottom: edge }}
    >
      <span
        className={cx(fontClassName, "truncate")}
        style={{
          fontSize,
          fontWeight: lyricStyle.bold ? 700 : undefined,
          fontStyle: lyricStyle.italic ? "italic" : undefined,
          // Defaults to white, matching how the stage lines default an unset color.
          color: lyricStyle.color || "#fff",
          ...lyricOutlineStyle(lyricStyle),
        }}
      >
        {caption}
      </span>
    </div>
  );
}
