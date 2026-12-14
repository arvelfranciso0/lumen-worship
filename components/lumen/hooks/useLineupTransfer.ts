"use client";

import { useCallback, useMemo } from "react";
import { getRepository } from "@/lib/repository";
import type { CustomBackground, LookOption, Song } from "../data";
import {
  decodeLineupFile, encodeLineupFile, LINEUP_FILE_EXTENSION, type LineupFileBackground, type LineupFileContents,
} from "../lineups/lineupFile";
import { collectLineups, planLineupImport, usedLookIds, type LineupImportChoices, type LineupLibrary } from "../lineups/lineupTransfer";
import type { LumenState } from "../lumenState";
import { holdClose } from "./closeHold";
import { generateVideoPoster } from "../media/backgroundMedia";
import { lookIdsOf } from "../sermons/slideMedia";
import { clampFraming } from "../presentation/backgroundFraming";
import type { PatchFn } from "./useUndoRedoHistory";

const DOWNLOAD_URL_LIFETIME_MS = 10 * 60_000;

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Kept alive while the Save dialog is open and the file is being written.
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

// Reads a saved background's bytes; desktop files are named after their type ("bg-x.mp4").
export async function readBackground(
  background: CustomBackground, framing: LineupFileBackground["framing"], dim: number | undefined,
): Promise<LineupFileBackground> {
  const response = await fetch(background.url).catch(() => null);
  if (!response?.ok) {
    throw new Error("Couldn't read the background “" + background.name + "”. Change it in the lineup, or export without backgrounds.");
  }
  const data = await response.blob();
  const mimeType = background.url.startsWith("blob:")
    ? data.type
    : background.mediaType + "/" + decodeURIComponent(background.url).split(".").slice(1).join(".");
  return {
    id: background.id, name: background.name, mediaType: background.mediaType, mimeType, framing, data,
    ...(background.forSlide ? { forSlide: true } : {}),
    ...(dim ? { dim } : {}),
  };
}

// Saves a file's backgrounds on this computer, returning them with their size, position and darkening.
export async function storeFileBackgrounds(fileBackgrounds: LineupFileBackground[]) {
  const repository = getRepository();
  const addedBackgrounds: CustomBackground[] = [];
  const addedFraming: LumenState["backgroundFraming"] = {};
  const addedDim: LumenState["backgroundDim"] = {};
  for (const { id, name, mediaType, mimeType, framing, dim, forSlide, data } of fileBackgrounds) {
    // Copied into memory so the background keeps working once a USB drive is removed.
    const bytes = await data.arrayBuffer();
    await repository.addBackground({ id, name, mediaType, mimeType, data: bytes, forSlide });
    addedBackgrounds.unshift({
      id, name, mediaType, url: URL.createObjectURL(new Blob([bytes], { type: mimeType })), ...(forSlide ? { forSlide: true } : {}),
    });
    if (framing) addedFraming[id] = clampFraming(framing);
    if (dim) addedDim[id] = dim;
  }
  return { addedBackgrounds, addedFraming, addedDim };
}

// Makes the still shown for each added video once it has loaded.
export function addVideoPosters(backgrounds: CustomBackground[], patch: PatchFn<LumenState>) {
  for (const background of backgrounds) {
    if (background.mediaType !== "video") continue;
    generateVideoPoster(background.url).then((posterUrl) => {
      patch((previousState) => ({
        customBackgrounds: previousState.customBackgrounds.map((entry) => (entry.id === background.id ? { ...entry, posterUrl } : entry)),
      }));
    }).catch((error) => {
      console.error("Failed to generate poster for background " + background.id + ":", error);
    });
  }
}

// Exports lineups to a .lumen file and imports them on another computer.
export function useLineupTransfer(
  state: LumenState, patch: PatchFn<LumenState>, allSongs: Song[], allLooks: LookOption[], look: LookOption
) {
  const { lineups, sermons, lineupSongLooks, customBackgrounds, songOverrides, songMetaOverrides, backgroundFraming, backgroundDim } = state;

  const lineupLibrary = useMemo<LineupLibrary>(() => ({
    songs: allSongs.map((song) => (songOverrides[song.id] ? { ...song, sections: songOverrides[song.id] } : song)),
    sermons,
    lineups,
    looks: lineupSongLooks,
    backgroundIds: customBackgrounds.map((background) => background.id),
    editedSongIds: [...Object.keys(songOverrides), ...Object.keys(songMetaOverrides)],
  }), [allSongs, songOverrides, songMetaOverrides, sermons, lineups, lineupSongLooks, customBackgrounds]);

  // The lineups' contents, plus the uploaded images and videos they show.
  const collectForExport = useCallback((lineupIds: string[]) => {
    const collected = collectLineups(lineupIds, lineupLibrary, { available: allLooks.map((option) => option.id), fallback: look.id });
    const lookIds = usedLookIds(collected.looks);
    // Pictures placed on the slides travel with them, as their backgrounds do.
    for (const item of [...collected.songs, ...collected.sermons]) lookIdsOf(item.sections).forEach((lookId) => lookIds.add(lookId));
    return { collected, backgrounds: customBackgrounds.filter((background) => lookIds.has(background.id)) };
  }, [lineupLibrary, allLooks, look.id, customBackgrounds]);

  const exportLineups = useCallback(async (lineupIds: string[], includeBackgrounds: boolean) => {
    const { collected, backgrounds } = collectForExport(lineupIds);
    const fileBackgrounds: LineupFileBackground[] = [];
    for (const background of includeBackgrounds ? backgrounds : []) {
      fileBackgrounds.push(await readBackground(background, backgroundFraming[background.id], backgroundDim[background.id]));
    }
    const baseName = collected.lineups.length === 1 ? collected.lineups[0].name : "Lumen lineups";
    const safeName = baseName.replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim() || "Lineup";
    downloadBlob(encodeLineupFile({ ...collected, backgrounds: fileBackgrounds }), safeName + LINEUP_FILE_EXTENSION);
  }, [collectForExport, backgroundFraming, backgroundDim]);

  // Reads a picked file and opens the import dialog with its contents, or the reason it can't be used.
  const openLineupImport = useCallback(async (file: File) => {
    try {
      const contents = await decodeLineupFile(file);
      patch({ lineupImport: { fileName: file.name, contents } });
    } catch (error) {
      patch({ lineupImport: { fileName: file.name, error: error instanceof Error ? error.message : "This file couldn't be read." } });
    }
  }, [patch]);

  const importLineups = useCallback(async (contents: LineupFileContents, choices: LineupImportChoices) => {
    const release = holdClose();
    try {
      const plan = planLineupImport(contents, lineupLibrary, choices);
      const repository = getRepository();

      const { addedBackgrounds, addedFraming, addedDim } = await storeFileBackgrounds(plan.addedBackgrounds);
      for (const song of plan.addedSongs) await repository.upsertSong(song);
      for (const sermon of plan.savedSermons) await repository.upsertSermon(sermon);
      for (const { songId, sections, meta } of plan.songEdits) {
        await repository.setSongOverride(songId, sections);
        await repository.setSongMetaOverride(songId, meta);
      }
      for (const lineup of plan.lineups) await repository.upsertLineup(lineup);

      const importedById = new Map(plan.lineups.map((lineup) => [lineup.id, lineup]));
      const savedSermonsById = new Map(plan.savedSermons.map((sermon) => [sermon.id, sermon]));
      const usedLooks = usedLookIds(plan.looks);
      patch((previousState) => {
        const existingIds = new Set(previousState.lineups.map((lineup) => lineup.id));
        const activeLineup = previousState.activeLineupId ? importedById.get(previousState.activeLineupId) : undefined;
        return {
          customBackgrounds: [...addedBackgrounds, ...previousState.customBackgrounds],
          backgroundFraming: { ...previousState.backgroundFraming, ...addedFraming },
          backgroundDim: { ...previousState.backgroundDim, ...addedDim },
          // Brings back built-in backgrounds removed on this computer that the lineups use.
          deletedLookIds: previousState.deletedLookIds.filter((lookId) => !usedLooks.has(lookId)),
          customSongs: [...plan.addedSongs.slice().reverse(), ...previousState.customSongs],
          sermons: [
            ...plan.savedSermons.filter((sermon) => !previousState.sermons.some((candidate) => candidate.id === sermon.id)),
            ...previousState.sermons.map((sermon) => savedSermonsById.get(sermon.id) ?? sermon),
          ],
          songOverrides: {
            ...previousState.songOverrides,
            ...Object.fromEntries(plan.songEdits.map(({ songId, sections }) => [songId, sections])),
          },
          songMetaOverrides: {
            ...previousState.songMetaOverrides,
            ...Object.fromEntries(plan.songEdits.map(({ songId, meta }) => [songId, meta])),
          },
          lineups: [
            ...plan.lineups.filter((lineup) => !existingIds.has(lineup.id)),
            ...previousState.lineups.map((lineup) => importedById.get(lineup.id) ?? lineup),
          ],
          lineupSongLooks: { ...previousState.lineupSongLooks, ...plan.looks },
          ...(activeLineup ? { setEntries: activeLineup.entries, setName: activeLineup.name } : {}),
          viewingLineupId: plan.lineups.length === 1 ? plan.lineups[0].id : null,
          lineupImport: null,
        };
      });

      addVideoPosters(addedBackgrounds, patch);
    } finally {
      release();
    }
  }, [lineupLibrary, patch]);

  return { lineupLibrary, collectForExport, exportLineups, openLineupImport, importLineups };
}
