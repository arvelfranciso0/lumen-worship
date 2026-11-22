"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
// Plain CJS module shared with the Electron main process.
import { createEntry, createId } from "../../../electron/lineupEntries.js";
import type { Lineup, LineupEntry } from "../data";
import type { LumenState } from "../lumenState";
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

// Create/update/delete/activate a lineup and manage its entries.
export function useLineupActions(patch: PatchFn<LumenState>) {
  const createLineup = useCallback((name: string, songIds: string[]) => {
    const lineup: Lineup = { id: createId("lineup"), name, entries: songIds.map(createEntry) };
    getRepository().upsertLineup(lineup);
    patch((previousState) => ({
      lineups: [lineup, ...previousState.lineups],
      setEntries: lineup.entries, setName: name, activeLineupId: lineup.id,
      lineupModalOpen: false, editingLineupId: null,
    }));
  }, [patch]);

  // Keeps existing entries of still-selected songs, appends newly selected songs, and drops deselected ones.
  const updateLineup = useCallback((lineupId: string, name: string, songIds: string[]) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      if (!targetLineup) return { lineupModalOpen: false, editingLineupId: null };
      const selectedSongIds = new Set(songIds);
      const keptEntries = targetLineup.entries.filter((entry) => selectedSongIds.has(entry.songId));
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
        ...(previousState.activeLineupId === lineupId ? { setName: "Untitled set", activeLineupId: null } : {}),
      };
    });
  }, [patch]);

  const activateLineup = useCallback((lineupId: string) => {
    patch((previousState) => {
      const targetLineup = previousState.lineups.find((lineup) => lineup.id === lineupId);
      return targetLineup
        ? { setEntries: targetLineup.entries, setName: targetLineup.name, activeLineupId: lineupId, setPanelOpen: false }
        : {};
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
    createLineup, updateLineup, deleteLineup, activateLineup, reorderLineupSongs,
    addSongToLineup, removeSongFromLineup, renameLineup,
  };
}
