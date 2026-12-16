// SQLite schema definition and migrations.

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS songs (
    id TEXT PRIMARY KEY, title TEXT, artist TEXT, song_key TEXT, bpm TEXT,
    cat TEXT, tags TEXT, fav INTEGER, when_used TEXT, sections TEXT
  );
  CREATE TABLE IF NOT EXISTS lineups (
    id TEXT PRIMARY KEY, name TEXT, song_ids TEXT, entries TEXT
  );
  CREATE TABLE IF NOT EXISTS song_overrides (
    song_id TEXT PRIMARY KEY, sections TEXT
  );
  CREATE TABLE IF NOT EXISTS prefs (
    key TEXT PRIMARY KEY, value TEXT
  );
  CREATE TABLE IF NOT EXISTS backgrounds (
    id TEXT PRIMARY KEY, name TEXT, media_type TEXT, mime_type TEXT, file_name TEXT
  );
  CREATE TABLE IF NOT EXISTS bible_translations (
    code TEXT PRIMARY KEY, language TEXT, name TEXT, license TEXT, link TEXT,
    file_name TEXT, downloaded_at INTEGER, size_bytes INTEGER, format TEXT DEFAULT 'json'
  );
  CREATE TABLE IF NOT EXISTS song_meta_overrides (
    song_id TEXT PRIMARY KEY, patch TEXT
  );
  CREATE TABLE IF NOT EXISTS sermons (
    id TEXT PRIMARY KEY, title TEXT, preacher TEXT, sermon_date TEXT, series TEXT, sections TEXT, updated_at INTEGER
  );
`;

// Adds columns to existing tables that predate them.
function migrateSchema(db) {
  for (const statement of [
    "ALTER TABLE bible_translations ADD COLUMN language TEXT DEFAULT ''",
    "ALTER TABLE bible_translations ADD COLUMN license TEXT DEFAULT ''",
    "ALTER TABLE bible_translations ADD COLUMN link TEXT",
    // Backfills existing rows to the 'json' format default.
    "ALTER TABLE bible_translations ADD COLUMN format TEXT DEFAULT 'json'",
    "ALTER TABLE songs ADD COLUMN ccli TEXT DEFAULT ''",
    // Null until loadAll() migrates the row's song_ids into entries.
    "ALTER TABLE lineups ADD COLUMN entries TEXT",
    "ALTER TABLE backgrounds ADD COLUMN for_slide INTEGER DEFAULT 0",
    "ALTER TABLE sermons ADD COLUMN slide_fit TEXT",
    "ALTER TABLE sermons ADD COLUMN template_id TEXT",
    "ALTER TABLE sermons ADD COLUMN untouched_key TEXT",
    "ALTER TABLE lineups ADD COLUMN service_date TEXT",
  ]) {
    try { db.exec(statement); } catch { /* column already exists */ }
  }
}

module.exports = { SCHEMA, migrateSchema };
