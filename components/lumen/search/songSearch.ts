import type { Section, Song } from "../data";

// Lowercases and ignores curly quotes and extra spaces, so typed words match the lyrics.
export function normalizeSearchText(text: string): string {
  return text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
}

// One searchable string per song: title, artist, tags and every lyric line.
export function songSearchTextOf(song: Pick<Song, "title" | "artist" | "tags">, sections: Section[]): string {
  return normalizeSearchText([song.title, song.artist, ...song.tags, ...sections.flatMap((section) => section.lines)].join(" "));
}
