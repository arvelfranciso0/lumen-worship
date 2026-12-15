"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
import { SONGS, type Section, type Sermon } from "../data";
import { revealKeyOf, type LumenState } from "../lumenState";
import { createSermonId } from "../sermons/sermons";
import { lookIdsOf } from "../sermons/slideMedia";
import { PAST_START_INDEX, slideIndexAfterSave } from "../song/navigation";
import type { PatchFn } from "./useUndoRedoHistory";

export type SermonDraft = Pick<Sermon, "title" | "preacher" | "date" | "series" | "sections" | "slideFit" | "templateId" | "untouchedKey">;

// Deletes those of candidateIds that no slide uses once the sermon library is sermonsAfter.
export type DeleteUnusedSlidePages = (candidateIds: string[], sermonsAfter: Sermon[]) => void;

// Keeps a sermon that's on screen on the same slide after its slides are added, moved or removed.
function liveSlidePatch(previousState: LumenState, sermonId: string, sourceIndexes: (number | null)[]): Partial<LumenState> {
  const savedBefore = previousState.sermons.find((candidate) => candidate.id === sermonId);
  if (!savedBefore || previousState.songId !== sermonId || previousState.mode === "bible") return {};
  const previousIndex = previousState.idx;
  const idx = slideIndexAfterSave(previousIndex, savedBefore.sections.length, sourceIndexes);
  const onRealSlide = previousIndex >= 0 && previousIndex < savedBefore.sections.length;
  // A slide that took a removed one's place starts unrevealed.
  if (onRealSlide && !sourceIndexes.includes(previousIndex)) return { idx, reveal: { key: "", step: 0 } };
  const revealMoves = previousState.reveal.key === revealKeyOf(sermonId, previousIndex);
  return { idx, ...(revealMoves ? { reveal: { ...previousState.reveal, key: revealKeyOf(sermonId, idx) } } : {}) };
}

function withoutUnset(sermon: Sermon): Sermon {
  const result = { ...sermon };
  if (!result.templateId) delete result.templateId;
  if (!result.untouchedKey) delete result.untouchedKey;
  return result;
}

// Create, edit, and delete sermons in the sermon library; imported pages they stop using are deleted straight away.
export function useSermonActions(patch: PatchFn<LumenState>, sermons: Sermon[], deleteUnusedSlidePages: DeleteUnusedSlidePages) {
  // Saves a new or edited sermon; sourceIndexes maps each saved slide to the slide it was before (null when new).
  const saveSermon = useCallback((
    sermonId: string | null, draft: SermonDraft, sourceIndexes: (number | null)[], importedPageIds: string[] = []
  ): string => {
    const previous = sermonId ? sermons.find((candidate) => candidate.id === sermonId) : undefined;
    // An edit that doesn't name the template keeps the one the sermon has.
    const kept = { templateId: previous?.templateId, untouchedKey: previous?.untouchedKey };
    const sermon: Sermon = withoutUnset({ ...kept, ...draft, id: sermonId ?? createSermonId(), updatedAt: Date.now() });
    getRepository().upsertSermon(sermon);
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
        ...liveSlidePatch(previousState, sermon.id, sourceIndexes),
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

  const renameSermon = useCallback((sermonId: string, title: string) => {
    const existing = sermons.find((candidate) => candidate.id === sermonId);
    if (!existing) return;
    const sermon = { ...existing, title, updatedAt: Date.now() };
    getRepository().upsertSermon(sermon);
    patch((previousState) => ({
      sermons: previousState.sermons.map((candidate) => (candidate.id === sermonId ? sermon : candidate)),
    }));
  }, [patch, sermons]);

  const deleteSermon = useCallback((sermonId: string) => {
    getRepository().deleteSermon(sermonId);
    const existing = sermons.find((candidate) => candidate.id === sermonId);
    deleteUnusedSlidePages(lookIdsOf(existing?.sections ?? []), sermons.filter((candidate) => candidate.id !== sermonId));
    patch((previousState) => ({
      sermons: previousState.sermons.filter((candidate) => candidate.id !== sermonId),
      // If the deleted sermon was loaded, loads the first built-in song with none of its slides showing.
      ...(previousState.songId === sermonId
        ? { songId: SONGS[0].id, idx: PAST_START_INDEX, mode: "songs" as const, liveEntryId: null, liveLineupId: null }
        : {}),
      ...(previousState.openSermonId === sermonId ? { openSermonId: null, sermonSlideIndex: 0 } : {}),
    }));
  }, [patch, sermons, deleteUnusedSlidePages]);

  return { saveSermon, saveSermonSections, renameSermon, deleteSermon };
}
