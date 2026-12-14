const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { openDatabase, isDamagedDatabaseError } = require("./openDatabase.js");

// A fresh folder for one test's database.
function tempDbPath() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lumen-db-")), "lumen.db");
}

const damagedCopiesIn = (dbPath) => fs.readdirSync(path.dirname(dbPath)).filter((name) => name.includes(".damaged-"));

test("a missing or empty file opens as an empty library", () => {
  for (const prepare of [() => {}, (dbPath) => fs.writeFileSync(dbPath, "")]) {
    const dbPath = tempDbPath();
    prepare(dbPath);
    const { db, damagedCopyPath } = openDatabase(dbPath);
    assert.equal(damagedCopyPath, null);
    assert.deepEqual(db.loadAll().customSongs, []);
    db.close();
  }
});

test("a healthy database keeps its data and is not moved", () => {
  const dbPath = tempDbPath();
  const first = openDatabase(dbPath);
  first.db.setPrefs({ theme: "light" });
  first.db.close();
  const second = openDatabase(dbPath);
  assert.equal(second.damagedCopyPath, null);
  assert.equal(second.db.loadAll().prefs.theme, "light");
  assert.deepEqual(damagedCopiesIn(dbPath), []);
  second.db.close();
});

test("a file that isn't a database is set aside and a new one started", () => {
  for (const contents of [crypto.randomBytes(8192), "this is a text file, not a database\n".repeat(50)]) {
    const dbPath = tempDbPath();
    fs.writeFileSync(dbPath, contents);
    const { db, damagedCopyPath } = openDatabase(dbPath);
    assert.ok(damagedCopyPath);
    assert.deepEqual(fs.readFileSync(damagedCopyPath), Buffer.from(contents));
    assert.deepEqual(db.loadAll().customSongs, []);
    db.setPrefs({ theme: "light" });
    db.close();
  }
});

test("a database damaged past its first page is set aside", () => {
  const dbPath = tempDbPath();
  const first = openDatabase(dbPath);
  for (let fillerNumber = 0; fillerNumber < 200; fillerNumber += 1) {
    first.db.setPrefs({ ["filler" + fillerNumber]: "x".repeat(400) });
  }
  first.db.close();
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(dbPath + suffix, { force: true });
  const bytes = fs.readFileSync(dbPath);
  crypto.randomFillSync(bytes, 4096);
  fs.writeFileSync(dbPath, bytes);
  const { db, damagedCopyPath } = openDatabase(dbPath);
  assert.ok(damagedCopyPath);
  assert.deepEqual(db.loadAll().prefs, {});
  db.close();
});

test("only unreadable-file errors count as damage", () => {
  assert.equal(isDamagedDatabaseError({ errcode: 26, message: "file is not a database" }), true);
  assert.equal(isDamagedDatabaseError({ errcode: 11, message: "database disk image is malformed" }), true);
  assert.equal(isDamagedDatabaseError({ errcode: 267, message: "corrupt" }), true);
  assert.equal(isDamagedDatabaseError({ errcode: 5, message: "database is locked" }), false);
  assert.equal(isDamagedDatabaseError(new Error("EACCES: permission denied")), false);
});
