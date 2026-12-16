import type { LineupEntry, LineupItem, Section, Song } from "../data";
import { parseBibleQuery, resolveBibleQueryTarget } from "../bible/bibleSearch.ts";

const LINEUP_ITEM_PREFIX = "item:";
const LINEUP_HEADING_PREFIX = "heading:";
export const LINEUP_HEADING_MAX_LENGTH = 60;

export const LINEUP_ITEM_TYPES: { type: LineupItem["type"]; label: string; description: string }[] = [
  { type: "standby", label: "Standby", description: "Background only, no text" },
  { type: "scripture", label: "Scripture", description: "A saved Bible passage" },
];

export function lineupItemSongId(entryId: string): string {
  return LINEUP_ITEM_PREFIX + entryId;
}

export function isLineupItemSongId(songId: string): boolean {
  return songId.startsWith(LINEUP_ITEM_PREFIX);
}

export function lineupHeadingSongId(entryId: string): string {
  return LINEUP_HEADING_PREFIX + entryId;
}

// A section heading in a lineup ("Worship", "Word"): a label in the running order with nothing to show.
export function isLineupHeading(entry: LineupEntry): entry is LineupEntry & { heading: string } {
  return typeof entry.heading === "string";
}

// Items of a type that no longer exists (e.g. a removed one saved earlier) show as an empty slide.
function isScriptureItem(item: LineupItem): item is Extract<LineupItem, { type: "scripture" }> {
  return item.type === "scripture" && Array.isArray(item.verses);
}

export function lineupItemTitle(item: LineupItem): string {
  if (!isScriptureItem(item)) return (item.type === "standby" && item.name?.trim()) || "Standby";
  return item.reference + (item.translation ? " " + item.translation : "");
}

// Number of background-only slides in a standby item; at least one.
export function standbySlideCount(item: LineupItem): number {
  if (item.type !== "standby") return 0;
  return Math.max(1, Math.floor(item.slideCount ?? 1));
}

// One slide per item step: standby has one empty slide per slideCount, scripture one slide per verse.
export function lineupItemSections(item: LineupItem): Section[] {
  if (!isScriptureItem(item)) {
    const itemLabel = lineupItemTitle(item);
    const slideNames = item.type === "standby" ? item.slideNames ?? [] : [];
    return Array.from({ length: standbySlideCount(item) || 1 }, (_unused, slideIndex) => ({
      label: slideNames[slideIndex]?.trim() || itemLabel, lines: [],
    }));
  }
  if (item.verses.length === 0) return [{ label: item.reference, lines: [""] }];
  return item.verses.map((verse) => ({ label: "v" + verse.label, lines: [verse.text] }));
}

// Presents a lineup item as a read-only song so the slide, preview, and navigation paths stay shared.
export function lineupItemSong(entry: LineupEntry & { item: LineupItem }): Song {
  return {
    id: entry.songId, title: lineupItemTitle(entry.item), artist: "", key: "", bpm: "", cat: "", tags: [],
    fav: false, when: "", sections: lineupItemSections(entry.item),
  };
}

type ScriptureBook = { name: string; chapters: { number: number; verses: { number: number; text: string; endNumber?: number }[] }[] };

type ScriptureItem = Extract<LineupItem, { type: "scripture" }>;

// Keeps only the picked verses (in passage order) and names them, e.g. "John 1:5-7, 9".
export function pickedScripture(item: ScriptureItem, pickedLabels: string[]): ScriptureItem {
  const pickedIndexes = item.verses.flatMap((verse, verseIndex) => (pickedLabels.includes(verse.label) ? [verseIndex] : []));
  if (pickedIndexes.length === 0 || pickedIndexes.length === item.verses.length) return item;
  const runs: number[][] = [];
  for (const verseIndex of pickedIndexes) {
    const lastRun = runs[runs.length - 1];
    if (lastRun && lastRun[lastRun.length - 1] === verseIndex - 1) lastRun.push(verseIndex);
    else runs.push([verseIndex]);
  }
  const runLabel = (run: number[]) => {
    const first = item.verses[run[0]].label;
    const last = item.verses[run[run.length - 1]].label;
    return first === last ? first : first.split("-")[0] + "-" + last.split("-").pop();
  };
  const chapterReference = item.reference.split(":")[0];
  return {
    ...item,
    reference: chapterReference + ":" + runs.map(runLabel).join(", "),
    verses: pickedIndexes.map((verseIndex) => item.verses[verseIndex]),
  };
}

// Resolves a typed reference ("John 3:16-18") against the loaded translation into a scripture item.
export function buildScriptureItem(
  books: ScriptureBook[], referenceText: string, translation: string
): { item: LineupItem } | { error: string } {
  const query = parseBibleQuery(referenceText);
  if (!query.bookQuery) return { error: "Type a reference like John 3:16-18." };
  const target = resolveBibleQueryTarget(books, "", query);
  if (!target) return { error: "No book matches “" + query.bookQuery + "”." };
  const chapter = books.find((book) => book.name === target.book)?.chapters.find((candidate) => candidate.number === target.chapter);
  if (!chapter || chapter.verses.length === 0) return { error: "That chapter has no verses in this translation." };

  const startIndex = query.verse === null ? 0 : target.verseIndex;
  const endNumber = query.verse === null ? null : query.verseEnd ?? query.verse;
  const endIndex = endNumber === null
    ? chapter.verses.length - 1
    : Math.max(startIndex, chapter.verses.findLastIndex((verse) => verse.number <= endNumber));
  const verses = chapter.verses.slice(startIndex, endIndex + 1).map((verse) => ({
    label: verse.endNumber ? verse.number + "-" + verse.endNumber : String(verse.number),
    text: verse.text,
  }));

  const firstLabel = verses[0]?.label ?? "";
  const lastLabel = verses[verses.length - 1]?.label ?? "";
  const verseRange = query.verse === null ? "" : ":" + (firstLabel === lastLabel ? firstLabel : firstLabel + "-" + lastLabel);
  return { item: { type: "scripture", reference: target.book + " " + target.chapter + verseRange, translation, verses } };
}
