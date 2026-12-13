import type { BibleTranslation, Lineup, Section, Sermon, Song } from "@/components/lumen/data";
import type { AppRepository, NewBackgroundInput, NewBibleTranslationInput, PersistedData, PersistedPrefs } from "./types";
// Plain CJS module shared verbatim with electron/preload.js.
import { parseBibleXml } from "../../electron/bibleXml.js";
import { migratePersistedLineups } from "../../electron/lineupEntries.js";
import { del, getAll, getOne, openDb, put } from "./idbHelpers";

type StoredBackground = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  mimeType: string;
  data: ArrayBuffer;
  forSlide?: boolean;
};

type LegacyLineup = { id: string; name: string; songIds: string[] };

type StoredBibleTranslation = {
  code: string;
  language: string;
  name: string;
  license: string;
  link: string | null;
  downloadedAt: number;
  sizeBytes: number;
  // Parsed once at import time and persisted directly.
  parsedData?: BibleTranslation;
  // Raw file bytes, only present on rows written before parsedData existed.
  data?: ArrayBuffer;
  format?: "json" | "xml";
};

// Writes every key of a prefs patch in one transaction.
async function writePrefs(db: IDBDatabase, patch: PersistedPrefs) {
  const tx = db.transaction("prefs", "readwrite");
  const store = tx.objectStore("prefs");
  for (const [key, value] of Object.entries(patch)) {
    store.put({ key, value });
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function createIndexedDbRepository(): AppRepository {
  const dbPromise = openDb();

  return {
    async loadAll(): Promise<PersistedData> {
      const db = await dbPromise;
      const [customSongs, rawLineups, overrideRows, prefRows, backgroundRows, bibleTranslationRows, songMetaOverrideRows, sermons] = await Promise.all([
        getAll<Song>(db, "songs"),
        // Lineups saved before entries existed still carry songIds.
        getAll<Lineup | LegacyLineup>(db, "lineups"),
        getAll<{ songId: string; sections: Section[] }>(db, "songOverrides"),
        getAll<{ key: string; value: unknown }>(db, "prefs"),
        getAll<StoredBackground>(db, "backgrounds"),
        getAll<StoredBibleTranslation>(db, "bibleTranslations"),
        getAll<{ songId: string; patch: Partial<Song> }>(db, "songMetaOverrides"),
        getAll<Sermon>(db, "sermons"),
      ]);
      const songOverrides = Object.fromEntries(overrideRows.map((r) => [r.songId, r.sections]));
      const songMetaOverrides = Object.fromEntries(songMetaOverrideRows.map((r) => [r.songId, r.patch]));
      const rawPrefs = Object.fromEntries(prefRows.map((r) => [r.key, r.value])) as PersistedPrefs;
      const migration = migratePersistedLineups(rawLineups, rawPrefs);
      const lineups = migration.lineups as Lineup[];
      const prefs = migration.prefs as PersistedPrefs;
      await Promise.all((migration.changedLineups as Lineup[]).map((lineup) => put(db, "lineups", lineup)));
      if (Object.keys(migration.prefsPatch).length > 0) await writePrefs(db, migration.prefsPatch as PersistedPrefs);
      const customBackgrounds = backgroundRows.map((row) => ({
        id: row.id,
        name: row.name,
        mediaType: row.mediaType,
        url: URL.createObjectURL(new Blob([row.data], { type: row.mimeType })),
        ...(row.forSlide ? { forSlide: true } : {}),
      }));
      const downloadedBibleTranslations = bibleTranslationRows.map((row) => ({
        code: row.code,
        language: row.language,
        name: row.name,
        license: row.license,
        link: row.link,
        downloadedAt: row.downloadedAt,
        sizeBytes: row.sizeBytes,
      }));
      return { customSongs, lineups, sermons, customBackgrounds, downloadedBibleTranslations, songOverrides, songMetaOverrides, prefs };
    },

    async upsertSong(song: Song) {
      const db = await dbPromise;
      await put(db, "songs", song);
    },

    async deleteSong(id: string) {
      const db = await dbPromise;
      await del(db, "songs", id);
    },

    async upsertLineup(lineup: Lineup) {
      const db = await dbPromise;
      await put(db, "lineups", lineup);
    },

    async deleteLineup(id: string) {
      const db = await dbPromise;
      await del(db, "lineups", id);
    },

    async upsertSermon(sermon: Sermon) {
      await put(await dbPromise, "sermons", sermon);
    },

    async deleteSermon(id: string) {
      await del(await dbPromise, "sermons", id);
    },

    async setSongOverride(songId: string, sections: Section[]) {
      const db = await dbPromise;
      await put(db, "songOverrides", { songId, sections });
    },

    async deleteSongOverride(songId: string) {
      await del(await dbPromise, "songOverrides", songId);
    },

    async setPrefs(patch: PersistedPrefs) {
      await writePrefs(await dbPromise, patch);
    },

    async addBackground(input: NewBackgroundInput) {
      const db = await dbPromise;
      const record: StoredBackground = {
        id: input.id, name: input.name, mediaType: input.mediaType, mimeType: input.mimeType, data: input.data,
        ...(input.forSlide ? { forSlide: true } : {}),
      };
      await put(db, "backgrounds", record);
    },

    async deleteBackground(id: string) {
      const db = await dbPromise;
      await del(db, "backgrounds", id);
    },

    async addBibleTranslation(input: NewBibleTranslationInput) {
      const db = await dbPromise;
      // Parse once at import time rather than storing raw bytes.
      const text = new TextDecoder().decode(input.data);
      const parsedData = input.format === "xml" ? (parseBibleXml(text) as BibleTranslation) : (JSON.parse(text) as BibleTranslation);
      const record: StoredBibleTranslation = {
        code: input.code, language: input.language, name: input.name, license: input.license, link: input.link,
        parsedData, downloadedAt: Date.now(), sizeBytes: input.data.byteLength,
      };
      await put(db, "bibleTranslations", record);
    },

    async deleteBibleTranslation(code: string) {
      const db = await dbPromise;
      await del(db, "bibleTranslations", code);
    },

    async getBibleTranslationData(code: string): Promise<BibleTranslation | null> {
      const db = await dbPromise;
      const row = await getOne<StoredBibleTranslation>(db, "bibleTranslations", code);
      if (!row) return null;
      if (row.parsedData) return row.parsedData;
      // Legacy row: parse the raw bytes since parsedData wasn't stored yet.
      const text = new TextDecoder().decode(row.data as ArrayBuffer);
      return row.format === "xml" ? (parseBibleXml(text) as BibleTranslation) : (JSON.parse(text) as BibleTranslation);
    },

    async setSongMetaOverride(songId: string, patch: Partial<Song>) {
      const db = await dbPromise;
      await put(db, "songMetaOverrides", { songId, patch });
    },

    async deleteSongMetaOverride(songId: string) {
      await del(await dbPromise, "songMetaOverrides", songId);
    },
  };
}
