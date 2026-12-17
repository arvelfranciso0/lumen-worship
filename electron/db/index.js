// SQLite persistence for the Electron main process.

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { parseBibleXml } = require("../bibleXml.js");
const { SCHEMA, migrateSchema } = require("./schema.js");
const { migratePersistedLineups } = require("../lineupEntries.js");
const { rowToSong, rowToLineup, rowToBackground, rowToDownloadedBibleTranslation, rowToSermon } = require("./mappers.js");
const { resolveWithinDir, translationFileStem } = require("../fsSecurity.js");

// What an uploaded background's id and file extension may contain.
const SAFE_BACKGROUND_ID = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const SAFE_EXTENSION = /^[a-z0-9+-][a-z0-9.+-]{0,31}$/i;

function createDb(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    // Enables WAL mode for cheaper commits on frequent writes.
    db.exec("PRAGMA journal_mode = WAL");
    db.exec(SCHEMA);
    migrateSchema(db);
  } catch (error) {
    // Releases the file so a damaged one can be moved aside.
    db.close();
    throw error;
  }
  const backgroundsDir = path.join(path.dirname(dbPath), "backgrounds");
  fs.mkdirSync(backgroundsDir, { recursive: true });
  const bibleTranslationsDir = path.join(path.dirname(dbPath), "bibleTranslations");
  fs.mkdirSync(bibleTranslationsDir, { recursive: true });

  function upsertLineup(lineup) {
    db.prepare(
      `INSERT INTO lineups (id, name, song_ids, entries, service_date) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, song_ids=excluded.song_ids, entries=excluded.entries, service_date=excluded.service_date`
    ).run(
      // song_ids is still written so an older build can read the lineup.
      lineup.id, lineup.name, JSON.stringify(lineup.entries.map((entry) => entry.songId)), JSON.stringify(lineup.entries), lineup.date || null
    );
  }

  function setPrefs(patch) {
    const stmt = db.prepare(
      `INSERT INTO prefs (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    );
    // Wraps all key writes in a single transaction.
    db.exec("BEGIN");
    try {
      for (const [key, value] of Object.entries(patch)) {
        stmt.run(key, JSON.stringify(value));
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    loadAll() {
      const customSongs = db.prepare("SELECT * FROM songs").all().map(rowToSong);
      const rawLineups = db.prepare("SELECT * FROM lineups").all().map(rowToLineup);
      const overrideRows = db.prepare("SELECT * FROM song_overrides").all();
      const songOverrides = Object.fromEntries(
        overrideRows.map((r) => [r.song_id, JSON.parse(r.sections)])
      );
      const prefRows = db.prepare("SELECT * FROM prefs").all();
      const rawPrefs = Object.fromEntries(prefRows.map((r) => [r.key, JSON.parse(r.value)]));
      const { lineups, prefs, changedLineups, prefsPatch } = migratePersistedLineups(rawLineups, rawPrefs);
      for (const lineup of changedLineups) upsertLineup(lineup);
      if (Object.keys(prefsPatch).length > 0) setPrefs(prefsPatch);
      const customBackgrounds = db.prepare("SELECT * FROM backgrounds").all().map(rowToBackground);
      const downloadedBibleTranslations = db.prepare("SELECT * FROM bible_translations").all().map(rowToDownloadedBibleTranslation);
      const songMetaOverrideRows = db.prepare("SELECT * FROM song_meta_overrides").all();
      const songMetaOverrides = Object.fromEntries(
        songMetaOverrideRows.map((r) => [r.song_id, JSON.parse(r.patch)])
      );
      const sermons = db.prepare("SELECT * FROM sermons").all().map(rowToSermon);
      return { customSongs, lineups, sermons, customBackgrounds, downloadedBibleTranslations, songOverrides, songMetaOverrides, prefs };
    },

    upsertSong(song) {
      db.prepare(
        `INSERT INTO songs (id, title, artist, song_key, bpm, cat, tags, fav, when_used, sections, ccli)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title=excluded.title, artist=excluded.artist, song_key=excluded.song_key, bpm=excluded.bpm,
           cat=excluded.cat, tags=excluded.tags, fav=excluded.fav, when_used=excluded.when_used, sections=excluded.sections,
           ccli=excluded.ccli`
      ).run(
        song.id, song.title, song.artist, song.key, song.bpm,
        song.cat, JSON.stringify(song.tags), song.fav ? 1 : 0, song.when, JSON.stringify(song.sections), song.ccli || ""
      );
    },

    deleteSong(id) {
      db.prepare("DELETE FROM songs WHERE id = ?").run(id);
    },

    upsertLineup,

    deleteLineup(id) {
      db.prepare("DELETE FROM lineups WHERE id = ?").run(id);
    },

    upsertSermon(sermon) {
      db.prepare(
        `INSERT INTO sermons (id, title, preacher, sermon_date, series, sections, updated_at, slide_fit, template_id, untouched_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title=excluded.title, preacher=excluded.preacher, sermon_date=excluded.sermon_date, series=excluded.series,
           sections=excluded.sections, updated_at=excluded.updated_at, slide_fit=excluded.slide_fit,
           template_id=excluded.template_id, untouched_key=excluded.untouched_key`
      ).run(
        sermon.id, sermon.title, sermon.preacher, sermon.date, sermon.series, JSON.stringify(sermon.sections), sermon.updatedAt,
        sermon.slideFit ?? null, sermon.templateId ?? null, sermon.untouchedKey ?? null
      );
    },

    deleteSermon(id) {
      db.prepare("DELETE FROM sermons WHERE id = ?").run(id);
    },

    setSongOverride(songId, sections) {
      db.prepare(
        `INSERT INTO song_overrides (song_id, sections) VALUES (?, ?)
         ON CONFLICT(song_id) DO UPDATE SET sections=excluded.sections`
      ).run(songId, JSON.stringify(sections));
    },

    deleteSongOverride(songId) {
      db.prepare("DELETE FROM song_overrides WHERE song_id = ?").run(songId);
    },

    setPrefs,

    // Writes the uploaded media file asynchronously.
    async addBackground({ id, name, mediaType, mimeType, data, forSlide }) {
      if (!SAFE_BACKGROUND_ID.test(String(id))) throw new Error("invalid background id");
      const extension = String(mimeType).split("/")[1] || "bin";
      if (!SAFE_EXTENSION.test(extension)) throw new Error("invalid background type");
      const fileName = id + "." + extension;
      const filePath = resolveWithinDir(backgroundsDir, fileName);
      if (!filePath) throw new Error("resolved path escapes its containing directory: " + fileName);
      await fs.promises.writeFile(filePath, Buffer.from(data));
      db.prepare(
        `INSERT INTO backgrounds (id, name, media_type, mime_type, file_name, for_slide) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, media_type=excluded.media_type, mime_type=excluded.mime_type, file_name=excluded.file_name,
           for_slide=excluded.for_slide`
      ).run(id, name, mediaType, mimeType, fileName, forSlide ? 1 : 0);
    },

    deleteBackground(id) {
      const row = db.prepare("SELECT file_name FROM backgrounds WHERE id = ?").get(id);
      const filePath = row && resolveWithinDir(backgroundsDir, row.file_name);
      if (filePath) {
        try { fs.unlinkSync(filePath); } catch { /* already gone */ }
      }
      db.prepare("DELETE FROM backgrounds WHERE id = ?").run(id);
    },

    // Writes the translation file asynchronously.
    async addBibleTranslation({ code, language, name, license, link, data, format }) {
      // Restricts format to "xml" or "json", defaulting to "json".
      const safeFormat = format === "xml" ? "xml" : "json";
      // Parses XML once at import time and stores it as JSON.
      const bytesToStore = safeFormat === "xml"
        ? Buffer.from(JSON.stringify(parseBibleXml(Buffer.from(data).toString("utf-8"))))
        : Buffer.from(data);
      const storedFormat = safeFormat === "xml" ? "json" : safeFormat;
      const fileName = translationFileStem(code) + "." + storedFormat;
      const filePath = resolveWithinDir(bibleTranslationsDir, fileName);
      // Throws if the resolved path escapes bibleTranslationsDir.
      if (!filePath) throw new Error("resolved path escapes its containing directory: " + fileName);
      // Removes the old file if re-importing changes its extension.
      const previousRow = db.prepare("SELECT file_name FROM bible_translations WHERE code = ?").get(code);
      await fs.promises.writeFile(filePath, bytesToStore);
      if (previousRow && previousRow.file_name !== fileName) {
        try { fs.unlinkSync(path.join(bibleTranslationsDir, previousRow.file_name)); } catch { /* already gone */ }
      }
      db.prepare(
        `INSERT INTO bible_translations (code, language, name, license, link, file_name, downloaded_at, size_bytes, format)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           language=excluded.language, name=excluded.name, license=excluded.license, link=excluded.link,
           file_name=excluded.file_name, downloaded_at=excluded.downloaded_at, size_bytes=excluded.size_bytes,
           format=excluded.format`
      ).run(code, language, name, license, link, fileName, Date.now(), data.byteLength, storedFormat);
    },

    deleteBibleTranslation(code) {
      const row = db.prepare("SELECT file_name FROM bible_translations WHERE code = ?").get(code);
      if (row) {
        try { fs.unlinkSync(path.join(bibleTranslationsDir, row.file_name)); } catch { /* already gone */ }
      }
      db.prepare("DELETE FROM bible_translations WHERE code = ?").run(code);
    },

    // Returns the raw translation file text and format, unparsed.
    async getBibleTranslationData(code) {
      const row = db.prepare("SELECT file_name, format FROM bible_translations WHERE code = ?").get(code);
      if (!row) return null;
      try {
        const text = await fs.promises.readFile(path.join(bibleTranslationsDir, row.file_name), "utf-8");
        return { text, format: row.format };
      } catch {
        return null;
      }
    },

    setSongMetaOverride(songId, patch) {
      db.prepare(
        `INSERT INTO song_meta_overrides (song_id, patch) VALUES (?, ?)
         ON CONFLICT(song_id) DO UPDATE SET patch=excluded.patch`
      ).run(songId, JSON.stringify(patch));
    },

    deleteSongMetaOverride(songId) {
      db.prepare("DELETE FROM song_meta_overrides WHERE song_id = ?").run(songId);
    },

    close() {
      db.close();
    },
  };
}

module.exports = { createDb };
