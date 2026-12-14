"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
// Plain CJS module shared with the Electron main process.
import { createEntry, createId } from "../../../electron/lineupEntries.js";
import type { Lineup, LineupEntry, LineupItem } from "../data";
import type { LumenState } from "../lumenState";
import { lineupItemSongId, standbySlideCount } from "../song/lineupItems";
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

// Create/update/delete a lineup and manage its entries.
export function useLineupActions(patch: PatchFn<LumenState>) {
  const createLineup = useCallback((name: string, songIds: string[]) => {
    const lineup: Lineup = { id: createId("lineup"), name, entries: songIds.map(createEntry) };
    getRepository().upsertLineup(lineup);
    // Not activated here; a lineup becomes the running set when one of its songs is picked.
    patch((previousState) => ({
      lineups: [lineup, ...previousState.lineups],
      lineupModalOpen: false, editingLineupId: null,
    }));
  }, [patch]);

  // Keeps items and still-selected songs, appends newly selected songs, and drops deselected ones.
  const updateLineup = useCallback((lineupId: string, name: string, songIds: string[]) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      if (!targetLineup) return { lineupModalOpen: false, editingLineupId: null };
      const selectedSongIds = new Set(songIds);
      const keptEntries = targetLineup.entries.filter((entry) => entry.item || selectedSongIds.has(entry.songId));
      const keptSongIds = new Set(keptEntries.map((entry) => entry.songId));
      const addedEntries = songIds.filter((songId) => !keptSongIds.has(songId)).map(createEntry);
      const updatedLineup: Lineup = { ...targetLineup, name, entries: [...keptEntries, ...addedEntries] };
      return { ...applyLineupChange(previousState, updatedLineup), lineupModalOpen: false, editingLineupId: null };
    });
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
      return applyLineupChange(previousState, { ...targetLineup, entries: updater(targetLineup.entries) });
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

  // Always adds a new entry, so a song can appear in a lineup more than once.
  const addSongToLineup = useCallback((lineupId: string, songId: string, atIndex?: number) => {
    const newEntry = createEntry(songId);
    mutateLineupEntries(lineupId, (entries) => {
      const next = entries.slice();
      next.splice(atIndex ?? next.length, 0, newEntry);
      return next;
    });
  }, [mutateLineupEntries]);

  // Appends a standby or scripture step; returns the new entry id.
  const addLineupItem = useCallback((lineupId: string, item: LineupItem) => {
    const entryId = createId("entry");
    mutateLineupEntries(lineupId, (entries) => [...entries, { id: entryId, songId: lineupItemSongId(entryId), item }]);
    return entryId;
  }, [mutateLineupEntries]);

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

      const updatedLineup: Lineup = {
        ...targetLineup,
        entries: targetLineup.entries.map((entry) => (
          entry.id === entryId
            ? {
              ...entry,
              item: {
                ...targetEntry.item, type: "standby", slideCount: looks.length,
                slideNames: slideNames.some(Boolean) ? slideNames : undefined,
              },
            }
            : entry
        )),
      };
      const lineupChange = applyLineupChange(previousState, updatedLineup);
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
      return applyLineupChange(previousState, { ...targetLineup, name });
    });
  }, [patch]);

  return {
    createLineup, updateLineup, deleteLineup, reorderLineupSongs,
    addSongToLineup, addLineupItem, updateLineupItem, removeSongFromLineup, renameLineup,
    addStandbySlide, removeStandbySlide, renameStandbySlide,
  };
}
