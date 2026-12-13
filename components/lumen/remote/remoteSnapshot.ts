// Builds the plain data sent to phone remotes: live state and browse lists.

import type { BibleBook, DownloadedBibleTranslation, Lineup, Sermon, Song } from "../data";
import { sermonSubtitle, sortSermons } from "../sermons/sermons.ts";
import { formatVerseLabel } from "../song/navigation.ts";

const PREVIEW_LENGTH = 70;

type SlideLike = { label: string; lines: string[] };

export type RemoteLiveState = {
  mode: "songs" | "bible" | "lineups";
  title: string;
  subtitle: string;
  current: { label: string; lines: string[] } | null;
  next: { label: string; lines: string[] } | null;
  slideIndex: number;
  slides: { label: string; preview: string }[];
  blank: boolean;
  black: boolean;
  liveSongId: string | null;
  liveLineupId: string | null;
  liveEntryId: string | null;
  bibleBook: string | null;
  bibleChapter: number | null;
  translation: string;
};

function previewOf(lines: string[]): string {
  const firstLine = lines.find((line) => line.trim().length > 0)?.trim() ?? "";
  return firstLine.length > PREVIEW_LENGTH ? firstLine.slice(0, PREVIEW_LENGTH - 1) + "…" : firstLine;
}

function slideSummary(slide: SlideLike | undefined) {
  return slide ? { label: slide.label, lines: slide.lines } : null;
}

export function buildRemoteLiveState(input: {
  mode: RemoteLiveState["mode"];
  title: string;
  subtitle: string;
  slides: SlideLike[];
  idx: number;
  next: SlideLike | undefined;
  blank: boolean;
  black: boolean;
  songId: string;
  liveLineupId: string | null;
  liveEntryId: string | null;
  book: string;
  chapter: number;
  translation: string;
}): RemoteLiveState {
  const bible = input.mode === "bible";
  return {
    mode: input.mode,
    title: input.title,
    subtitle: input.subtitle,
    current: slideSummary(input.slides[input.idx]),
    next: slideSummary(input.next),
    slideIndex: input.idx,
    slides: input.slides.map((slide) => ({ label: slide.label, preview: previewOf(slide.lines) })),
    blank: input.blank,
    black: input.black,
    liveSongId: bible ? null : input.songId,
    liveLineupId: input.mode === "lineups" ? input.liveLineupId : null,
    liveEntryId: input.mode === "lineups" ? input.liveEntryId : null,
    bibleBook: bible ? input.book : null,
    bibleChapter: bible ? input.chapter : null,
    translation: input.translation,
  };
}

export function buildRemoteSongList(songs: Song[]) {
  return songs
    .map((song) => ({ id: song.id, title: song.title, artist: song.artist }))
    .sort((first, second) => first.title.localeCompare(second.title));
}

// Sermons for a phone, newest first, with the preacher, date and series underneath.
export function buildRemoteSermonList(sermons: Sermon[]) {
  return sortSermons(sermons).map((sermon) => ({ id: sermon.id, title: sermon.title || "Untitled sermon", subtitle: sermonSubtitle(sermon) }));
}

export function buildRemoteLineupList(lineups: Lineup[], findSong: (songId: string) => Song | undefined) {
  return lineups.map((lineup) => ({
    id: lineup.id,
    name: lineup.name,
    entries: lineup.entries.map((entry) => ({
      id: entry.id,
      title: findSong(entry.songId)?.title ?? "Missing song",
      kind: entry.item?.type ?? "song",
    })),
  }));
}

export function buildRemoteBibleBooks(books: BibleBook[]) {
  return books.map((book) => ({
    name: book.name,
    testament: book.testament,
    chapters: book.chapters.map((chapter) => chapter.number),
  }));
}

export function buildRemoteTranslationList(translations: DownloadedBibleTranslation[]) {
  return translations.map((entry) => ({ code: entry.code, name: entry.name, language: entry.language }));
}

export function buildRemoteBibleChapter(books: BibleBook[], bookName: string, chapterNumber: number) {
  const chapter = books.find((book) => book.name === bookName)?.chapters.find((entry) => entry.number === chapterNumber);
  if (!chapter) return null;
  return chapter.verses.map((verse) => ({ label: formatVerseLabel(verse), text: verse.text }));
}
