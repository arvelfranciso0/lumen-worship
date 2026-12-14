"use client";

import { useMemo } from "react";
import { cx } from "../cx";
import type { LookOption, Section, SlideFit } from "../data";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { lyricStyleOn } from "../presentation/stage";
import { boxesOnDefaultBackground, onDefaultBackground } from "../sermons/slideDesign";
import type { UseLumen } from "../useLumen";
import type { SlideDisplay } from "./useSermonEditor";

// The look a slide shows: its own background, or the editor's default one.
export function slideLookOf(lumen: UseLumen, display: SlideDisplay, section: Section | null | undefined): LookOption {
  return (section?.lookId && lumen.allLooks.find((lookOption) => lookOption.id === section.lookId)) || display.defaultLook;
}

// How sermon slides are drawn: black or white by theme, the default lyric style, and text that contrasts with it.
export function useSermonDisplay(lumen: UseLumen): SlideDisplay {
  const { sermonDefaultLook, defaultSongStyle, defaultLyricFamily, sermonTextColor } = lumen;
  return useMemo(() => ({
    defaultLook: sermonDefaultLook, lyricStyle: defaultSongStyle.lyricStyle, fontClassName: defaultLyricFamily,
    scale: defaultSongStyle.scale, textColor: sermonTextColor, adaptTextToTheme: true, canPresent: true,
  }), [sermonDefaultLook, defaultSongStyle, defaultLyricFamily, sermonTextColor]);
}

// The slide as drawn, with text swapped to contrast with the theme's default background where the display asks for it.
export function shownSection(section: Section, display: SlideDisplay): Section {
  if (!display.adaptTextToTheme) return section;
  return display.boxTextColor
    ? boxesOnDefaultBackground(section, display.boxTextColor)
    : onDefaultBackground(section, display.textColor);
}

// A still picture of one sermon slide, as the audience would see it, at any size.
export function SlidePicture({ lumen, display, section, slideFit, className }: {
  lumen: UseLumen;
  display: SlideDisplay;
  section: Section;
  slideFit: SlideFit;
  className?: string;
}) {
  const lyricFamily = display.fontClassName;
  const shown = shownSection(section, display);
  const look = slideLookOf(lumen, display, section);
  return (
    <div
      className={cx("relative overflow-hidden bg-black", lyricFamily, className)}
      style={{ containerType: "size", aspectRatio: lumen.outputAspectRatio }}
    >
      <LookBackground look={look} preview slideFit={slideFit} />
      <SlideStage
        lines={shown.lines}
        caption={shown.caption ?? ""}
        lyricStyle={lyricStyleOn(display.lyricStyle, look)}
        fontClassName={lyricFamily}
        scale={display.scale}
        textBoxes={shown.textBoxes}
        animations={shown.animations}
      />
    </div>
  );
}
