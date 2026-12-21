// Builds the plain data sent to phone remotes: live state and browse lists.

import type { BibleBook, DownloadedBibleTranslation, Lineup, Sermon, Song } from "../data";
import { isSermonSongId, sermonSubtitle, sortSermons } from "../sermons/sermons.ts";
import { formatVerseLabel, liveSlideKey } from "../song/navigation.ts";

const PREVIEW_LENGTH = 70;

type SlideLike = { label: string; lines: string[]; note?: string };

type SlideSummary = { label: string; lines: string[]; note?: string };

export type RemoteLiveState = {
  mode: "songs" | "bible" | "lineups";
  title: string;
  subtitle: string;
  current: SlideSummary | null;
  next: SlideSummary | null;
  slideIndex: number;
  slideCount: number;
  // Matches the audience output's slide key, so a drawing belongs to one slide.
  slideKey: string;
  isSermon: boolean;
  // Animation steps shown on this slide, out of its total.
  revealStep: number;
  revealTotal: number;
  // The slide has its own video, so the phone shows a play bar for it.
  hasVideo: boolean;
  // False before the operator presses Present: nothing is on screen yet.
  presenting: boolean;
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

function slideSummary(slide: SlideLike | undefined): SlideSummary | null {
  if (!slide) return null;
  const note = slide.note?.trim();
  return note ? { label: slide.label, lines: slide.lines, note } : { label: slide.label, lines: slide.lines };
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
  revealStep?: number;
  revealTotal?: number;
  hasVideo?: boolean;
  presenting?: boolean;
}): RemoteLiveState {
  if (input.presenting === false) return notPresentingState(input.mode, input.translation);
  const bible = input.mode === "bible";
  return {
    mode: input.mode,
    title: input.title,
    subtitle: input.subtitle,
    current: slideSummary(input.slides[input.idx]),
    next: slideSummary(input.next),
    slideIndex: input.idx,
    slideCount: input.slides.length,
    slideKey: liveSlideKey(input.mode, input.songId, input.book, input.chapter, input.idx),
    isSermon: !bible && isSermonSongId(input.songId),
    revealStep: input.revealStep ?? 0,
    revealTotal: input.revealTotal ?? 0,
    hasVideo: input.hasVideo ?? false,
    presenting: true,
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

// Before Present the phones show nothing on screen, like the laptop's Live Output.
function notPresentingState(mode: RemoteLiveState["mode"], translation: string): RemoteLiveState {
  return {
    mode, title: "Not presenting", subtitle: "", current: null, next: null, slideIndex: 0, slideCount: 0, slideKey: "",
    isSermon: false, revealStep: 0, revealTotal: 0, hasVideo: false, presenting: false, slides: [], blank: false, black: false,
    liveSongId: null, liveLineupId: null, liveEntryId: null, bibleBook: null, bibleChapter: null, translation,
  };
}

// Songs for a phone by title, each with the text its search box looks in (lyrics included).
export function buildRemoteSongList(songs: Song[], searchText: Map<string, string>) {
  return songs
    .map((song) => ({ id: song.id, title: song.title, artist: song.artist, searchText: searchText.get(song.id) ?? "" }))
    .sort((first, second) => first.title.localeCompare(second.title));
}

// Sermons for a phone, newest first, with the preacher, date and series underneath.
export function buildRemoteSermonList(sermons: Sermon[]) {
  return sortSermons(sermons).map((sermon) => ({ id: sermon.id, title: sermon.title || "Untitled sermon", subtitle: sermonSubtitle(sermon) }));
}

export function buildRemoteLineupList(
  lineups: Lineup[], findSong: (songId: string) => Song | undefined, maySee: (songId: string) => boolean = () => true,
) {
  return lineups.map((lineup) => ({
    id: lineup.id,
    name: lineup.name,
    entries: lineup.entries.filter((entry) => typeof entry.heading !== "string" && maySee(entry.songId)).map((entry) => ({
      id: entry.id,
      title: findSong(entry.songId)?.title ?? "Missing song",
      kind: entry.item?.type ?? "song",
    })),
  }));
}

const SLIDE_TEXT_LENGTH = 280;

// An item's slides for a phone's preview: each slide's name and its words, blanks shown as plain words.
export function buildRemoteItemSlides(sections: { label: string; lines: string[] }[]) {
  return sections.map((section) => {
    const text = section.lines.map((line) => line.replace(/\[\[|\]\]/g, "").trim()).filter(Boolean).join("\n");
    return { label: section.label, text: text.length > SLIDE_TEXT_LENGTH ? text.slice(0, SLIDE_TEXT_LENGTH - 1) + "…" : text };
  });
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
