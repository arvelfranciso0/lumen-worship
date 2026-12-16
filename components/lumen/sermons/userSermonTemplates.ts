import type { Section, SlideFit } from "../data";
import { cleanSermonTemplate, type LineupFileBackground, type LineupFileContents } from "../lineups/lineupFile.ts";
import { uniqueTemplateName } from "../song/userTemplates.ts";
import { slidesKey } from "./sermons.ts";
import { freshCopyOf } from "./slideAnimation.ts";
import { lookIdsOf } from "./slideMedia.ts";
import type { SermonTemplate } from "./templateParts.ts";

// A sermon's slides the user saved under a name, shown under My templates on File → New.
export type UserSermonTemplate = { id: string; name: string; sections: Section[]; slideFit?: SlideFit };

export const MY_TEMPLATES_LABEL = "My templates";

const ID_PREFIX = "mytemplate-";

export function createSermonTemplateId(): string {
  return ID_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const isUserSermonTemplateId = (templateId: string | undefined | null) => !!templateId?.startsWith(ID_PREFIX);

// A saved template in the shape the New page, its preview and New Slide use; its slides are copied, with new box ids, each time.
export function asSermonTemplate(template: UserSermonTemplate): SermonTemplate {
  const slideCount = template.sections.length;
  return {
    id: template.id,
    name: template.name,
    label: MY_TEMPLATES_LABEL,
    description: "One of your templates, with " + (slideCount === 1 ? "1 slide." : slideCount + " slides."),
    build: () => structuredClone(template.sections).map(freshCopyOf),
  };
}

// Saved templates as read from prefs, dropping broken ones and repeated ids.
export function cleanUserSermonTemplates(value: unknown): UserSermonTemplate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    const template = cleanSermonTemplate(entry);
    if (!template || !isUserSermonTemplateId(template.id) || seen.has(template.id)) return [];
    seen.add(template.id);
    return [template];
  });
}

export type SermonTemplateImportPlan = {
  added: UserSermonTemplate[];
  // Templates already here with the same name and slides.
  skipped: number;
  addedBackgrounds: LineupFileBackground[];
  usedLookIds: Set<string>;
};

// Works out the templates to add and the pictures and videos this computer doesn't have yet, without saving anything.
export function planSermonTemplateImport(
  contents: LineupFileContents,
  library: { templates: UserSermonTemplate[]; backgroundIds: string[] },
  makeId: () => string = createSermonTemplateId,
): SermonTemplateImportPlan {
  const added: UserSermonTemplate[] = [];
  let skipped = 0;
  for (const template of contents.sermonTemplates ?? []) {
    const known = [...library.templates, ...added];
    const key = slidesKey(template.sections);
    if (known.some((existing) => existing.name === template.name && slidesKey(existing.sections) === key)) {
      skipped += 1;
      continue;
    }
    const keepId = isUserSermonTemplateId(template.id) && !known.some((existing) => existing.id === template.id);
    added.push({ ...template, id: keepId ? template.id : makeId(), name: uniqueTemplateName(template.name, known) });
  }
  const usedLookIds = new Set(added.flatMap((template) => lookIdsOf(template.sections)));
  const knownBackgrounds = new Set(library.backgroundIds);
  return {
    added,
    skipped,
    addedBackgrounds: contents.backgrounds.filter((background) => usedLookIds.has(background.id) && !knownBackgrounds.has(background.id)),
    usedLookIds,
  };
}
