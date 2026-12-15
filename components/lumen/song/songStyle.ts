import type { LyricFontId, SongStyle } from "../data";
import { clampOutlineWidth, LYRIC_SCALE_MAX, LYRIC_SCALE_MIN } from "../layout/mainPanelStyleControls.ts";

// Lumen's own design, used by every song without its own.
export const SYSTEM_SONG_STYLE: SongStyle = {
  font: "sans", lyricStyle: { bold: false, italic: false, outlineWidth: 0 }, scale: 1, lookId: "aurora",
};

export function sameSongStyle(first: SongStyle, second: SongStyle): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value);

// Validates a design read from a file; null when it isn't one.
export function cleanSongStyle(value: unknown): SongStyle | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const font = typeof record.font === "string" && /^[a-z]{2,20}$/.test(record.font) ? record.font as LyricFontId : null;
  const lyric = (record.lyricStyle && typeof record.lyricStyle === "object" ? record.lyricStyle : {}) as Record<string, unknown>;
  const scale = typeof record.scale === "number" && Number.isFinite(record.scale) ? record.scale : 1;
  const outlineWidth = typeof lyric.outlineWidth === "number" && Number.isFinite(lyric.outlineWidth) ? lyric.outlineWidth : 0;
  if (!font || typeof record.lookId !== "string" || !record.lookId) return null;
  return {
    font,
    lyricStyle: {
      bold: lyric.bold === true, italic: lyric.italic === true,
      ...(isColor(lyric.color) ? { color: lyric.color } : {}),
      ...(isColor(lyric.outlineColor) ? { outlineColor: lyric.outlineColor } : {}),
      outlineWidth: clampOutlineWidth(outlineWidth),
    },
    scale: Math.min(LYRIC_SCALE_MAX, Math.max(LYRIC_SCALE_MIN, scale)),
    lookId: record.lookId,
  };
}
