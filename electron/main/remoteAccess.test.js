const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  sanitizePermissions, cleanCommandArgs, cleanQueryParams, checkCommand, checkQuery, cleanSongSubmission,
  isPrivateAddress, pickLanAddresses, secretsMatch, createSecret, cleanInk,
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

test("play commands take an optional start slide, and item slides can be read", () => {
  assert.deepEqual(cleanCommandArgs("playSong", { songId: "s1", slideIndex: 3 }), { songId: "s1", slideIndex: 3 });
  assert.equal(cleanCommandArgs("playSong", { songId: "s1", slideIndex: -1 }), null);
  assert.equal(cleanCommandArgs("playSong", { songId: "s1", slideIndex: "2" }), null);
  assert.deepEqual(cleanCommandArgs("playLineupEntry", { lineupId: "l", entryId: "e", slideIndex: 0 }), { lineupId: "l", entryId: "e", slideIndex: 0 });
  assert.deepEqual(cleanCommandArgs("playSermon", { sermonId: "sermon-1", slideIndex: 2 }), { sermonId: "sermon-1", slideIndex: 2 });
  assert.deepEqual(cleanQueryParams("songSlides", { songId: "s1", extra: 1 }), { songId: "s1" });
  assert.equal(cleanQueryParams("songSlides", {}), null);
  assert.deepEqual(cleanQueryParams("lineupEntrySlides", { lineupId: "l", entryId: "e" }), { lineupId: "l", entryId: "e" });
  assert.equal(cleanQueryParams("lineupEntrySlides", { lineupId: "l" }), null);
  assert.equal(checkQuery("songSlides", ["lineups"]), "forbidden");
  assert.equal(checkQuery("songSlides", ["songs"]), "ok");
  assert.equal(checkQuery("lineupEntrySlides", ["songs"]), "forbidden");
  assert.equal(checkQuery("lineupEntrySlides", ["lineups"]), "ok");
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

test("cleanInk keeps a valid drawing and refuses anything outside its limits", () => {
  const stroke = { color: "#ef4444", width: 6, points: [0, 0, 10000, 10000] };
  assert.deepEqual(cleanInk({ slideKey: "songs|a|0", strokes: [stroke] }), { slideKey: "songs|a|0", strokes: [stroke] });
  assert.deepEqual(cleanInk({ slideKey: "songs|a|0", strokes: [] }), { slideKey: "songs|a|0", strokes: [] });
  assert.equal(cleanInk({ slideKey: "songs|a|0", strokes: [{ ...stroke, color: "url(x)" }] }), null);
  assert.equal(cleanInk({ slideKey: "songs|a|0", strokes: [{ ...stroke, width: 0 }] }), null);
  assert.equal(cleanInk({ slideKey: "songs|a|0", strokes: [{ ...stroke, points: [1, 2, 3] }] }), null);
  assert.equal(cleanInk({ slideKey: "songs|a|0", strokes: [{ ...stroke, points: [1, 20000] }] }), null);
  assert.equal(cleanInk({ slideKey: "", strokes: [] }), null);
  assert.equal(cleanInk({ slideKey: "k", strokes: Array.from({ length: 81 }, () => stroke) }), null);
});

test("notes and draw are permissions a phone can be given", () => {
  assert.deepEqual(sanitizePermissions(["notes", "draw"]).filter((permission) => permission === "notes" || permission === "draw"), ["notes", "draw"]);
});

test("phones control the slide's video with the slides permission", () => {
  assert.equal(checkCommand("video", ["slides"]), "ok");
  assert.equal(checkCommand("video", ["songs"]), "forbidden");
  assert.deepEqual(cleanCommandArgs("video", { action: "pause" }), { action: "pause" });
  assert.deepEqual(cleanCommandArgs("video", { action: "seek", time: 4 }), { action: "seek", time: 4 });
  assert.deepEqual(cleanCommandArgs("video", { action: "play", videoId: "box-2" }), { action: "play", videoId: "box-2" });
  assert.equal(cleanCommandArgs("video", { action: "seek" }), null);
  assert.equal(cleanCommandArgs("video", { action: "stop" }), null);
});
