import type { CustomBackground, Section, Sermon, Song } from "../data";

type SavedSlides = {
  customBackgrounds: Pick<CustomBackground, "id" | "forSlide">[];
  sermons: Sermon[];
  customSongs: Song[];
  songOverrides: Record<string, Section[]>;
  lineupSongLooks: Record<string, Record<string, (string | null)[]>>;
  look?: string;
};

// Imported slide designs no slide, lineup, or setting points at any more; safe to delete at startup.
export function unusedSlideDesignIds(saved: SavedSlides): string[] {
  const usedIds = new Set<string>();
  const addSections = (sections: Section[]) => {
    for (const section of sections) if (section.lookId) usedIds.add(section.lookId);
  };
  saved.sermons.forEach((sermon) => addSections(sermon.sections));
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

export function lookIdsOf(sections: Section[]): string[] {
  return sections.flatMap((section) => (section.lookId ? [section.lookId] : []));
}
