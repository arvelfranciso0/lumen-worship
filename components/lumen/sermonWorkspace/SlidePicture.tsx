"use client";

import { cx } from "../cx";
import type { LookOption, Section, SlideFit } from "../data";
import { LookBackground } from "../presentation/LookBackground";
import { SlideStage } from "../presentation/SlideStage";
import { onDefaultBackground } from "../sermons/slideDesign";
import type { UseLumen } from "../useLumen";

// The look a sermon slide shows: its own background, or black (white in light mode).
export function slideLookOf(lumen: UseLumen, section: Section | null | undefined): LookOption {
  return (section?.lookId && lumen.allLooks.find((lookOption) => lookOption.id === section.lookId)) || lumen.sermonDefaultLook;
}

// A still picture of one sermon slide, as the audience would see it, at any size.
export function SlidePicture({ lumen, section, slideFit, className }: {
  lumen: UseLumen;
  section: Section;
  slideFit: SlideFit;
  className?: string;
}) {
  const { state, lyricFamily, outputAspectRatio, sermonTextColor } = lumen;
  const shown = onDefaultBackground(section, sermonTextColor);
  return (
    <div
      className={cx("relative overflow-hidden bg-black", lyricFamily, className)}
      style={{ containerType: "size", aspectRatio: outputAspectRatio }}
    >
      <LookBackground look={slideLookOf(lumen, section)} preview slideFit={slideFit} />
      <SlideStage
        lines={shown.lines}
        caption={shown.caption ?? ""}
        lyricStyle={state.lyricStyle}
        fontClassName={lyricFamily}
        scale={state.scale}
        textBoxes={shown.textBoxes}
        animations={shown.animations}
      />
    </div>
  );
}
