"use client";

import { memo, useMemo } from "react";
import { cx } from "../cx";
import { isCustomBackground, type LookOption, type Section, type SlideFit } from "../data";
import { slideBackgroundOf } from "../presentation/slideBackground";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { lyricStyleOn } from "../presentation/stage";
import { boxesOnDefaultBackground, onDefaultBackground } from "../sermons/slideDesign";
import type { UseLumen } from "../useLumen";
import type { SlideDisplay } from "./useSermonEditor";

// The look a slide shows: its own background, or the editor's default one.
export function slideLookOf(lumen: UseLumen, display: SlideDisplay, section: Section | null | undefined): LookOption {
  return slideBackgroundOf(section, lumen.allLooks, display.defaultLook);
}

// Whether a background is an imported page or a slide's own picture rather than a shared background.
export const isPageOf = (allLooks: LookOption[]) => (lookId: string) => {
  const lookOption = allLooks.find((candidate) => candidate.id === lookId);
  return !!lookOption && isCustomBackground(lookOption) && !!lookOption.forSlide;
};

// How sermon slides are drawn: black or white by theme, the default lyric style, and text that contrasts with it.
export function useSermonDisplay(lumen: UseLumen): SlideDisplay {
  const { sermonDefaultLook, defaultSongStyle, defaultLyricFamily, sermonTextColor, allLooks, outputAspectRatio } = lumen;
  return useMemo(() => ({
    defaultLook: sermonDefaultLook, lyricStyle: defaultSongStyle.lyricStyle, fontClassName: defaultLyricFamily,
    scale: defaultSongStyle.scale, aspectRatio: outputAspectRatio, textColor: sermonTextColor, adaptTextToTheme: true, canPresent: true,
    isPage: isPageOf(allLooks),
  }), [sermonDefaultLook, defaultSongStyle, defaultLyricFamily, sermonTextColor, allLooks, outputAspectRatio]);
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
  return (
    <SlidePictureView
      look={slideLookOf(lumen, display, section)} aspectRatio={lumen.outputAspectRatio}
      display={display} section={section} slideFit={slideFit} className={className}
    />
  );
}

// Redraws only when its own slide, background or display changes, so editing one slide leaves the others' pictures alone.
const SlidePictureView = memo(function SlidePictureView({ look, aspectRatio, display, section, slideFit, className }: {
  look: LookOption;
  aspectRatio: number | string;
  display: SlideDisplay;
  section: Section;
  slideFit: SlideFit;
  className?: string;
}) {
  const lyricFamily = display.fontClassName;
  const shown = shownSection(section, display);
  return (
    <div
      className={cx("relative overflow-hidden bg-black", lyricFamily, className)}
      style={{ containerType: "size", aspectRatio }}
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
});
