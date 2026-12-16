"use client";

import { useCallback } from "react";
import type { SongStyle } from "../data";
import { decodeLineupFile, encodeLineupFile, SONG_TEMPLATE_FILE_EXTENSION, type LineupFileBackground } from "../lineups/lineupFile";
import type { LumenState } from "../lumenState";
import { createTemplateId, planTemplateImport, templateImportMessage, uniqueTemplateName, type UserSongTemplate } from "../song/userTemplates";
import { holdClose } from "./closeHold";
import { addVideoPosters, downloadBlob, readBackground, storeFileBackgrounds } from "./useLineupTransfer";
import type { PatchFn } from "./useUndoRedoHistory";

// The user's own song templates: saving a design under a name, renaming, deleting, and sharing them as .lumentemplate files.
export function useSongTemplates(state: LumenState, patch: PatchFn<LumenState>) {
  const { userSongTemplates, customBackgrounds, backgroundFraming, backgroundDim } = state;

  // Adds the design as a new template, first in My templates; returns it.
  const saveSongTemplate = useCallback((name: string, style: SongStyle): UserSongTemplate => {
    const template = { id: createTemplateId(), name: uniqueTemplateName(name, userSongTemplates), style };
    patch((previousState) => ({ userSongTemplates: [template, ...previousState.userSongTemplates] }));
    return template;
  }, [userSongTemplates, patch]);

  const renameSongTemplate = useCallback((templateId: string, name: string) => {
    patch((previousState) => ({
      userSongTemplates: previousState.userSongTemplates.map((template) => (
        template.id === templateId ? { ...template, name: uniqueTemplateName(name, previousState.userSongTemplates, templateId) } : template
      )),
    }));
  }, [patch]);

  const deleteSongTemplate = useCallback((templateId: string) => {
    patch((previousState) => ({ userSongTemplates: previousState.userSongTemplates.filter((template) => template.id !== templateId) }));
  }, [patch]);

  // Saves the templates, with the uploaded backgrounds they use, to one file.
  const exportSongTemplates = useCallback(async (templateIds: string[]) => {
    const templates = userSongTemplates.filter((template) => templateIds.includes(template.id));
    if (templates.length === 0) return;
    const usedIds = new Set(templates.map((template) => template.style.lookId));
    const backgrounds: LineupFileBackground[] = [];
    for (const background of customBackgrounds.filter((candidate) => usedIds.has(candidate.id))) {
      backgrounds.push(await readBackground(background, backgroundFraming[background.id], backgroundDim[background.id]));
    }
    const baseName = templates.length === 1 ? templates[0].name : "Lumen song templates";
    const safeName = baseName.replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim() || "Song template";
    downloadBlob(
      encodeLineupFile({ lineups: [], songs: [], sermons: [], looks: {}, backgrounds, songTemplates: templates }),
      safeName + SONG_TEMPLATE_FILE_EXTENSION,
    );
  }, [userSongTemplates, customBackgrounds, backgroundFraming, backgroundDim]);

  // Adds a file's templates and any backgrounds missing here; returns what it did in words, or throws an Error fit to show.
  const importSongTemplates = useCallback(async (file: File): Promise<string> => {
    const contents = await decodeLineupFile(file, "template");
    const plan = planTemplateImport(contents, { templates: userSongTemplates, backgroundIds: customBackgrounds.map((background) => background.id) });
    const release = holdClose();
    const { addedBackgrounds, addedFraming, addedDim } = await storeFileBackgrounds(plan.addedBackgrounds).finally(release);
    patch((previousState) => ({
      userSongTemplates: [...plan.added, ...previousState.userSongTemplates],
      customBackgrounds: [...addedBackgrounds, ...previousState.customBackgrounds],
      backgroundFraming: { ...previousState.backgroundFraming, ...addedFraming },
      backgroundDim: { ...previousState.backgroundDim, ...addedDim },
      // Brings back built-in backgrounds removed on this computer that the templates use.
      deletedLookIds: previousState.deletedLookIds.filter((lookId) => !plan.usedLookIds.has(lookId)),
    }));
    addVideoPosters(addedBackgrounds, patch);
    return templateImportMessage(plan);
  }, [userSongTemplates, customBackgrounds, patch]);

  return { saveSongTemplate, renameSongTemplate, deleteSongTemplate, exportSongTemplates, importSongTemplates };
}
