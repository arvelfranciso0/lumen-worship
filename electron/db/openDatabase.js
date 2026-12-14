// Opens the app's database at startup, starting a new one when the saved file is damaged.

const fs = require("node:fs");
const { createDb } = require("./index.js");

const SQLITE_CORRUPT = 11;
const SQLITE_NOTADB = 26;

// True when SQLite says the file itself is unreadable, not merely busy or out of reach.
function isDamagedDatabaseError(error) {
  const primaryCode = typeof error?.errcode === "number" ? error.errcode & 0xff : 0;
  if (primaryCode === SQLITE_CORRUPT || primaryCode === SQLITE_NOTADB) return true;
  return /not a database|malformed/i.test(String(error?.message ?? ""));
}

// Renames the database and its journal files out of the way; returns where the database went.
function setAsideDatabase(dbPath) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const asidePath = dbPath + ".damaged-" + stamp;
  for (const suffix of ["", "-wal", "-shm"]) {
    if (fs.existsSync(dbPath + suffix)) fs.renameSync(dbPath + suffix, asidePath + suffix);
  }
  return asidePath;
}

// Returns the open database, plus the path a damaged file was moved to (null when the file was fine).
function openDatabase(dbPath) {
  let opened = null;
  try {
    opened = createDb(dbPath);
    opened.loadAll();
    return { db: opened, damagedCopyPath: null };
  } catch (error) {
    if (opened) opened.close();
    if (!isDamagedDatabaseError(error)) throw error;
    const damagedCopyPath = setAsideDatabase(dbPath);
    return { db: createDb(dbPath), damagedCopyPath };
  }
}

module.exports = { openDatabase, isDamagedDatabaseError };
