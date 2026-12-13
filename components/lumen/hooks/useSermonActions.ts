"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
import { SONGS, type Section, type Sermon } from "../data";
import type { LumenState } from "../lumenState";
import { createSermonId } from "../sermons/sermons";
import { lookIdsOf } from "../sermons/slideMedia";
import type { PatchFn } from "./useUndoRedoHistory";

export type SermonDraft = Pick<Sermon, "title" | "preacher" | "date" | "series" | "sections" | "slideFit">;

// Deletes those of candidateIds that no slide uses once the sermon library is sermonsAfter.
export type DeleteUnusedSlidePages = (candidateIds: string[], sermonsAfter: Sermon[]) => void;

// Create, edit, and delete sermons in the sermon library; imported pages they stop using are deleted straight away.
export function useSermonActions(patch: PatchFn<LumenState>, sermons: Sermon[], deleteUnusedSlidePages: DeleteUnusedSlidePages) {
  // Saves a new or edited sermon; sourceIndexes maps each saved slide to the slide it was before (null when new).
  const saveSermon = useCallback((
    sermonId: string | null, draft: SermonDraft, sourceIndexes: (number | null)[], importedPageIds: string[] = []
  ): string => {
    const sermon: Sermon = { ...draft, id: sermonId ?? createSermonId(), updatedAt: Date.now() };
    getRepository().upsertSermon(sermon);
    const previous = sermons.find((candidate) => candidate.id === sermon.id);
    deleteUnusedSlidePages(
      [...lookIdsOf(previous?.sections ?? []), ...importedPageIds],
      previous ? sermons.map((candidate) => (candidate.id === sermon.id ? sermon : candidate)) : [sermon, ...sermons],
    );
    patch((previousState) => {
      const isExisting = previousState.sermons.some((candidate) => candidate.id === sermon.id);
      // Keeps each lineup's per-slide backgrounds on the same slides after slides move or are removed.
      const lineupSongLooks = { ...previousState.lineupSongLooks };
      for (const lineup of previousState.lineups) {
        for (const entry of lineup.entries) {
          const lookIds = lineupSongLooks[lineup.id]?.[entry.id];
          if (entry.songId !== sermon.id || !lookIds) continue;
          lineupSongLooks[lineup.id] = {
            ...lineupSongLooks[lineup.id],
            [entry.id]: sourceIndexes.map((sourceIndex) => (sourceIndex === null ? null : lookIds[sourceIndex] ?? null)),
          };
        }
      }
      return {
        sermons: isExisting
          ? previousState.sermons.map((candidate) => (candidate.id === sermon.id ? sermon : candidate))
          : [sermon, ...previousState.sermons],
        lineupSongLooks,
      };
    });
    return sermon.id;
  }, [patch, sermons, deleteUnusedSlidePages]);

  // Saves slide edits made from the slides panel while a sermon is loaded.
  const saveSermonSections = useCallback((sermonId: string, sections: Section[]) => {
    const existing = sermons.find((candidate) => candidate.id === sermonId);
    if (!existing) return;
    const sermon = { ...existing, sections, updatedAt: Date.now() };
    getRepository().upsertSermon(sermon);
    patch((previousState) => ({
      sermons: previousState.sermons.map((candidate) => (candidate.id === sermonId ? sermon : candidate)),
    }));
    deleteUnusedSlidePages(lookIdsOf(existing.sections), sermons.map((candidate) => (candidate.id === sermonId ? sermon : candidate)));
  }, [patch, sermons, deleteUnusedSlidePages]);

  const deleteSermon = useCallback((sermonId: string) => {
    getRepository().deleteSermon(sermonId);
    const existing = sermons.find((candidate) => candidate.id === sermonId);
    deleteUnusedSlidePages(lookIdsOf(existing?.sections ?? []), sermons.filter((candidate) => candidate.id !== sermonId));
    patch((previousState) => ({
      sermons: previousState.sermons.filter((candidate) => candidate.id !== sermonId),
      // Falls back to the first built-in song if the deleted sermon was loaded.
      ...(previousState.songId === sermonId ? { songId: SONGS[0].id, idx: 0, mode: "songs" as const, liveEntryId: null, liveLineupId: null } : {}),
      ...(previousState.openSermonId === sermonId ? { openSermonId: null, sermonSlideIndex: 0 } : {}),
    }));
  }, [patch, sermons, deleteUnusedSlidePages]);

  return { saveSermon, saveSermonSections, deleteSermon };
}
