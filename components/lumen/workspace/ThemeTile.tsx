"use client";

import { cx } from "../cx";
import { fontClassOf, type LookOption, type SongStyle } from "../data";
import { LookBackground } from "../presentation/LookBackground";

// A theme in the Design tab's gallery (small) or its More menu (large): its background with "Aa" in its font and colors.
export function ThemeTile({ name, hint, look, style, active, onPick, size }: {
  name: string; hint?: string; look: LookOption; style: SongStyle; active: boolean; onPick: () => void; size: "small" | "large";
}) {
  const { bold, italic, color, outlineWidth = 0, outlineColor } = style.lyricStyle;
  const darkText = (color || "").toLowerCase() === "#1a1a1a";
  return (
    <button
      onClick={onPick}
      aria-pressed={active}
      aria-label={"Theme " + name}
      title={hint ?? name}
      className={cx(
        "relative flex-none aspect-video rounded-1 overflow-hidden border cursor-pointer p-0 bg-panel2 flex flex-col items-center justify-center",
        size === "small" ? "h-[51px] snap-start" : "w-full",
        active ? "border-accent ring-2 ring-accent" : "border-border hover:border-border2"
      )}
    >
      <LookBackground look={look} preview />
      <span
        className={cx("relative leading-none", fontClassOf(style.font), size === "small" ? "text-[17px]" : "text-[26px]")}
        style={{
          color: color || "#ffffff", fontWeight: bold ? 700 : 500, fontStyle: italic ? "italic" : "normal",
          WebkitTextStroke: outlineWidth > 0 ? Math.min(outlineWidth, 1.5) / 2 + "px " + (outlineColor || "#000000") : undefined,
          paintOrder: "stroke fill",
        }}
      >
        Aa
      </span>
      <span className={cx("relative mt-0.5", darkText ? "text-[#1a1a1a]/75" : "text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,.8)]", size === "small" ? "text-[8.5px]" : "text-[11px]")}>
        {name}
      </span>
    </button>
  );
}
