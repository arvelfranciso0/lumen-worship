// Resolves what's typed in the sermon editor's Bible verse picker, and builds what its Add and Copy buttons use.

import type { LineupItem } from "../data";
import { matchBibleBooks, parseBibleQuery } from "./bibleSearch.ts";

export type PickerVerse = { number: number; text: string; endNumber?: number };
export type PickerChapter = { number: number; verses: PickerVerse[] };
export type PickerBook = { name: string; chapters: PickerChapter[] };

export type VersePick =
  // Nothing useful typed yet.
  | { kind: "empty" }
  // A book name is being typed; no match leaves the list empty.
  | { kind: "books"; bookQuery: string; books: PickerBook[] }
  // One book and no chapter yet.
  | { kind: "chapters"; book: PickerBook }
  // A chapter's verses; typedIndexes are the verses the reference names (all of them when it names none).
  | {
    kind: "verses"; book: PickerBook; chapter: PickerChapter; otherBooks: PickerBook[];
    // The chapter number typed, when the book has no such chapter and its last one is shown instead.
    missingChapter: number | null; typedIndexes: number[]; namesVerses: boolean;
  }
  | { kind: "problem"; message: string };

export const verseLabelOf = (verse: PickerVerse): string => (verse.endNumber ? verse.number + "-" + verse.endNumber : String(verse.number));

// Works out what a typed reference points at, clamping a verse past the end like the lineup's scripture item does.
export function resolveVersePick(books: PickerBook[], referenceText: string): VersePick {
  const typed = referenceText.trim();
  if (!typed) return { kind: "empty" };
  const query = parseBibleQuery(typed);
  // A lone number is the start of a numbered book such as 1 John, not a chapter.
  const bookQuery = query.bookQuery || (query.verse === null ? typed : "");
  if (!bookQuery) return { kind: "empty" };
  const matches = matchBibleBooks(books, bookQuery);
  const chapterNumber = query.bookQuery ? query.chapter : null;
  if (matches.length === 0) return { kind: "books", bookQuery, books: [] };
  if (chapterNumber === null) return matches.length === 1 ? { kind: "chapters", book: matches[0] } : { kind: "books", bookQuery, books: matches };

  const [book, ...otherBooks] = matches;
  if (book.chapters.length === 0) return { kind: "problem", message: book.name + " has no chapters in this translation." };
  const found = book.chapters.find((candidate) => candidate.number === chapterNumber);
  const chapter = found ?? book.chapters[book.chapters.length - 1];
  if (chapter.verses.length === 0) return { kind: "problem", message: "That chapter has no verses in this translation." };

  const lastIndex = chapter.verses.length - 1;
  let typedIndexes = chapter.verses.map((_verse, verseIndex) => verseIndex);
  if (query.verse !== null) {
    const exact = chapter.verses.findIndex((verse) => verse.number === query.verse);
    const startIndex = exact >= 0 ? exact : Math.min(Math.max(query.verse - 1, 0), lastIndex);
    const endNumber = query.verseEnd ?? query.verse;
    const endIndex = Math.max(startIndex, chapter.verses.findLastIndex((verse) => verse.number <= endNumber));
    typedIndexes = typedIndexes.slice(startIndex, endIndex + 1);
  }
  return {
    kind: "verses", book, chapter, otherBooks, missingChapter: found ? null : chapterNumber, typedIndexes, namesVerses: query.verse !== null,
  };
}

// "16-18, 21" for the chosen verses, joining neighbours into ranges.
export function verseRangesLabel(chapter: PickerChapter, verseIndexes: number[]): string {
  const sorted = [...new Set(verseIndexes)].filter((verseIndex) => chapter.verses[verseIndex]).sort((first, second) => first - second);
  const ranges: string[] = [];
  let runStart = 0;
  sorted.forEach((verseIndex, position) => {
    if (position + 1 < sorted.length && sorted[position + 1] === verseIndex + 1) return;
    const first = chapter.verses[sorted[runStart]];
    const last = chapter.verses[verseIndex];
    const end = last.endNumber ?? last.number;
    ranges.push(first.number === end ? String(first.number) : first.number + "-" + end);
    runStart = position + 1;
  });
  return ranges.join(", ");
}

// The chosen verses as a scripture item, in Bible order; null when none are chosen.
export function scriptureItemOfVerses(
  bookName: string, chapter: PickerChapter, verseIndexes: number[], translation: string
): Extract<LineupItem, { type: "scripture" }> | null {
  const sorted = [...new Set(verseIndexes)].filter((verseIndex) => chapter.verses[verseIndex]).sort((first, second) => first - second);
  if (sorted.length === 0) return null;
  const wholeChapter = sorted.length === chapter.verses.length;
  return {
    type: "scripture",
    reference: bookName + " " + chapter.number + (wholeChapter ? "" : ":" + verseRangesLabel(chapter, sorted)),
    translation,
    verses: sorted.map((verseIndex) => ({ label: verseLabelOf(chapter.verses[verseIndex]), text: chapter.verses[verseIndex].text })),
  };
}

// The text Copy puts on the clipboard: the verses (numbered when there are several), then the reference.
export function verseClipboardText(item: Extract<LineupItem, { type: "scripture" }>): string {
  const lines = item.verses.length === 1
    ? [item.verses[0].text.trim()]
    : item.verses.map((verse) => verse.label + " " + verse.text.trim());
  return [...lines, item.reference + (item.translation ? " " + item.translation : "")].join("\n");
}

// The typed reference with its book swapped for another match, keeping the chapter and verses.
export function referenceWithBook(referenceText: string, bookName: string): string {
  const query = parseBibleQuery(referenceText);
  if (query.chapter === null || !query.bookQuery) return bookName + " ";
  const verses = query.verse === null ? "" : ":" + query.verse + (query.verseEnd === null ? "" : "-" + query.verseEnd);
  return bookName + " " + query.chapter + verses;
}
