const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  sanitizePermissions, cleanCommandArgs, cleanQueryParams, checkCommand, checkQuery, cleanSongSubmission,
  isPrivateAddress, pickLanAddresses, secretsMatch, createSecret,
} = require("./remoteAccess.js");

test("permissions keep only known names and always include Next/Previous", () => {
  assert.deepEqual(sanitizePermissions(["bible", "admin", "slides", "bible"]), ["slides", "screen", "bible"]);
  assert.deepEqual(sanitizePermissions(["bible"]), ["slides", "screen", "bible"]);
  assert.deepEqual(sanitizePermissions("nonsense"), ["slides", "screen"]);
  assert.equal(cleanCommandArgs("clearScreen", {}) !== null && cleanCommandArgs("showScreen", { extra: 1 }) !== null, true);
});

test("commands need their permission", () => {
  assert.equal(checkCommand("next", ["slides"]), "ok");
  assert.equal(checkCommand("toggleBlack", ["slides"]), "forbidden");
  assert.equal(checkCommand("playVerse", ["bible"]), "ok");
  assert.equal(checkCommand("deleteSong", ["slides", "screen", "songs", "lineups", "bible"]), "unknown");
  assert.equal(checkQuery("bibleChapter", ["songs"]), "forbidden");
  assert.equal(checkQuery("songs", ["songs"]), "ok");
  assert.equal(checkCommand("setTranslation", ["bible"]), "forbidden");
  assert.equal(checkCommand("setTranslation", ["bibleVersion"]), "ok");
  assert.equal(checkCommand("playVerse", ["bible"], { book: "Juan", chapter: 3, verseIndex: 15, translation: "RVR" }), "forbidden");
  assert.equal(checkCommand("playVerse", ["bible", "bibleVersion"], { book: "Juan", chapter: 3, verseIndex: 15, translation: "RVR" }), "ok");
  assert.equal(checkQuery("bibleTranslations", ["bibleVersion"]), "ok");
});

test("command arguments are validated", () => {
  assert.deepEqual(cleanCommandArgs("next", { extra: 1 }), {});
  assert.deepEqual(cleanCommandArgs("goToSlide", { index: 2 }), { index: 2 });
  assert.equal(cleanCommandArgs("goToSlide", { index: -1 }), null);
  assert.equal(cleanCommandArgs("goToSlide", { index: "2" }), null);
  assert.deepEqual(cleanCommandArgs("playSong", { songId: "item:abc-1" }), { songId: "item:abc-1" });
  assert.equal(cleanCommandArgs("playSong", { songId: "<script>" }), null);
  assert.equal(cleanCommandArgs("playLineupEntry", { lineupId: "a" }), null);
  assert.deepEqual(cleanCommandArgs("playVerse", { book: "1 John", chapter: 3, verseIndex: 0 }), { book: "1 John", chapter: 3, verseIndex: 0 });
  assert.deepEqual(cleanCommandArgs("playVerse", { book: "Juan", chapter: 3, verseIndex: 0, translation: "RVR" }), { book: "Juan", chapter: 3, verseIndex: 0, translation: "RVR" });
  assert.equal(cleanCommandArgs("playVerse", { book: "Juan", chapter: 3, verseIndex: 0, translation: "" }), null);
  assert.equal(cleanQueryParams("bibleChapter", { book: "John" }), null);
  assert.deepEqual(cleanQueryParams("bibleChapter", { book: "Juan", chapter: 3, translation: "RVR" }), { book: "Juan", chapter: 3, translation: "RVR" });
  assert.deepEqual(cleanQueryParams("bibleBooks", { translation: "RVR" }), { translation: "RVR" });
  assert.deepEqual(cleanQueryParams("bibleBooks", {}), {});
  assert.equal(cleanQueryParams("bibleBooks", { translation: 5 }), null);
  assert.deepEqual(cleanCommandArgs("setTranslation", { code: "EnglishKJV" }), { code: "EnglishKJV" });
  assert.equal(cleanCommandArgs("setTranslation", { code: "" }), null);
});

test("songs sent from a phone are validated and cleaned", () => {
  assert.deepEqual(
    cleanSongSubmission({ title: "  Way   Maker ", artist: "Sinach", lyrics: "Verse 1\r\nYou are here\u0007\n" }),
    { title: "Way Maker", artist: "Sinach", lyrics: "Verse 1\nYou are here" }
  );
  assert.deepEqual(cleanSongSubmission({ title: "Song", lyrics: "words" }), { title: "Song", artist: "", lyrics: "words" });
  assert.equal(cleanSongSubmission({ title: "", lyrics: "words" }), null);
  assert.equal(cleanSongSubmission({ title: "Song", lyrics: "   " }), null);
  assert.equal(cleanSongSubmission({ title: "x".repeat(121), lyrics: "words" }), null);
  assert.equal(cleanSongSubmission({ title: "Song", lyrics: "x".repeat(20001) }), null);
  assert.equal(cleanSongSubmission({ title: 5, lyrics: "words" }), null);
});

test("only private and loopback addresses are allowed", () => {
  for (const address of ["127.0.0.1", "::1", "::ffff:192.168.1.5", "10.0.0.2", "172.20.1.1", "192.168.137.12", "fd00::1"]) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const address of ["8.8.8.8", "172.32.0.1", "::ffff:1.1.1.1", undefined]) {
    assert.equal(isPrivateAddress(address), false, String(address));
  }
});

test("LAN addresses skip virtual adapters and prefer Wi-Fi", () => {
  const addresses = pickLanAddresses({
    "vEthernet (WSL)": [{ family: "IPv4", address: "172.24.0.1", internal: false }],
    Ethernet: [{ family: "IPv4", address: "192.168.0.20", internal: false }],
    "Wi-Fi": [
      { family: "IPv6", address: "fe80::1", internal: false },
      { family: "IPv4", address: "192.168.1.20", internal: false },
    ],
    "Local Area Connection* 10": [{ family: "IPv4", address: "192.168.137.1", internal: false }],
    "Loopback Pseudo-Interface 1": [{ family: "IPv4", address: "127.0.0.1", internal: true }],
  });
  assert.deepEqual(addresses.map((entry) => entry.address), ["192.168.1.20", "192.168.137.1", "192.168.0.20"]);
});

test("secrets compare exactly", () => {
  const secret = createSecret();
  assert.equal(secret.length, 32);
  assert.equal(secretsMatch(secret, secret), true);
  assert.equal(secretsMatch(secret.slice(1), secret), false);
  assert.equal(secretsMatch(undefined, secret), false);
});

test("sermons need their own permission and a sermon id", () => {
  assert.equal(checkCommand("playSermon", ["songs"]), "forbidden");
  assert.equal(checkCommand("playSermon", ["sermons"]), "ok");
  assert.equal(checkQuery("sermons", ["songs"]), "forbidden");
  assert.equal(checkQuery("sermons", ["sermons"]), "ok");
  assert.deepEqual(cleanQueryParams("sermons", {}), {});
  assert.deepEqual(cleanCommandArgs("playSermon", { sermonId: "sermon-abc1" }), { sermonId: "sermon-abc1" });
  assert.equal(cleanCommandArgs("playSermon", { sermonId: "custom-abc" }), null);
  assert.deepEqual(sanitizePermissions(["sermons"]), ["slides", "screen", "sermons"]);
});

test("odd command and query names are unknown, never looked up as object keys", () => {
  for (const name of [{ toString: 1 }, null, 5, ["next"], "constructor", "__proto__", "toString"]) {
    assert.equal(checkCommand(name, ["slides"], {}), "unknown");
    assert.equal(checkQuery(name, ["songs"], {}), "unknown");
  }
});

test("reading another Bible version needs the version permission", () => {
  assert.equal(checkQuery("bibleChapter", ["bible"], { book: "John", chapter: 3 }), "ok");
  assert.equal(checkQuery("bibleChapter", ["bible"], { book: "John", chapter: 3, translation: "KJV" }), "forbidden");
  assert.equal(checkQuery("bibleBooks", ["bible", "bibleVersion"], { translation: "KJV" }), "ok");
});
