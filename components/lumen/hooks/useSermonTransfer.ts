"use client";

import { useCallback } from "react";
import { decodeLineupFile, encodeLineupFile, SERMON_FILE_EXTENSION, type LineupFileBackground, type LineupFileContents } from "../lineups/lineupFile";
import type { LumenState } from "../lumenState";
import { holdClose } from "./closeHold";
import { planSermonImport, type SermonImportMode } from "../sermons/sermonTransfer";
import { lookIdsOf } from "../sermons/slideMedia";
import { addVideoPosters, downloadBlob, readBackground, storeFileBackgrounds } from "./useLineupTransfer";
import type { SermonDraft } from "./useSermonActions";
import type { PatchFn } from "./useUndoRedoHistory";

type SaveSermon = (sermonId: string | null, draft: SermonDraft, sourceIndexes: (number | null)[], importedPageIds?: string[]) => string;

// Saves one sermon, with the pictures and videos its slides show, to a file, and brings such a file in.
export function useSermonTransfer(state: LumenState, patch: PatchFn<LumenState>, saveSermon: SaveSermon) {
  const { sermons, customBackgrounds, backgroundFraming, backgroundDim } = state;

  const exportSermon = useCallback(async (sermonId: string) => {
    const sermon = sermons.find((candidate) => candidate.id === sermonId);
    if (!sermon) return;
    const usedIds = new Set(lookIdsOf(sermon.sections));
    const backgrounds: LineupFileBackground[] = [];
    for (const background of customBackgrounds.filter((candidate) => usedIds.has(candidate.id))) {
      backgrounds.push(await readBackground(background, backgroundFraming[background.id], backgroundDim[background.id]));
    }
    const safeName = (sermon.title || "Sermon").replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim() || "Sermon";
    downloadBlob(encodeLineupFile({ lineups: [], songs: [], sermons: [sermon], looks: {}, backgrounds }), safeName + SERMON_FILE_EXTENSION);
  }, [sermons, customBackgrounds, backgroundFraming, backgroundDim]);

  const readSermonFile = useCallback((file: File) => decodeLineupFile(file, "sermon"), []);

  // Saves the file's sermon and any backgrounds missing here; returns the saved sermon's id.
  const importSermon = useCallback(async (contents: LineupFileContents, mode: SermonImportMode): Promise<string> => {
    const plan = planSermonImport(contents, { sermons, backgroundIds: customBackgrounds.map((background) => background.id) }, mode);
    const release = holdClose();
    const { addedBackgrounds, addedFraming, addedDim } = await storeFileBackgrounds(plan.addedBackgrounds).finally(release);
    const usedIds = new Set(lookIdsOf(plan.sermon.sections));
    patch((previousState) => ({
      customBackgrounds: [...addedBackgrounds, ...previousState.customBackgrounds],
      backgroundFraming: { ...previousState.backgroundFraming, ...addedFraming },
      backgroundDim: { ...previousState.backgroundDim, ...addedDim },
      // Brings back built-in backgrounds removed on this computer that the sermon uses.
      deletedLookIds: previousState.deletedLookIds.filter((lookId) => !usedIds.has(lookId)),
    }));
    const { title, preacher, date, series, sections, slideFit } = plan.sermon;
    const existing = sermons.find((sermon) => sermon.id === plan.sermon.id);
    const savedId = saveSermon(
      plan.sermon.id,
      { title, preacher, date, series, sections, slideFit },
      sections.map((_section, sectionIndex) => (existing && sectionIndex < existing.sections.length ? sectionIndex : null)),
    );
    addVideoPosters(addedBackgrounds, patch);
    return savedId;
  }, [sermons, customBackgrounds, patch, saveSermon]);

  return { exportSermon, readSermonFile, importSermon };
}
