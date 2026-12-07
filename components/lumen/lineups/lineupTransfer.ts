import type { Lineup, Section, Song } from "../data";
// Plain CJS module shared with the Electron main process.
import { createId } from "../../../electron/lineupEntries.js";
import { lineupItemSections, lineupItemSongId } from "../song/lineupItems.ts";
import { matchSectionsByLabel } from "../song/sectionMatching.ts";
import type { LineupFileBackground, LineupFileContents, LineupLooks } from "./lineupFile.ts";

// What's saved on this computer; songs carry their edited details and lyrics.
export type LineupLibrary = {
  songs: Song[];
  lineups: Lineup[];
  looks: LineupLooks;
  backgroundIds: string[];
  // Songs with saved edits, including edits left behind by a deleted song.
  editedSongIds: string[];
};

// ---- Export ----

// Collects lineups with their songs, and writes out the background every slide shows on this computer.
export function collectLineups(
  lineupIds: string[], library: Pick<LineupLibrary, "songs" | "lineups" | "looks">,
  lookIds: { available: string[]; fallback: string }
): Omit<LineupFileContents, "backgrounds"> {
  const songsById = new Map(library.songs.map((song) => [song.id, song]));
  const available = new Set(lookIds.available);
  const usedSongs = new Map<string, Song>();
  const looks: LineupLooks = {};

  const lineups = library.lineups.filter((lineup) => lineupIds.includes(lineup.id)).map((lineup) => {
    const lineupLooks: LineupLooks[string] = {};
    // Leaves out songs that were deleted from the library.
    const entries = lineup.entries.filter((entry) => entry.item || songsById.has(entry.songId));
    for (const entry of entries) {
      const song = songsById.get(entry.songId);
      if (!entry.item && song) usedSongs.set(song.id, song);
      const sections = entry.item ? lineupItemSections(entry.item) : song?.sections ?? [];
      const entryLooks = library.looks[lineup.id]?.[entry.id];
      lineupLooks[entry.id] = sections.map((section, index) => {
        const lookId = entryLooks?.[index] ?? section.lookId ?? lookIds.available[0];
        return lookId && available.has(lookId) ? lookId : lookIds.fallback;
      });
    }
    looks[lineup.id] = lineupLooks;
    return { ...lineup, entries };
  });
  return { lineups, songs: [...usedSongs.values()], looks };
}

export function usedLookIds(looks: LineupLooks): Set<string> {
  const lookIds = Object.values(looks).flatMap((entryLooks) => Object.values(entryLooks).flat());
  return new Set(lookIds.filter((lookId) => lookId !== null));
}

// ---- Import ----

export type LineupImportSummary = {
  newSongs: Song[];
  // In the library already, but with different lyrics or details.
  changedSongs: Song[];
  // Identical songs saved here under another id: file id to library id.
  matchedSongIds: Map<string, string>;
  existingLineups: Lineup[];
  newBackgrounds: LineupFileBackground[];
};

// Everything that makes two copies of a song the same; empty and missing values count as equal.
function songFingerprint(song: Song): string {
  return JSON.stringify([
    song.title, song.artist, song.key, song.bpm, song.cat, song.tags, song.ccli || "",
    song.sections.map((section) => [
      section.label, section.lines, section.note || "", section.lookId || "",
      section.lines.map((_line, index) => (section.lineHighlights?.[index] ?? []).map((range) => [range.start, range.end, range.color])),
      section.lines.map((_line, index) => (section.lineChords?.[index] ?? []).map((mark) => [mark.at, mark.chord])),
    ]),
  ]);
}

// Compares a file with what's already on this computer.
export function summarizeLineupImport(contents: LineupFileContents, library: LineupLibrary): LineupImportSummary {
  const libraryFingerprintsById = new Map(library.songs.map((song) => [song.id, songFingerprint(song)]));
  const libraryIdsByFingerprint = new Map([...libraryFingerprintsById].map(([songId, fingerprint]) => [fingerprint, songId]));
  const newSongs: Song[] = [];
  const changedSongs: Song[] = [];
  const matchedSongIds = new Map<string, string>();
  for (const song of contents.songs) {
    const fingerprint = songFingerprint(song);
    const libraryFingerprint = libraryFingerprintsById.get(song.id);
    const matchedId = libraryIdsByFingerprint.get(fingerprint);
    if (libraryFingerprint === fingerprint) continue;
    if (libraryFingerprint !== undefined) changedSongs.push(song);
    else if (matchedId) matchedSongIds.set(song.id, matchedId);
    else newSongs.push(song);
  }
  return {
    newSongs, changedSongs, matchedSongIds,
    existingLineups: contents.lineups.filter((lineup) => library.lineups.some((candidate) => candidate.id === lineup.id)),
    newBackgrounds: contents.backgrounds.filter((background) => !library.backgroundIds.includes(background.id)),
  };
}

export type LineupImportChoices = { updateSongs: boolean; replaceLineups: boolean };

export type LineupImportPlan = {
  addedSongs: Song[];
  // Saved as song edits, which apply to built-in and custom songs alike.
  songEdits: { songId: string; sections: Section[]; meta: Partial<Song> }[];
  lineups: Lineup[];
  // Slide backgrounds of the imported lineups, and of other lineups whose songs changed.
  looks: LineupLooks;
  addedBackgrounds: LineupFileBackground[];
};

// Works out every change an import makes, without saving anything.
export function planLineupImport(
  contents: LineupFileContents, library: LineupLibrary, choices: LineupImportChoices
): LineupImportPlan {
  const summary = summarizeLineupImport(contents, library);
  const updatedSongs = choices.updateSongs ? summary.changedSongs : [];
  const looks: LineupLooks = {};

  // Keeps backgrounds on the right slides in this computer's other lineups when a song's slides change.
  for (const song of updatedSongs) {
    const previousSections = library.songs.find((candidate) => candidate.id === song.id)?.sections ?? [];
    const matches = matchSectionsByLabel(previousSections, song.sections);
    for (const lineup of library.lineups) {
      for (const entry of lineup.entries) {
        const entryLooks = library.looks[lineup.id]?.[entry.id];
        if (entry.songId !== song.id || !entryLooks) continue;
        looks[lineup.id] = {
          ...(looks[lineup.id] ?? library.looks[lineup.id]),
          [entry.id]: matches.map((previousIndex) => (previousIndex === null ? null : entryLooks[previousIndex] ?? null)),
        };
      }
    }
  }

  const lineups = contents.lineups.map((lineup) => {
    const keepBoth = !choices.replaceLineups && summary.existingLineups.includes(lineup);
    const lineupId = keepBoth ? createId("lineup") : lineup.id;
    const lineupLooks: LineupLooks[string] = {};
    const entries = lineup.entries.map((entry) => {
      const entryId = keepBoth ? createId("entry") : entry.id;
      lineupLooks[entryId] = contents.looks[lineup.id]?.[entry.id] ?? [];
      const songId = entry.item ? lineupItemSongId(entryId) : summary.matchedSongIds.get(entry.songId) ?? entry.songId;
      return { ...entry, id: entryId, songId };
    });
    looks[lineupId] = lineupLooks;
    return { id: lineupId, name: keepBoth ? lineup.name + " (imported)" : lineup.name, entries };
  });

  // A new song also needs its edits saved when a deleted song left old edits under the same id.
  const songsToEdit = [...updatedSongs, ...summary.newSongs.filter((song) => library.editedSongIds.includes(song.id))];
  return {
    addedSongs: summary.newSongs,
    songEdits: songsToEdit.map(({ id, sections, title, artist, key, bpm, cat, tags, ccli }) => ({
      songId: id, sections, meta: { title, artist, key, bpm, cat, tags, ccli },
    })),
    lineups, looks, addedBackgrounds: summary.newBackgrounds,
  };
}
