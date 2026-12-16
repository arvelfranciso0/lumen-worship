import type { Section, SongStyle } from "../data";
import type { LineupFileBackground, LineupFileContents } from "../lineups/lineupFile.ts";
import { cleanSongStyle, sameSongStyle, SYSTEM_SONG_STYLE } from "./songStyle.ts";

// A song design the user saved under a name, shown in the song editor's Templates tab under My templates.
export type UserSongTemplate = { id: string; name: string; style: SongStyle };

export const TEMPLATE_NAME_MAX_LENGTH = 60;
const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/i;

export function createTemplateId(): string {
  return "template-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// The name itself when it's free, else "Name (2)", "Name (3)", ...
export function uniqueTemplateName(name: string, templates: { id: string; name: string }[], exceptId?: string): string {
  const base = name.trim().slice(0, TEMPLATE_NAME_MAX_LENGTH) || "My template";
  const taken = new Set(templates.filter((template) => template.id !== exceptId).map((template) => template.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let number = 2; ; number += 1) {
    const candidate = base + " (" + number + ")";
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

// A name for a new template: "My template", or the next free "My template (n)".
export const nextTemplateName = (templates: { id: string; name: string }[]) => uniqueTemplateName("My template", templates);

// The design a template saves: the song's own, with the background every slide shares (not an imported page) in its place; null with neither.
export function templateStyleOf(style: SongStyle | null, sections: Section[], isPage: (lookId: string) => boolean): SongStyle | null {
  const firstLookId = sections[0]?.lookId;
  const sharedLookId = firstLookId && !isPage(firstLookId) && sections.every((section) => section.lookId === firstLookId) ? firstLookId : null;
  if (!sharedLookId) return style;
  return { ...(style ?? SYSTEM_SONG_STYLE), lookId: sharedLookId };
}

// The saved template with this design, if any.
export function userTemplateOf(style: SongStyle | null, templates: UserSongTemplate[]): UserSongTemplate | undefined {
  return style ? templates.find((template) => sameSongStyle(template.style, style)) : undefined;
}

// Rebuilds one saved or imported template field by field; null when it isn't one.
export function cleanUserTemplate(value: unknown): UserSongTemplate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const style = cleanSongStyle(record.style);
  const id = typeof record.id === "string" && SAFE_ID.test(record.id) ? record.id : null;
  const name = typeof record.name === "string" ? record.name.trim().slice(0, TEMPLATE_NAME_MAX_LENGTH) : "";
  if (!style || !id) return null;
  return { id, name: name || "My template", style };
}

// Saved templates as read from prefs, dropping broken ones and repeated ids.
export function cleanUserTemplates(value: unknown): UserSongTemplate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    const template = cleanUserTemplate(entry);
    if (!template || seen.has(template.id)) return [];
    seen.add(template.id);
    return [template];
  });
}

export type TemplateImportPlan = {
  added: UserSongTemplate[];
  // Templates already here with the same name and design.
  skipped: number;
  addedBackgrounds: LineupFileBackground[];
  usedLookIds: Set<string>;
};

// Works out the templates to add and the backgrounds this computer doesn't have yet, without saving anything.
export function planTemplateImport(
  contents: LineupFileContents,
  library: { templates: UserSongTemplate[]; backgroundIds: string[] },
  makeId: () => string = createTemplateId,
): TemplateImportPlan {
  const added: UserSongTemplate[] = [];
  let skipped = 0;
  for (const template of contents.songTemplates ?? []) {
    const known = [...library.templates, ...added];
    if (known.some((existing) => existing.name === template.name && sameSongStyle(existing.style, template.style))) {
      skipped += 1;
      continue;
    }
    const idTaken = known.some((existing) => existing.id === template.id);
    added.push({ ...template, id: idTaken ? makeId() : template.id, name: uniqueTemplateName(template.name, known) });
  }
  const usedLookIds = new Set(added.map((template) => template.style.lookId));
  const knownBackgrounds = new Set(library.backgroundIds);
  return {
    added,
    skipped,
    addedBackgrounds: contents.backgrounds.filter((background) => usedLookIds.has(background.id) && !knownBackgrounds.has(background.id)),
    usedLookIds,
  };
}

// What an import did, in words.
export function templateImportMessage(plan: { added: { name: string }[]; skipped: number }): string {
  const { added, skipped } = plan;
  const already = skipped === 1 ? "1 template was already here" : skipped + " templates were already here";
  if (added.length === 0) return skipped === 1 ? "This template is already in My templates." : "These templates are already in My templates.";
  const addedText = added.length === 1 ? "Added “" + added[0].name + "” to My templates" : "Added " + added.length + " templates to My templates";
  return addedText + (skipped > 0 ? "; " + already + "." : ".");
}
