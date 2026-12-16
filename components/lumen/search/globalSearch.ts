import type { BibleBook, Lineup, LookOption, Sermon, Song } from "../data";
import { parseBibleQuery, resolveBibleQueryTarget } from "../bible/bibleSearch.ts";
import { normalizeSearchText } from "./songSearch.ts";

export type SearchResult = {
  kind: "song" | "sermon" | "bible-book" | "bible-verse" | "lineup" | "background" | "slide-note";
  id: string;
  title: string;
  subtitle?: string;
};

export type SearchIndex = {
  songs: Song[];
  sermons: Sermon[];
  bibleBooks: BibleBook[];
  lineups: Lineup[];
  looks: LookOption[];
};

const MAX_RESULTS_PER_KIND = 5;
// Verse text is only searched once this many characters are typed.
const MIN_VERSE_TEXT_QUERY = 3;
const SEPARATOR = "|";

// A verse result's id: the book, chapter and verse position needed to open it.
export function verseResultId(book: string, chapter: number, verseIndex: number): string {
  return [book, chapter, verseIndex].join(SEPARATOR);
}

export function parseVerseResultId(resultId: string): { book: string; chapter: number; verseIndex: number } {
  const [book, chapter, verseIndex] = resultId.split(SEPARATOR);
  return { book, chapter: Number(chapter), verseIndex: Number(verseIndex) };
}

// The verse a typed reference such as "John 3:16" points at, and verses whose words hold the query.
function searchVerses(query: string, loweredQuery: string, bibleBooks: BibleBook[]): SearchResult[] {
  const results: SearchResult[] = [];
  const reference = parseBibleQuery(query);
  const target = reference.bookQuery && reference.chapter !== null ? resolveBibleQueryTarget(bibleBooks, "", reference) : null;
  if (target) {
    const verse = bibleBooks.find((book) => book.name === target.book)
      ?.chapters.find((chapter) => chapter.number === target.chapter)?.verses[target.verseIndex];
    results.push({ kind: "bible-verse", id: verseResultId(target.book, target.chapter, target.verseIndex), title: target.label, subtitle: verse?.text });
  }
  if (loweredQuery.length < MIN_VERSE_TEXT_QUERY) return results;
  for (const book of bibleBooks) {
    for (const chapter of book.chapters) {
      for (const [verseIndex, verse] of chapter.verses.entries()) {
        if (!verse.text.toLowerCase().includes(loweredQuery)) continue;
        results.push({
          kind: "bible-verse", id: verseResultId(book.name, chapter.number, verseIndex),
          title: book.name + " " + chapter.number + ":" + verse.number, subtitle: verse.text,
        });
        if (results.length >= MAX_RESULTS_PER_KIND) return results;
      }
    }
  }
  return results;
}

// Searches songs, sermons, Bible books and verses, lineups, and looks for a matching query.
export function searchAll(query: string, index: SearchIndex): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchResult[] = [];

  const lyricQuery = normalizeSearchText(query);
  for (const song of index.songs) {
    const haystack = [song.title, song.artist, song.tags.join(" "), song.ccli || ""].join(" ").toLowerCase();
    // A song found by its words names the line, like the library's search does.
    const lyricLine = haystack.includes(q) ? null
      : song.sections.flatMap((section) => section.lines).find((line) => normalizeSearchText(line).includes(lyricQuery));
    if (haystack.includes(q) || lyricLine) {
      results.push({ kind: "song", id: song.id, title: song.title, subtitle: lyricLine ? "“" + lyricLine.trim() + "”" : song.artist });
    }
    for (const [sectionIndex, section] of song.sections.entries()) {
      if (section.note && section.note.toLowerCase().includes(q)) {
        results.push({ kind: "slide-note", id: song.id + "|" + sectionIndex, title: section.note, subtitle: song.title + " — " + section.label });
      }
    }
  }

  for (const sermon of index.sermons) {
    if ([sermon.title, sermon.preacher, sermon.series].join(" ").toLowerCase().includes(q)) {
      results.push({ kind: "sermon", id: sermon.id, title: sermon.title, subtitle: sermon.preacher });
    }
  }

  for (const book of index.bibleBooks) {
    if (book.name.toLowerCase().includes(q)) {
      results.push({ kind: "bible-book", id: book.name, title: book.name, subtitle: book.testament + " Testament" });
    }
  }
  results.push(...searchVerses(query, q, index.bibleBooks));

  for (const lineup of index.lineups) {
    if (lineup.name.toLowerCase().includes(q)) {
      const itemCount = lineup.entries.filter((entry) => typeof entry.heading !== "string").length;
      results.push({ kind: "lineup", id: lineup.id, title: lineup.name, subtitle: itemCount === 1 ? "1 item" : itemCount + " items" });
    }
  }

  for (const look of index.looks) {
    if (look.name.toLowerCase().includes(q)) {
      results.push({ kind: "background", id: look.id, title: look.name });
    }
  }

  const byKind = new Map<string, number>();
  return results.filter((result) => {
    const count = byKind.get(result.kind) || 0;
    if (count >= MAX_RESULTS_PER_KIND) return false;
    byKind.set(result.kind, count + 1);
    return true;
  });
}
