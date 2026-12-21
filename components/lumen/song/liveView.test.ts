import { test } from "node:test";
import assert from "node:assert/strict";
import type { LumenState } from "../lumenState";
import { endSermonPatch, goLivePatch, isSongLive, liveTargetOf, previewPatch, sameTarget, servicePlaceOf, viewOf } from "./liveView.ts";

const LINEUP = { id: "lineup-a", name: "Sunday", entries: [{ id: "entry-1", songId: "s1" }, { id: "entry-2", songId: "s2" }] };

const STATE = {
  mode: "songs", songId: "s1", book: "Genesis", chapter: 1, liveLineupId: null, liveEntryId: null, idx: 3,
  sidebarTab: "songs", views: {}, lineups: [LINEUP], activeLineupId: null, setEntries: [], setName: "",
  reveal: { key: "k", step: 2 },
} as unknown as LumenState;

test("a preview of what's live is no preview", () => {
  const state = { ...STATE, views: { songs: { kind: "song", songId: "s1" } } } as LumenState;
  assert.equal(viewOf(state), null);
  const other = { ...STATE, views: { songs: { kind: "song", songId: "s2" } } } as LumenState;
  assert.deepEqual(viewOf(other), { kind: "song", songId: "s2" });
  assert.equal(viewOf({ ...other, sidebarTab: "bible" }), null);
});

test("opening the live item clears the tab's preview", () => {
  const state = { ...STATE, views: { songs: { kind: "song", songId: "s2" } } } as LumenState;
  assert.deepEqual(previewPatch(state, "songs", { kind: "song", songId: "s1" }).views, {});
  assert.deepEqual(previewPatch(STATE, "bible", { kind: "bible", book: "John", chapter: 3 }).views, { bible: { kind: "bible", book: "John", chapter: 3 } });
  assert.deepEqual(previewPatch(state, "songs", { kind: "song", songId: "s1", slideIndex: 2 }).views, { songs: { kind: "song", songId: "s1", slideIndex: 2 } });
});

test("the same song in a lineup and on its own are different items", () => {
  assert.equal(sameTarget({ kind: "song", songId: "s1" }, { kind: "song", songId: "s1", lineupId: "lineup-a", entryId: "entry-1" }), false);
  assert.equal(sameTarget({ kind: "bible", book: "John", chapter: 3 }, { kind: "bible", book: "John", chapter: 3 }), true);
  const lineupLive = { ...STATE, mode: "lineups", liveLineupId: "lineup-a", liveEntryId: "entry-2", songId: "s2" } as LumenState;
  assert.deepEqual(liveTargetOf(lineupLive), { kind: "song", songId: "s2", lineupId: "lineup-a", entryId: "entry-2" });
});

test("going live sets the live fields and drops previews of that item", () => {
  const state = { ...STATE, views: { lineups: { kind: "song", songId: "s2", lineupId: "lineup-a", entryId: "entry-2" }, songs: { kind: "song", songId: "s3" } } } as LumenState;
  const patch = goLivePatch(state, { kind: "song", songId: "s2", lineupId: "lineup-a", entryId: "entry-2" }, 1);
  assert.equal(patch.mode, "lineups");
  assert.equal(patch.liveEntryId, "entry-2");
  assert.equal(patch.setEntries, LINEUP.entries);
  assert.equal(patch.idx, 1);
  assert.deepEqual(patch.reveal, { key: "", step: 0 });
  assert.deepEqual(patch.views, { songs: { kind: "song", songId: "s3" } });
  const bible = goLivePatch(STATE, { kind: "bible", book: "John", chapter: 3 }, 15);
  assert.deepEqual([bible.mode, bible.book, bible.chapter, bible.idx], ["bible", "John", 3, 15]);
  const song = goLivePatch(STATE, { kind: "song", songId: "s4" }, 0);
  assert.deepEqual([song.mode, song.songId, song.liveEntryId, song.liveLineupId], ["songs", "s4", null, null]);
});

const SERVICE = {
  id: "lineup-b", name: "Sunday",
  entries: [{ id: "e1", songId: "s1" }, { id: "h1", songId: "heading:h1", heading: "Word" }, { id: "e2", songId: "sermon-a" }, { id: "e3", songId: "s2" }],
};
const ON_SONG = {
  ...STATE, lineups: [LINEUP, SERVICE], outputEnabled: true, presenting: false, pausedService: null, songEditorOpen: false,
  mode: "lineups", songId: "s1", liveLineupId: "lineup-a", liveEntryId: "entry-1", sidebarTab: "sermons",
} as unknown as LumenState;
const sectionCountOf = (songId: string) => (songId.startsWith("heading:") ? 0 : 4);
const apply = (state: LumenState, patch: Partial<LumenState>) => ({ ...state, ...patch }) as LumenState;
const showSermon = (state: LumenState, songId: string, slideIndex = 2) => apply(state, goLivePatch(state, { kind: "song", songId }, slideIndex));

test("ending a sermon shown during a lineup waits, without words, before the next item", () => {
  const onSermon = showSermon(ON_SONG, "sermon-x");
  assert.deepEqual([onSermon.mode, onSermon.songId, onSermon.idx, onSermon.liveEntryId], ["songs", "sermon-x", 2, null]);
  assert.deepEqual(servicePlaceOf(onSermon), { lineupId: "lineup-a", entryId: "entry-1" });
  const ended = apply(onSermon, endSermonPatch(onSermon, sectionCountOf));
  assert.deepEqual([ended.mode, ended.songId, ended.liveEntryId, ended.idx], ["lineups", "s2", "entry-2", -1]);
  assert.deepEqual([ended.outputEnabled, ended.sidebarTab, ended.viewingLineupId, ended.pausedService], [true, "lineups", "lineup-a", null]);
});

test("a second sermon, or a Bible verse in between, keeps the place in the lineup", () => {
  const second = showSermon(showSermon(ON_SONG, "sermon-x"), "sermon-y");
  assert.deepEqual(servicePlaceOf(second), { lineupId: "lineup-a", entryId: "entry-1" });
  const verse = apply(second, goLivePatch(second, { kind: "bible", book: "John", chapter: 3 }, 0));
  assert.deepEqual(endSermonPatch(verse, sectionCountOf), {});
  assert.deepEqual(servicePlaceOf(showSermon(verse, "sermon-y")), { lineupId: "lineup-a", entryId: "entry-1" });
  const songThenVerse = apply(ON_SONG, goLivePatch(ON_SONG, { kind: "bible", book: "John", chapter: 3 }, 0));
  assert.deepEqual(servicePlaceOf(showSermon(songThenVerse, "sermon-x")), { lineupId: "lineup-a", entryId: "entry-1" });
});

test("a sermon that is next in the lineup is passed over when it ends", () => {
  const onSong = { ...ON_SONG, liveLineupId: "lineup-b", liveEntryId: "e1" } as LumenState;
  const onSermon = showSermon(onSong, "sermon-a");
  assert.deepEqual(servicePlaceOf(onSermon), { lineupId: "lineup-b", entryId: "e2" });
  assert.equal(endSermonPatch(onSermon, sectionCountOf).liveEntryId, "e3");
});

test("a sermon on screen from the lineup stays in it when another of its slides is shown", () => {
  const fromLineup = { ...ON_SONG, songId: "sermon-a", liveLineupId: "lineup-b", liveEntryId: "e2" } as LumenState;
  const moved = showSermon(fromLineup, "sermon-a", 3);
  assert.deepEqual([moved.mode, moved.liveEntryId, moved.idx], ["lineups", "e2", 3]);
  assert.equal(endSermonPatch(moved, sectionCountOf).liveEntryId, "e3");
});

test("after the lineup's last item, ending the sermon lands past the end of the set", () => {
  const onLast = { ...ON_SONG, songId: "s2", liveEntryId: "entry-2" } as LumenState;
  const ended = endSermonPatch(showSermon(onLast, "sermon-x"), sectionCountOf);
  assert.deepEqual([ended.liveEntryId, ended.idx], ["entry-2", 4]);
});

test("a sermon presented on its own has no lineup to go back to", () => {
  const notPresenting = { ...ON_SONG, outputEnabled: false } as LumenState;
  const onSermon = apply(showSermon(notPresenting, "sermon-x"), { outputEnabled: true });
  assert.equal(servicePlaceOf(onSermon), null);
  assert.deepEqual(endSermonPatch(onSermon, sectionCountOf), {});
  const lineupDeleted = { ...showSermon(ON_SONG, "sermon-x"), lineups: [] } as LumenState;
  assert.equal(servicePlaceOf(lineupDeleted), null);
});

test("an open song editor keeps its tab when the sermon ends", () => {
  const editing = { ...showSermon(ON_SONG, "sermon-x"), songEditorOpen: true } as LumenState;
  assert.equal(endSermonPatch(editing, sectionCountOf).sidebarTab, undefined);
});

test("a sermon counts as live on its own or from a lineup, only while presenting it", () => {
  const onScreen = { mode: "lineups", songId: "sermon-1", presenting: false, outputEnabled: true } as const;
  assert.equal(isSongLive(onScreen, "sermon-1"), true);
  assert.equal(isSongLive({ ...onScreen, mode: "songs" }, "sermon-1"), true);
  assert.equal(isSongLive(onScreen, "sermon-2"), false);
  assert.equal(isSongLive({ ...onScreen, mode: "bible" }, "sermon-1"), false);
  assert.equal(isSongLive({ ...onScreen, outputEnabled: false }, "sermon-1"), false);
});
