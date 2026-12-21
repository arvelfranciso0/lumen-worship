// Plain CJS module shared with the Electron main process.
import { createEntry, createId } from "../../../electron/lineupEntries.js";
import type { Lineup, LineupEntry, LineupItem } from "../data";
import { LINEUP_HEADING_MAX_LENGTH, lineupHeadingSongId, lineupItemSongId } from "../song/lineupItems.ts";
import { serviceNameOf, uniqueServiceName } from "./lineupNames.ts";

// Each entry's own slide backgrounds, by entry id.
export type EntryLooks = Record<string, (string | null)[]>;

export const songEntry = (songId: string): LineupEntry => createEntry(songId);

export function itemEntry(item: LineupItem): LineupEntry {
  const entryId = createId("entry");
  return { id: entryId, songId: lineupItemSongId(entryId), item };
}

export function headingEntry(text: string): LineupEntry {
  const entryId = createId("entry");
  return { id: entryId, songId: lineupHeadingSongId(entryId), heading: cleanHeading(text) };
}

export const cleanHeading = (text: string) => text.trim().slice(0, LINEUP_HEADING_MAX_LENGTH) || "Section";

// Puts entries, in order, at a place in the lineup, the end when not given.
export function insertEntries(lineup: Lineup, newEntries: LineupEntry[], atIndex?: number): Lineup {
  const entries = lineup.entries.slice();
  entries.splice(atIndex ?? entries.length, 0, ...newEntries);
  return { ...lineup, entries };
}

// Puts entries, in order, before another entry (the end when null or no longer there).
export function insertBefore(lineup: Lineup, newEntries: LineupEntry[], beforeEntryId: string | null): Lineup {
  const beforeIndex = lineup.entries.findIndex((entry) => entry.id === beforeEntryId);
  return insertEntries(lineup, newEntries, beforeIndex === -1 ? undefined : beforeIndex);
}

// Moves entries, kept in their order, to sit before another entry (the end when null); the same lineup when nothing moves.
export function moveEntries(lineup: Lineup, entryIds: string[], beforeEntryId: string | null): Lineup {
  const moving = new Set(entryIds);
  if (beforeEntryId && moving.has(beforeEntryId)) return lineup;
  const moved = lineup.entries.filter((entry) => moving.has(entry.id));
  const rest = lineup.entries.filter((entry) => !moving.has(entry.id));
  const beforeIndex = beforeEntryId ? rest.findIndex((entry) => entry.id === beforeEntryId) : -1;
  rest.splice(beforeIndex === -1 ? rest.length : beforeIndex, 0, ...moved);
  return rest.every((entry, index) => entry === lineup.entries[index]) ? lineup : { ...lineup, entries: rest };
}

// Where picked rows go for one step up or down: the entry they'd sit before (null is the end), or undefined when they can't move.
export function nudgeTarget(orderedIds: string[], pickedIds: string[], direction: 1 | -1): string | null | undefined {
  if (pickedIds.length === 0) return undefined;
  if (direction < 0) return orderedIds[orderedIds.indexOf(pickedIds[0]) - 1];
  const bottom = orderedIds.indexOf(pickedIds[pickedIds.length - 1]);
  if (bottom === -1 || bottom === orderedIds.length - 1) return undefined;
  return orderedIds.slice(bottom + 2).find((entryId) => !pickedIds.includes(entryId)) ?? null;
}

export function removeEntries(lineup: Lineup, entryIds: string[]): Lineup {
  const removing = new Set(entryIds);
  return { ...lineup, entries: lineup.entries.filter((entry) => !removing.has(entry.id)) };
}

export function renameHeading(lineup: Lineup, entryId: string, text: string): Lineup {
  return {
    ...lineup,
    entries: lineup.entries.map((entry) => (entry.id === entryId && typeof entry.heading === "string" ? { ...entry, heading: cleanHeading(text) } : entry)),
  };
}

// Sets the service date (empty clears it); a name that was the old date's becomes the new one's.
export function withDate(lineup: Lineup, date: string, otherNames: string[]): Lineup {
  if ((lineup.date ?? "") === date) return lineup;
  const oldName = lineup.date ? serviceNameOf(lineup.date) : null;
  const namedAfterDate = !!oldName && (lineup.name === oldName || lineup.name.startsWith(oldName + " ("));
  const updated: Lineup = { ...lineup, date };
  if (!date) delete updated.date;
  if (namedAfterDate && date) updated.name = uniqueServiceName(date, otherNames);
  return updated;
}

// The same song, item or heading under a new entry id.
function copyOfEntry(entry: LineupEntry): LineupEntry {
  if (entry.item) return itemEntry(entry.item);
  return typeof entry.heading === "string" ? headingEntry(entry.heading) : songEntry(entry.songId);
}

// Copies of some of a lineup's entries, in its order, and each copy's slide backgrounds.
export function copiesOf(lineup: Lineup, entryIds: string[], looks: EntryLooks): { entries: LineupEntry[]; looks: EntryLooks } {
  const picked = new Set(entryIds);
  return copiedEntries({ ...lineup, entries: lineup.entries.filter((entry) => picked.has(entry.id)) }, looks);
}

// Puts copies right after the last of the entries they were made from.
export function insertCopies(lineup: Lineup, copies: LineupEntry[], sourceIds: string[]): Lineup {
  const lastIndex = lineup.entries.findLastIndex((entry) => sourceIds.includes(entry.id));
  return insertEntries(lineup, copies, lastIndex === -1 ? undefined : lastIndex + 1);
}

// A copy of another lineup's running order with new entry ids, and each copied entry's slide backgrounds.
export function copiedEntries(source: Lineup, sourceLooks: EntryLooks): { entries: LineupEntry[]; looks: EntryLooks } {
  const looks: EntryLooks = {};
  const entries = source.entries.map((entry) => {
    const copy = copyOfEntry(entry);
    if (sourceLooks[entry.id]) looks[copy.id] = sourceLooks[entry.id];
    return copy;
  });
  return { entries, looks };
}

// The lineup builder's unsaved edits: the draft lineup, the slide backgrounds of entries it copied, and its own undo steps.
export type DraftSnapshot = { lineup: Lineup; looks: EntryLooks };
export type LineupDraft = DraftSnapshot & { past: DraftSnapshot[]; future: DraftSnapshot[] };

const UNDO_LIMIT = 100;

// Applies a change to a lineup's draft (starting one from the saved lineup), keeping the step before for Undo; null when nothing changed.
export function changedDraft(
  currentDraft: LineupDraft | null, saved: Lineup, change: (snapshot: DraftSnapshot) => DraftSnapshot,
): LineupDraft | null {
  const current: LineupDraft = currentDraft?.lineup.id === saved.id ? currentDraft : { lineup: saved, looks: {}, past: [], future: [] };
  const before: DraftSnapshot = { lineup: current.lineup, looks: current.looks };
  const next = change(before);
  if (next.lineup === before.lineup && next.looks === before.looks) return null;
  return { ...next, past: [...current.past.slice(-UNDO_LIMIT), before], future: [] };
}

// Whether a draft differs from the saved lineup it was made from.
export function draftHasChanges(draft: LineupDraft | null, lineups: Lineup[]): boolean {
  if (!draft) return false;
  const saved = lineups.find((lineup) => lineup.id === draft.lineup.id);
  return !!saved && draft.lineup !== saved && JSON.stringify(draft.lineup) !== JSON.stringify(saved);
}
