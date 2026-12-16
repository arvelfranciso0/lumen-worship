import type { Lineup } from "../data";

const DAY_MS = 24 * 60 * 60 * 1000;
// Songs used this many days ago or less are marked as recent in the builder.
export const RECENT_USE_DAYS = 21;

const isoOf = (date: Date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0"),
].join("-");

// A YYYY-MM-DD date as a local date, or null when it isn't one.
export function dateOfIso(iso: string | undefined): Date | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

// The coming Sunday (today when it is Sunday), as YYYY-MM-DD.
export function nextServiceDate(today: Date = new Date()): string {
  return isoOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + ((7 - today.getDay()) % 7)));
}

// "Sunday, Dec 20" for a YYYY-MM-DD date.
export function serviceNameOf(iso: string): string {
  return dateOfIso(iso)?.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) ?? iso;
}

// A name for a lineup on this date that no other lineup has: "Sunday, Dec 20", then "Sunday, Dec 20 (2)".
export function uniqueServiceName(iso: string, existingNames: string[]): string {
  const baseName = serviceNameOf(iso);
  const taken = new Set(existingNames);
  if (!taken.has(baseName)) return baseName;
  let copyNumber = 2;
  while (taken.has(baseName + " (" + copyNumber + ")")) copyNumber += 1;
  return baseName + " (" + copyNumber + ")";
}

// The name a new lineup starts with: the coming Sunday's.
export function nextServiceName(existingNames: string[], today: Date = new Date()): string {
  return uniqueServiceName(nextServiceDate(today), existingNames);
}

// Whole days from a YYYY-MM-DD date to today; negative when it's still ahead.
export function daysSince(iso: string, today: Date = new Date()): number | null {
  const date = dateOfIso(iso);
  if (!date) return null;
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((startOfToday.getTime() - date.getTime()) / DAY_MS);
}

// "used 2 weeks ago" for a past date, null for one still ahead.
export function usedAgoLabel(iso: string, today: Date = new Date()): string | null {
  const days = daysSince(iso, today);
  if (days === null || days < 0) return null;
  if (days === 0) return "used today";
  if (days === 1) return "used yesterday";
  if (days < 7) return "used " + days + " days ago";
  if (days < 14) return "used 1 week ago";
  if (days < 56) return "used " + Math.floor(days / 7) + " weeks ago";
  if (days < 365) return "used " + Math.floor(days / 30) + " months ago";
  return "used over a year ago";
}

// The latest past service date of each song or sermon, from the dated lineups other than the one being built.
export function lastUsedDates(lineups: Lineup[], exceptLineupId: string, today: Date = new Date()): Map<string, string> {
  const lastUsed = new Map<string, string>();
  for (const lineup of lineups) {
    if (lineup.id === exceptLineupId || !lineup.date) continue;
    const days = daysSince(lineup.date, today);
    if (days === null || days < 0) continue;
    for (const entry of lineup.entries) {
      const previous = lastUsed.get(entry.songId);
      if (!previous || previous < lineup.date) lastUsed.set(entry.songId, lineup.date);
    }
  }
  return lastUsed;
}
