import { test } from "node:test";
import assert from "node:assert/strict";
import type { LumenState } from "../lumenState";
import { goLivePatch, liveTargetOf, previewPatch, sameTarget, viewOf } from "./liveView.ts";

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
