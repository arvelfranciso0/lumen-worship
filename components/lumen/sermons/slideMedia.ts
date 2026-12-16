import type { CustomBackground, Section, Sermon, Song } from "../data";
import type { LumenState } from "../lumenState";

type SavedSlides = {
  customBackgrounds: Pick<CustomBackground, "id" | "forSlide">[];
  sermons: Sermon[];
  customSongs: Song[];
  songOverrides: Record<string, Section[]>;
  lineupSongLooks: Record<string, Record<string, (string | null)[]>>;
  look?: string;
  // The user's sermon templates, whose slides may show imported pages.
  sermonTemplates?: { sections: Section[] }[];
};

// Imported slide designs no slide, lineup, or setting points at any more; safe to delete at startup.
export function unusedSlideDesignIds(saved: SavedSlides): string[] {
  const usedIds = new Set<string>();
  const addSections = (sections: Section[]) => {
    for (const lookId of lookIdsOf(sections)) usedIds.add(lookId);
  };
  saved.sermons.forEach((sermon) => addSections(sermon.sections));
  saved.sermonTemplates?.forEach((template) => addSections(template.sections));
  saved.customSongs.forEach((song) => addSections(song.sections));
  Object.values(saved.songOverrides).forEach(addSections);
  for (const entryLooks of Object.values(saved.lineupSongLooks)) {
    for (const lookIds of Object.values(entryLooks)) for (const lookId of lookIds) if (lookId) usedIds.add(lookId);
  }
  if (saved.look) usedIds.add(saved.look);
  return saved.customBackgrounds
    .filter((background) => background.forSlide && !usedIds.has(background.id))
    .map((background) => background.id);
}

// The pages among candidateIds that nothing uses any more, so they can be deleted right away.
export function slideDesignsToDelete(candidateIds: Iterable<string>, saved: SavedSlides): string[] {
  const unusedIds = new Set(unusedSlideDesignIds(saved));
  return [...new Set(candidateIds)].filter((candidateId) => unusedIds.has(candidateId));
}

// True when a slide, a song's design or the Bible shows this background.
export function isBackgroundInUse(
  saved: Pick<LumenState, "sermons" | "customSongs" | "songOverrides" | "songMetaOverrides" | "lineupSongLooks" | "bibleLookId" | "userSermonTemplates">, lookId: string,
): boolean {
  const inSections = (sections: Section[]) => lookIdsOf(sections).includes(lookId);
  return saved.bibleLookId === lookId
    || saved.sermons.some((sermon) => inSections(sermon.sections))
    || saved.userSermonTemplates.some((template) => inSections(template.sections))
    || saved.customSongs.some((song) => inSections(song.sections))
    || Object.values(saved.songOverrides).some(inSections)
    || Object.values(saved.songMetaOverrides).some((meta) => meta.style?.lookId === lookId)
    || Object.values(saved.lineupSongLooks).some((entryLooks) => Object.values(entryLooks).some((lookIds) => lookIds.includes(lookId)));
}

// Every stored picture or video the slides show: their backgrounds and pictures placed on them.
export function lookIdsOf(sections: Section[]): string[] {
  return sections.flatMap((section) => [
    ...(section.lookId ? [section.lookId] : []),
    ...(section.textBoxes ?? []).flatMap((box) => (box.image ? [box.image] : [])),
  ]);
}
