import type { LineupEntry } from "../data";
import { isSermonSongId } from "../sermons/sermons";
import { isLineupHeading } from "../song/lineupItems";

// "3 songs · 1 sermon · 2 items" for what a lineup shows; deleted songs and headings aren't counted.
export function lineupCountLabel(entries: LineupEntry[], hasSong: (songId: string) => boolean): string {
  const shown = entries.filter((entry) => !isLineupHeading(entry) && hasSong(entry.songId));
  const itemCount = shown.filter((entry) => entry.item).length;
  const sermonCount = shown.filter((entry) => isSermonSongId(entry.songId)).length;
  const songCount = shown.length - itemCount - sermonCount;
  return [
    // "0 songs" only shows when the lineup is empty.
    ...(songCount > 0 || shown.length === 0 ? [songCount === 1 ? "1 song" : songCount + " songs"] : []),
    ...(sermonCount > 0 ? [sermonCount === 1 ? "1 sermon" : sermonCount + " sermons"] : []),
    ...(itemCount > 0 ? [itemCount === 1 ? "1 item" : itemCount + " items"] : []),
  ].join(" · ");
}
