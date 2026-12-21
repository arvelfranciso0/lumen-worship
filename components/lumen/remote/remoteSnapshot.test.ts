import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildRemoteBibleBooks, buildRemoteBibleChapter, buildRemoteLineupList, buildRemoteLiveState, buildRemoteSermonList, buildRemoteSongList,
} from "./remoteSnapshot.ts";

const BOOKS = [
  {
    number: 43, name: "John", testament: "New" as const,
    chapters: [{ number: 3, verses: [{ number: 16, text: "For God so loved" }, { number: 17, endNumber: 18, text: "For God sent" }] }],
  },
];

const SERMON_ID = "sermon-grace";

const SONG = {
  id: "amazing", title: "Amazing Grace", artist: "Newton", key: "G", bpm: "", cat: "", tags: [], fav: false, when: "",
  sections: [],
};

test("live state reports the current and next slide and only the fields for its mode", () => {
  const liveState = buildRemoteLiveState({
    mode: "lineups", title: "Amazing Grace", subtitle: "Newton",
    slides: [{ label: "Verse 1", lines: ["", "Amazing grace how sweet the sound that saved a wretch like me I once was lost"] }],
    idx: 0, next: { label: "Chorus", lines: ["My chains are gone"] },
    blank: false, black: true, songId: "amazing", liveLineupId: "sunday", liveEntryId: "entry-1", book: "John", chapter: 3, translation: "KJV",
  });
  assert.equal(liveState.current?.label, "Verse 1");
  assert.equal(liveState.translation, "KJV");
  assert.equal(liveState.next?.label, "Chorus");
  assert.ok(liveState.slides[0].preview.endsWith("…"));
  assert.ok(liveState.slides[0].preview.length <= 70);
  assert.equal(liveState.liveEntryId, "entry-1");
  assert.equal(liveState.bibleBook, null);
  assert.equal(liveState.black, true);
});

test("live state on the blank overflow position has no current slide", () => {
  const liveState = buildRemoteLiveState({
    mode: "songs", title: "Song", subtitle: "", slides: [{ label: "Verse 1", lines: ["a"] }], idx: 1, next: undefined,
    blank: false, black: false, songId: "song", liveLineupId: "sunday", liveEntryId: "entry-1", book: "John", chapter: 3, translation: "KJV",
  });
  assert.equal(liveState.current, null);
  assert.equal(liveState.liveLineupId, null);
});

test("live state marks a sermon and carries its notes and slide key", () => {
  const liveState = buildRemoteLiveState({
    mode: "songs", title: "Grace", subtitle: "", idx: 0,
    slides: [{ label: "Slide 1", lines: ["Grace"], note: "  Tell the story  " }, { label: "Slide 2", lines: ["Faith"] }],
    next: { label: "Slide 2", lines: ["Faith"], note: " " },
    blank: false, black: false, songId: SERMON_ID, liveLineupId: null, liveEntryId: null, book: "John", chapter: 3, translation: "KJV",
  });
  assert.equal(liveState.isSermon, true);
  assert.equal(liveState.current?.note, "Tell the story");
  assert.equal(liveState.next?.note, undefined);
  assert.equal(liveState.slideCount, 2);
  assert.equal(liveState.slideKey, "songs|" + SERMON_ID + "|0");
});

test("song list is sorted by title", () => {
  const songs = buildRemoteSongList([{ ...SONG, id: "b", title: "Way Maker" }, SONG], new Map([["amazing", "amazing grace how sweet the sound"]]));
  assert.deepEqual(songs.map((song) => song.id), ["amazing", "b"]);
  assert.deepEqual(songs.map((song) => song.searchText), ["amazing grace how sweet the sound", ""]);
});

test("lineup list names items and missing songs", () => {
  const lineups = buildRemoteLineupList(
    [{ id: "sunday", name: "Sunday", entries: [
      { id: "entry-1", songId: "amazing" },
      { id: "entry-2", songId: "item:entry-2", item: { type: "standby" } },
      { id: "entry-3", songId: "gone" },
    ] }],
    (songId) => (songId === "amazing" ? SONG : songId === "item:entry-2" ? { ...SONG, title: "Standby" } : undefined)
  );
  assert.deepEqual(lineups[0].entries.map((entry) => [entry.title, entry.kind]), [
    ["Amazing Grace", "song"], ["Standby", "standby"], ["Missing song", "song"],
  ]);
});

test("Bible books list chapter numbers and chapters list verse labels", () => {
  assert.deepEqual(buildRemoteBibleBooks(BOOKS), [{ name: "John", testament: "New", chapters: [3] }]);
  assert.deepEqual(buildRemoteBibleChapter(BOOKS, "John", 3)?.map((verse) => verse.label), ["16", "17-18"]);
  assert.equal(buildRemoteBibleChapter(BOOKS, "John", 4), null);
});

test("sermon list is newest first with preacher and date underneath", () => {
  const sermon = (id: string, title: string, date: string) => ({
    id, title, preacher: "Pastor Sam", date, series: "", updatedAt: 0, sections: [{ label: "1", lines: ["Hope"] }],
  });
  const list = buildRemoteSermonList([sermon("sermon-old", "Older", "2026-11-01"), sermon("sermon-new", "", "2026-12-13")]);
  assert.deepEqual(list.map((entry) => entry.title), ["Untitled sermon", "Older"]);
  assert.equal(list[1].subtitle.includes("Pastor Sam"), true);
});

test("before Present the phones see nothing on screen", () => {
  const liveState = buildRemoteLiveState({
    mode: "songs", title: "Sermon 5", subtitle: "", slides: [{ label: "Title", lines: ["Hope"], note: "Welcome" }], idx: 0, next: undefined,
    blank: false, black: false, songId: "sermon-5", liveLineupId: null, liveEntryId: null, book: "John", chapter: 3, translation: "KJV",
    hasVideo: true, presenting: false,
  });
  assert.equal(liveState.presenting, false);
  assert.equal(liveState.title, "Not presenting");
  assert.equal(liveState.current, null);
  assert.equal(liveState.liveSongId, null);
  assert.equal(liveState.isSermon, false);
  assert.equal(liveState.hasVideo, false);
  assert.deepEqual(liveState.slides, []);
  assert.equal(liveState.translation, "KJV");
});
