import type { LineupItem, Section, Sermon, SlideFit, Song } from "../data";
import { normalizeSearchText } from "../search/songSearch.ts";

const SERMON_ID_PREFIX = "sermon-";

export const SERMON_CATEGORY = "Sermon";

export function createSermonId(): string {
  return SERMON_ID_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function isSermonSongId(songId: string): boolean {
  return songId.startsWith(SERMON_ID_PREFIX);
}

// Presents a sermon as a song so the slide, preview, lineup, and navigation paths stay shared.
export function sermonAsSong(sermon: Sermon): Song {
  return {
    id: sermon.id, title: sermon.title, artist: sermon.preacher, key: "", bpm: "", cat: SERMON_CATEGORY,
    tags: sermon.series ? [sermon.series] : [], fav: false, when: sermon.date, sections: sermon.sections,
  };
}

// A short fingerprint of a sermon's slides, to tell whether they're still as a template made them.
export function slidesKey(sections: Section[]): string {
  const text = JSON.stringify(sections);
  let hash = 0x811c9dc5;
  for (let charIndex = 0; charIndex < text.length; charIndex++) {
    hash ^= text.charCodeAt(charIndex);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36) + "-" + text.length.toString(36);
}

// Whether the sermon's slides are still exactly as its template (or Blank) made them.
export function isUntouched(untouchedKey: string | undefined, sections: Section[]): boolean {
  return !!untouchedKey && slidesKey(sections) === untouchedKey;
}

// Each imported page's slide size, taken from the sermon that shows it.
export function slideFitsByLookId(sermons: Sermon[]): Map<string, SlideFit> {
  const fits = new Map<string, SlideFit>();
  for (const sermon of sermons) {
    for (const section of sermon.sections) {
      if (section.lookId && !fits.has(section.lookId)) fits.set(section.lookId, sermon.slideFit ?? "fit");
    }
  }
  return fits;
}

// "Dec 14, 2026" from "2026-12-14"; "" for a missing or malformed date.
export function formatSermonDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function sermonSubtitle(sermon: Pick<Sermon, "preacher" | "date" | "series">): string {
  return [sermon.preacher, formatSermonDate(sermon.date), sermon.series].filter(Boolean).join(" · ");
}

// The sermons edited last, newest first, for File → Home's Recent list.
export function todayIsoDate(): string {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

// A new sermon's name: "Sermon N", one past the highest N already used.
export function nextSermonName(sermons: Pick<Sermon, "title">[]): string {
  const used = sermons.map((sermon) => /^Sermon (\d+)$/.exec(sermon.title.trim())).filter((match) => match !== null).map((match) => Number(match[1]));
  return "Sermon " + (Math.max(0, ...used) + 1);
}

export function recentSermons(sermons: Sermon[], count: number): Sermon[] {
  return sermons.slice().sort((sermonA, sermonB) => sermonB.updatedAt - sermonA.updatedAt).slice(0, count);
}

// "Today, 3:42 PM", "Yesterday, 9:05 AM", or a date such as "Dec 9, 2026", for a Date modified column.
export function modifiedLabel(updatedAt: number, now: number): string {
  const edited = new Date(updatedAt);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const time = edited.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (updatedAt >= startOfToday.getTime()) return "Today, " + time;
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  if (updatedAt >= startOfYesterday.getTime()) return "Yesterday, " + time;
  return edited.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Newest dated sermons first, then undated ones by last edit.
export function sortSermons(sermons: Sermon[]): Sermon[] {
  return sermons.slice().sort((sermonA, sermonB) => {
    if (sermonA.date !== sermonB.date) {
      if (!sermonA.date) return 1;
      if (!sermonB.date) return -1;
      return sermonB.date.localeCompare(sermonA.date);
    }
    return sermonB.updatedAt - sermonA.updatedAt;
  });
}

// Matches title, preacher, series, and every slide's text.
export function filterSermons(sermons: Sermon[], query: string): Sermon[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return sermons;
  return sermons.filter((sermon) => normalizeSearchText([
    sermon.title, sermon.preacher, sermon.series, ...sermon.sections.flatMap((section) => [section.label, ...section.lines]),
  ].join(" ")).includes(normalizedQuery));
}

// One slide per verse, labelled and captioned with its own reference.
export function scriptureSlides(item: Extract<LineupItem, { type: "scripture" }>): Section[] {
  const chapterReference = item.reference.replace(/:.*$/, "");
  return item.verses.map((verse) => {
    const reference = chapterReference + ":" + verse.label;
    return {
      label: reference, lines: [verse.text],
      caption: reference + (item.translation ? " " + item.translation : ""),
    };
  });
}

// A slide with no text, notes, caption, or design; dropped when the sermon is saved.
export function isEmptySermonSlide(section: Section): boolean {
  return !section.lines.some((line) => line.trim()) && !section.note?.trim() && !section.caption?.trim() && !section.lookId;
}

// Splits typed slide text into lines, trimming trailing spaces and blank lines at either end.
export function slideTextToLines(text: string): string[] {
  const lines = text.split("\n").map((line) => line.trimEnd());
  while (lines.length > 1 && !lines[0].trim()) lines.shift();
  while (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop();
  return lines;
}
