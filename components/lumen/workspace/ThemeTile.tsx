"use client";

import { cx } from "../cx";
import { fontClassOf, type LookOption, type SongStyle } from "../data";
import { LookBackground } from "../presentation/LookBackground";
import type { ColorScheme } from "../sermons/themeColors";

// A theme in the Design tab, like PowerPoint's: its background with "Aa" in its font and a strip of its accent colors.
export function ThemeTile({ name, hint, look, style, colors, active, onPick, size }: {
  name: string; hint?: string; look: LookOption; style: SongStyle; colors: ColorScheme; active: boolean; onPick: () => void; size: "small" | "large";
}) {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const lightLook = "light" in look && !!look.light;
  return (
    <button
      onClick={onPick}
      aria-pressed={active}
      aria-label={"Theme " + name}
      title={hint ?? name}
      className={cx(
        "relative flex-none aspect-video rounded-1 overflow-hidden border cursor-pointer p-0 bg-panel2 flex flex-col",
        size === "small" ? "h-[51px] snap-start" : "w-full",
        active ? "border-accent ring-2 ring-accent" : "border-border hover:border-border2"
      )}
    >
      <LookBackground look={look} preview />
      <span
        className={cx("relative flex-1 flex items-center leading-none", size === "small" ? "px-1.5 text-[17px]" : "px-2.5 text-[26px]", fontClassOf(style.font))}
        style={{
          color: color || (lightLook ? "#1a1a1a" : "#ffffff"), fontWeight: bold ? 700 : 500, fontStyle: italic ? "italic" : "normal",
          WebkitTextStroke: outlineWidth > 0 ? Math.min(outlineWidth, 1.5) / 2 + "px " + (outlineColor || "#000000") : undefined,
          paintOrder: "stroke fill",
        }}
      >
        Aa
      </span>
      <span aria-hidden="true" className={cx("relative flex gap-px", size === "small" ? "h-1.5 mx-1.5 mb-1.5" : "h-2.5 mx-2.5 mb-2")}>
        {colors.accents.map((accent) => <span key={accent} className="flex-1" style={{ background: accent }} />)}
      </span>
      {size === "large" && (
        <span className={cx("relative px-2.5 pb-1.5 text-left text-[11px]", lightLook ? "text-[#1a1a1a]/75" : "text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,.8)]")}>
          {name}
        </span>
      )}
    </button>
  );
}
