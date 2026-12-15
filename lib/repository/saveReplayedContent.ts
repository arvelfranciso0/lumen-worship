import type { AppRepository, PersistedData } from "./types";

type SavedContent = Pick<PersistedData, "customSongs" | "lineups" | "sermons" | "songOverrides" | "songMetaOverrides">;
type ContentWriter = Pick<
  AppRepository,
  "upsertSong" | "deleteSong" | "upsertLineup" | "deleteLineup" | "upsertSermon" | "deleteSermon"
  | "setSongOverride" | "deleteSongOverride" | "setSongMetaOverride" | "deleteSongMetaOverride"
>;

// Writes only the records that differ between two versions of a keyed collection.
function writeChanges<TRecord>(
  before: Record<string, TRecord>, after: Record<string, TRecord>,
  save: (id: string, record: TRecord) => Promise<void>, remove: (id: string) => Promise<void>
): Promise<void>[] {
  return [
    ...Object.keys(before).filter((id) => !(id in after)).map(remove),
    ...Object.keys(after).filter((id) => after[id] !== before[id]).map((id) => save(id, after[id])),
  ];
}

const byId = <TRecord extends { id: string }>(records: TRecord[]) =>
  Object.fromEntries(records.map((record) => [record.id, record]));

// Saves the songs, lineups, and sermons an undo or redo changed; everything else it touches is saved with prefs.
export async function saveReplayedContent(repository: ContentWriter, before: SavedContent, replayed: Partial<SavedContent>) {
  const after = { ...before, ...replayed };
  await Promise.all([
    ...writeChanges(byId(before.customSongs), byId(after.customSongs),
      (_songId, song) => repository.upsertSong(song), (songId) => repository.deleteSong(songId)),
    ...writeChanges(byId(before.lineups), byId(after.lineups),
      (_lineupId, lineup) => repository.upsertLineup(lineup), (lineupId) => repository.deleteLineup(lineupId)),
    ...writeChanges(byId(before.sermons), byId(after.sermons),
      (_sermonId, sermon) => repository.upsertSermon(sermon), (sermonId) => repository.deleteSermon(sermonId)),
    ...writeChanges(before.songOverrides, after.songOverrides,
      (songId, sections) => repository.setSongOverride(songId, sections), (songId) => repository.deleteSongOverride(songId)),
    ...writeChanges(before.songMetaOverrides, after.songMetaOverrides,
      (songId, meta) => repository.setSongMetaOverride(songId, meta), (songId) => repository.deleteSongMetaOverride(songId)),
  ]);
}
