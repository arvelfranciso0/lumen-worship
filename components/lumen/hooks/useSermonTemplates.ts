"use client";

import { useCallback, useMemo } from "react";
import type { Section, SlideFit } from "../data";
import { decodeLineupFile, encodeLineupFile, TEMPLATE_FILE_EXTENSION, type LineupFileBackground } from "../lineups/lineupFile";
import type { LumenState } from "../lumenState";
import { lookIdsOf } from "../sermons/slideMedia";
import {
  asSermonTemplate, createSermonTemplateId, planSermonTemplateImport, type UserSermonTemplate,
} from "../sermons/userSermonTemplates";
import { templateImportMessage, uniqueTemplateName } from "../song/userTemplates";
import { holdClose } from "./closeHold";
import { addVideoPosters, downloadBlob, readBackground, storeFileBackgrounds } from "./useLineupTransfer";
import type { PatchFn } from "./useUndoRedoHistory";

// The user's own sermon templates: saving a sermon's slides under a name, renaming, deleting, and sharing them as .lumentemplate files.
export function useSermonTemplates(state: LumenState, patch: PatchFn<LumenState>) {
  const { userSermonTemplates, customBackgrounds, backgroundFraming, backgroundDim } = state;

  // The saved templates as the New page and New Slide use them.
  const sermonTemplateList = useMemo(() => userSermonTemplates.map(asSermonTemplate), [userSermonTemplates]);

  // Adds the slides as a new template, first in My templates; returns it.
  const saveSermonTemplate = useCallback((name: string, sections: Section[], slideFit: SlideFit): UserSermonTemplate => {
    const template: UserSermonTemplate = {
      id: createSermonTemplateId(), name: uniqueTemplateName(name, userSermonTemplates), sections: structuredClone(sections),
      ...(slideFit !== "fit" ? { slideFit } : {}),
    };
    patch((previousState) => ({ userSermonTemplates: [template, ...previousState.userSermonTemplates] }));
    return template;
  }, [userSermonTemplates, patch]);

  const renameSermonTemplate = useCallback((templateId: string, name: string) => {
    patch((previousState) => ({
      userSermonTemplates: previousState.userSermonTemplates.map((template) => (
        template.id === templateId ? { ...template, name: uniqueTemplateName(name, previousState.userSermonTemplates, templateId) } : template
      )),
    }));
  }, [patch]);

  // Pages only this template showed stay until the next start, when the startup sweep removes them.
  const deleteSermonTemplate = useCallback((templateId: string) => {
    patch((previousState) => ({ userSermonTemplates: previousState.userSermonTemplates.filter((template) => template.id !== templateId) }));
  }, [patch]);

  // Saves the templates, with the pictures and videos their slides show, to one file.
  const exportSermonTemplates = useCallback(async (templateIds: string[]) => {
    const templates = userSermonTemplates.filter((template) => templateIds.includes(template.id));
    if (templates.length === 0) return;
    const usedIds = new Set(templates.flatMap((template) => lookIdsOf(template.sections)));
    const backgrounds: LineupFileBackground[] = [];
    for (const background of customBackgrounds.filter((candidate) => usedIds.has(candidate.id))) {
      backgrounds.push(await readBackground(background, backgroundFraming[background.id], backgroundDim[background.id]));
    }
    const baseName = templates.length === 1 ? templates[0].name : "Lumen sermon templates";
    const safeName = baseName.replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim() || "Sermon template";
    downloadBlob(
      encodeLineupFile({ lineups: [], songs: [], sermons: [], looks: {}, backgrounds, sermonTemplates: templates }),
      safeName + TEMPLATE_FILE_EXTENSION,
    );
  }, [userSermonTemplates, customBackgrounds, backgroundFraming, backgroundDim]);

  // Adds a file's templates and any pictures or videos missing here; returns what it did in words, or throws an Error fit to show.
  const importSermonTemplates = useCallback(async (file: File): Promise<string> => {
    const contents = await decodeLineupFile(file, "sermonTemplate");
    const plan = planSermonTemplateImport(contents, {
      templates: userSermonTemplates, backgroundIds: customBackgrounds.map((background) => background.id),
    });
    const release = holdClose();
    const { addedBackgrounds, addedFraming, addedDim } = await storeFileBackgrounds(plan.addedBackgrounds).finally(release);
    patch((previousState) => ({
      userSermonTemplates: [...plan.added, ...previousState.userSermonTemplates],
      customBackgrounds: [...addedBackgrounds, ...previousState.customBackgrounds],
      backgroundFraming: { ...previousState.backgroundFraming, ...addedFraming },
      backgroundDim: { ...previousState.backgroundDim, ...addedDim },
      // Brings back built-in backgrounds removed on this computer that the templates use.
      deletedLookIds: previousState.deletedLookIds.filter((lookId) => !plan.usedLookIds.has(lookId)),
    }));
    addVideoPosters(addedBackgrounds, patch);
    return templateImportMessage(plan);
  }, [userSermonTemplates, customBackgrounds, patch]);

  return { sermonTemplateList, saveSermonTemplate, renameSermonTemplate, deleteSermonTemplate, exportSermonTemplates, importSermonTemplates };
}
