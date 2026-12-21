"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
// Plain CJS module shared with the Electron main process.
import { createEntry, createId } from "../../../electron/lineupEntries.js";
import type { Lineup, LineupEntry, LineupItem } from "../data";
import { addMadePatch, type BuilderReturn } from "../lineups/builderReturn";
import {
  copiesOf, headingEntry, insertBefore, insertCopies, insertEntries, itemEntry, moveEntries, removeEntries, renameHeading, songEntry, type DraftSnapshot, type EntryLooks, type LineupDraft,
} from "../lineups/lineupEdits";
import type { LumenState } from "../lumenState";
import { nextServiceDate, uniqueServiceName } from "../lineups/lineupNames";
import { standbySlideCount } from "../song/lineupItems";
import type { PatchFn } from "./useUndoRedoHistory";

// Drops a lineup's slide backgrounds for entries that are no longer in it.
function pruneEntryLooks(
  lineupSongLooks: LumenState["lineupSongLooks"], lineupId: string, entries: LineupEntry[]
): LumenState["lineupSongLooks"] {
  const entryLooks = lineupSongLooks[lineupId];
  if (!entryLooks) return lineupSongLooks;
  const entryIds = new Set(entries.map((entry) => entry.id));
  const kept = Object.fromEntries(Object.entries(entryLooks).filter(([entryId]) => entryIds.has(entryId)));
  if (Object.keys(kept).length === Object.keys(entryLooks).length) return lineupSongLooks;
  return { ...lineupSongLooks, [lineupId]: kept };
}

// Saves a changed lineup and mirrors it into the live set when it's the active lineup.
function applyLineupChange(previousState: LumenState, updatedLineup: Lineup): Partial<LumenState> {
  getRepository().upsertLineup(updatedLineup);
  const isActive = previousState.activeLineupId === updatedLineup.id;
  return {
    lineups: previousState.lineups.map((lineup) => (lineup.id === updatedLineup.id ? updatedLineup : lineup)),
    lineupSongLooks: pruneEntryLooks(previousState.lineupSongLooks, updatedLineup.id, updatedLineup.entries),
    ...(isActive ? { setEntries: updatedLineup.entries, setName: updatedLineup.name } : {}),
  };
}

// Puts a change made outside the builder into its open draft of that lineup too, so saving the draft keeps it.
function draftFollowing(draft: LineupDraft | null, lineupId: string, change: (lineup: Lineup) => Lineup): Partial<LumenState> {
  if (!draft || draft.lineup.id !== lineupId) return {};
  const follow = (snapshot: DraftSnapshot): DraftSnapshot => ({ ...snapshot, lineup: change(snapshot.lineup) });
  return { lineupDraft: { ...follow(draft), past: draft.past.map(follow), future: draft.future.map(follow) } };
}

// Create/delete a lineup and manage its entries.
export function useLineupActions(patch: PatchFn<LumenState>) {
  // Creates a lineup and returns its id.
  const createLineup = useCallback((name: string, songIds: string[]) => {
    const lineup: Lineup = { id: createId("lineup"), name, entries: songIds.map(createEntry) };
    getRepository().upsertLineup(lineup);
    // Not activated here; a lineup becomes the running set when one of its songs is picked.
    patch((previousState) => ({ lineups: [lineup, ...previousState.lineups] }));
    return lineup.id;
  }, [patch]);

  // Starts an empty lineup named after the coming Sunday and opens it in the builder (on phones, its list).
  const startNewLineup = useCallback(() => {
    const lineupId = createId("lineup");
    patch((previousState) => {
      const date = nextServiceDate();
      const lineup: Lineup = { id: lineupId, name: uniqueServiceName(date, previousState.lineups.map((existing) => existing.name)), entries: [], date };
      getRepository().upsertLineup(lineup);
      return {
        lineups: [lineup, ...previousState.lineups],
        sidebarTab: "lineups", viewingLineupId: lineupId, lineupBuilderId: lineupId,
        mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, songEditorOpen: false,
      };
    });
    return lineupId;
  }, [patch]);

  const deleteLineup = useCallback((lineupId: string) => {
    getRepository().deleteLineup(lineupId);
    patch((previousState) => {
      // Drops this lineup's slot in lineupSongLooks along with it.
      const { [lineupId]: _removedLineupLooks, ...remainingLineupSongLooks } = previousState.lineupSongLooks;
      return {
        lineups: previousState.lineups.filter((lineup) => lineup.id !== lineupId),
        lineupSongLooks: remainingLineupSongLooks,
        // Clears the header's set name/count when the active lineup is deleted.
        ...(previousState.activeLineupId === lineupId ? { setName: "Untitled set", setEntries: [], activeLineupId: null } : {}),
      };
    });
  }, [patch]);

  // Shared helper for lineup-membership mutations: transforms a lineup's entries and persists it.
  const mutateLineupEntries = useCallback((lineupId: string, updater: (entries: LineupEntry[]) => LineupEntry[]) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      if (!targetLineup) return {};
      const change = (lineup: Lineup): Lineup => ({ ...lineup, entries: updater(lineup.entries) });
      return { ...applyLineupChange(previousState, change(targetLineup)), ...draftFollowing(previousState.lineupDraft, lineupId, change) };
    });
  }, [patch]);

  // Applies a change to a saved lineup and persists it; nothing happens when the change returns the same lineup.
  const changeLineup = useCallback((lineupId: string, change: (lineup: Lineup) => Lineup) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      if (!targetLineup) return {};
      const changed = change(targetLineup);
      if (changed === targetLineup) return {};
      return { ...applyLineupChange(previousState, changed), ...draftFollowing(previousState.lineupDraft, lineupId, change) };
    });
  }, [patch]);

  // Moves entries, kept in their order, to sit before another entry (the end when null).
  const moveLineupEntries = useCallback((lineupId: string, entryIds: string[], beforeEntryId: string | null) => {
    changeLineup(lineupId, (lineup) => moveEntries(lineup, entryIds, beforeEntryId));
  }, [changeLineup]);

  const removeLineupEntries = useCallback((lineupId: string, entryIds: string[]) => {
    changeLineup(lineupId, (lineup) => removeEntries(lineup, entryIds));
  }, [changeLineup]);

  // Copies entries, with their slide backgrounds, to right after the last of them.
  const duplicateLineupEntries = useCallback((lineup: Lineup, entryIds: string[], looks: EntryLooks) => {
    const copies = copiesOf(lineup, entryIds, looks);
    changeLineup(lineup.id, (current) => insertCopies(current, copies.entries, entryIds));
    if (Object.keys(copies.looks).length === 0) return;
    patch((previousState) => ({
      lineupSongLooks: {
        ...previousState.lineupSongLooks,
        [lineup.id]: { ...previousState.lineupSongLooks[lineup.id], ...copies.looks },
      },
    }));
  }, [changeLineup, patch]);

  // Adds a section heading before an entry and returns its id.
  const addLineupHeading = useCallback((lineupId: string, beforeEntryId: string) => {
    const heading = headingEntry("New section");
    changeLineup(lineupId, (lineup) => insertBefore(lineup, [heading], beforeEntryId));
    return heading.id;
  }, [changeLineup]);

  // Puts a song or sermon just made into the lineup it was started from in the builder, if any.
  const addMadeToLineup = useCallback((kind: BuilderReturn["kind"], songId: string) => {
    const entry = songEntry(songId);
    patch((previousState) => addMadePatch(previousState, kind, entry));
  }, [patch]);

  // Writes the builder's draft of a lineup as it is when the change runs, so edits queued just before are kept, and drops the draft.
  const saveLineupDraft = useCallback((lineupId: string) => {
    patch((previousState) => {
      const pending = previousState.lineupDraft?.lineup.id === lineupId ? previousState.lineupDraft : null;
      if (!pending) return {};
      if (!previousState.lineups.some((lineup) => lineup.id === lineupId)) return { lineupDraft: null };
      const draft = pending.lineup;
      const entryLooks: EntryLooks = pending.looks;
      const lineupChange = applyLineupChange(previousState, draft);
      const lineupSongLooks = lineupChange.lineupSongLooks ?? previousState.lineupSongLooks;
      const keptLooks = Object.fromEntries(Object.entries(entryLooks).filter(([entryId]) => draft.entries.some((entry) => entry.id === entryId)));
      return {
        ...lineupChange,
        lineupDraft: null,
        lineupSongLooks: Object.keys(keptLooks).length > 0
          ? { ...lineupSongLooks, [draft.id]: { ...lineupSongLooks[draft.id], ...keptLooks } }
          : lineupSongLooks,
      };
    });
  }, [patch]);

  const reorderLineupSongs = useCallback((lineupId: string, fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    mutateLineupEntries(lineupId, (entries) => {
      const reordered = entries.slice();
      const [movedEntry] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, movedEntry);
      return reordered;
    });
  }, [mutateLineupEntries]);

  // Puts an entry at a place in the lineup (the end when not given) and returns its id.
  const insertEntry = useCallback((lineupId: string, newEntry: LineupEntry, atIndex?: number) => {
    mutateLineupEntries(lineupId, (entries) => {
      const next = entries.slice();
      next.splice(atIndex ?? next.length, 0, newEntry);
      return next;
    });
    return newEntry.id;
  }, [mutateLineupEntries]);

  // Always adds a new entry, so a song can appear in a lineup more than once; returns its id.
  const addSongToLineup = useCallback((lineupId: string, songId: string, atIndex?: number) => (
    insertEntry(lineupId, songEntry(songId), atIndex)
  ), [insertEntry]);

  // Adds several songs or sermons together, in order, as one change.
  const addSongsToLineup = useCallback((lineupId: string, songIds: string[], atIndex?: number) => {
    changeLineup(lineupId, (lineup) => insertEntries(lineup, songIds.map(songEntry), atIndex));
  }, [changeLineup]);

  // Adds a standby or scripture step; returns the new entry id.
  const addLineupItem = useCallback((lineupId: string, item: LineupItem, atIndex?: number) => (
    insertEntry(lineupId, itemEntry(item), atIndex)
  ), [insertEntry]);

  const renameLineupHeading = useCallback((lineupId: string, entryId: string, text: string) => {
    changeLineup(lineupId, (lineup) => renameHeading(lineup, entryId, text));
  }, [changeLineup]);

  const updateLineupItem = useCallback((lineupId: string, entryId: string, item: LineupItem) => {
    mutateLineupEntries(lineupId, (entries) => entries.map((entry) => (entry.id === entryId ? { ...entry, item } : entry)));
  }, [mutateLineupEntries]);

  // Adds or removes one background-only slide on a standby item, keeping each slide's background in place.
  const changeStandbySlides = useCallback((
    lineupId: string, entryId: string,
    change: { add: true; lookId?: string } | { removeIndex: number } | { renameIndex: number; name: string },
  ) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      const targetEntry = targetLineup?.entries.find((entry) => entry.id === entryId);
      if (!targetLineup || targetEntry?.item?.type !== "standby") return {};
      const count = standbySlideCount(targetEntry.item);
      if ("removeIndex" in change && (count <= 1 || change.removeIndex >= count)) return {};
      if ("renameIndex" in change && change.renameIndex >= count) return {};

      const looks = (previousState.lineupSongLooks[lineupId]?.[entryId] ?? []).slice(0, count);
      while (looks.length < count) looks.push(null);
      const slideNames = (targetEntry.item.slideNames ?? []).slice(0, count);
      while (slideNames.length < count) slideNames.push("");
      if ("add" in change) {
        looks.push(change.lookId ?? looks[count - 1] ?? null);
        slideNames.push("");
      } else if ("removeIndex" in change) {
        looks.splice(change.removeIndex, 1);
        slideNames.splice(change.removeIndex, 1);
      } else {
        slideNames[change.renameIndex] = change.name.trim().slice(0, 60);
      }

      const updatedEntry: LineupEntry = {
        ...targetEntry,
        item: { ...targetEntry.item, type: "standby", slideCount: looks.length, slideNames: slideNames.some(Boolean) ? slideNames : undefined },
      };
      const withEntry = (lineup: Lineup): Lineup => ({
        ...lineup, entries: lineup.entries.map((entry) => (entry.id === entryId ? updatedEntry : entry)),
      });
      const lineupChange = {
        ...applyLineupChange(previousState, withEntry(targetLineup)), ...draftFollowing(previousState.lineupDraft, lineupId, withEntry),
      };
      const lineupSongLooks = lineupChange.lineupSongLooks ?? previousState.lineupSongLooks;
      const showingThisItem = previousState.liveEntryId === entryId;
      return {
        ...lineupChange,
        lineupSongLooks: { ...lineupSongLooks, [lineupId]: { ...lineupSongLooks[lineupId], [entryId]: looks } },
        ...(showingThisItem && "removeIndex" in change && previousState.idx >= change.removeIndex && previousState.idx > 0
          ? { idx: previousState.idx - 1 } : {}),
      };
    });
  }, [patch]);

  const addStandbySlide = useCallback((lineupId: string, entryId: string, lookId?: string) => {
    changeStandbySlides(lineupId, entryId, { add: true, lookId });
  }, [changeStandbySlides]);

  const removeStandbySlide = useCallback((lineupId: string, entryId: string, slideIndex: number) => {
    changeStandbySlides(lineupId, entryId, { removeIndex: slideIndex });
  }, [changeStandbySlides]);

  // Names one standby slide; an empty name falls back to the item's name.
  const renameStandbySlide = useCallback((lineupId: string, entryId: string, slideIndex: number, name: string) => {
    changeStandbySlides(lineupId, entryId, { renameIndex: slideIndex, name });
  }, [changeStandbySlides]);

  const removeSongFromLineup = useCallback((lineupId: string, entryId: string) => {
    mutateLineupEntries(lineupId, (entries) => entries.filter((entry) => entry.id !== entryId));
  }, [mutateLineupEntries]);

  const renameLineup = useCallback((lineupId: string, name: string) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      if (!targetLineup) return {};
      const change = (lineup: Lineup): Lineup => ({ ...lineup, name });
      return { ...applyLineupChange(previousState, change(targetLineup)), ...draftFollowing(previousState.lineupDraft, lineupId, change) };
    });
  }, [patch]);

  return {
    createLineup, startNewLineup, deleteLineup, reorderLineupSongs, moveLineupEntries, removeLineupEntries, saveLineupDraft,
    duplicateLineupEntries, addLineupHeading, addMadeToLineup,
    addSongToLineup, addSongsToLineup, addLineupItem, renameLineupHeading, updateLineupItem, removeSongFromLineup, renameLineup,
    addStandbySlide, removeStandbySlide, renameStandbySlide,
  };
}
