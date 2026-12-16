"use client";

import { cx } from "../cx";
import { fontClassOf, LYRIC_FONTS, type LookOption, type SongStyle } from "../data";
import { LookBackground } from "../presentation/LookBackground";

// A template's picture: its background (moving while the pointer is over it) with a sample line in its lyric style.
export function TemplatePicture({ look, style, sample, moving, textSize = 15 }: { look: LookOption; style: SongStyle; sample: string; moving: boolean; textSize?: number }) {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const lightLook = "light" in look && !!look.light;
  return (
    <>
      <LookBackground look={look} preview={!moving} />
      <span
        className={cx("relative flex-1 flex items-center justify-center px-[6%] text-center leading-tight", fontClassOf(style.font))}
        style={{
          color: color || (lightLook ? "#1a1a1a" : "#ffffff"), fontWeight: bold ? 700 : 500, fontStyle: italic ? "italic" : "normal",
          fontSize: Math.round(textSize * Math.min(style.scale, 1.2)) + "px",
          WebkitTextStroke: outlineWidth > 0 ? (Math.min(outlineWidth, 1.5) / 2) * (textSize / 15) + "px " + (outlineColor || "#000000") : undefined,
          paintOrder: "stroke fill", textShadow: outlineWidth > 0 ? undefined : "0 1px 3px rgba(0,0,0,.6)",
        }}
      >
        {sample}
      </span>
    </>
  );
}

export const PICTURE_CLASS = "relative w-full aspect-video overflow-hidden border cursor-pointer p-0 bg-black flex flex-col";

export const fontName = (fontId: string) => LYRIC_FONTS.find((font) => font.id === fontId)?.name ?? fontId;
