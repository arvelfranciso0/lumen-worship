import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { LumenState } from "../lumenState";
import { addMadePatch, backToBuilderPatch, makeForLineupPatch, nameForNew, tripIsOver, type BuilderReturn } from "./builderReturn.ts";

const entryOf = (id: string) => ({ id, songId: "song-" + id });
const SAVED = { id: "lineup-1", name: "Sunday", entries: [entryOf("a"), entryOf("b")] };
const TRIP: BuilderReturn = { lineupId: "lineup-1", kind: "song", beforeEntryId: "b", title: "Goodness of God", entryId: null };
const stateOf = (change: Partial<LumenState>) => ({
  lineups: [SAVED], lineupDraft: null, builderReturn: TRIP, songEditorOpen: true, sidebarTab: "lineups", ...change,
}) as unknown as LumenState;
const NEW_ENTRY = entryOf("new");
const entryIdsOf = (patch: Partial<LumenState>) => patch.lineupDraft?.lineup.entries.map((entry) => entry.id);

describe("making a song or sermon for a lineup", () => {
  test("leaves for the right editor with the trimmed name", () => {
    const song = makeForLineupPatch({ lineupId: "lineup-1", kind: "song", beforeEntryId: null, title: " Way " });
    assert.equal(song.songEditorOpen, true);
    assert.equal(song.builderReturn?.title, "Way");
    const sermon = makeForLineupPatch({ lineupId: "lineup-1", kind: "sermon", beforeEntryId: null, title: "" });
    assert.equal(sermon.sidebarTab, "sermons");
    assert.equal(sermon.openSermonId, null);
  });

  test("adds it to the draft in its place, as one undo step, leaving the saved lineup alone", () => {
    const patch = addMadePatch(stateOf({}), "song", NEW_ENTRY);
    assert.deepEqual(entryIdsOf(patch), ["a", "new", "b"]);
    assert.equal(patch.lineupDraft?.past.length, 1);
    assert.equal(patch.builderReturn?.entryId, "new");
    assert.equal(patch.lineups, undefined);
    assert.equal(SAVED.entries.length, 2);
  });

  test("keeps edits already in the draft", () => {
    const draft = { lineup: { ...SAVED, entries: [entryOf("b"), entryOf("c")] }, looks: {}, past: [], future: [] };
    assert.deepEqual(entryIdsOf(addMadePatch(stateOf({ lineupDraft: draft }), "song", NEW_ENTRY)), ["new", "b", "c"]);
  });

  test("goes at the end when there is no place or it's gone", () => {
    for (const beforeEntryId of [null, "gone"]) {
      const patch = addMadePatch(stateOf({ builderReturn: { ...TRIP, beforeEntryId } }), "song", NEW_ENTRY);
      assert.deepEqual(entryIdsOf(patch), ["a", "b", "new"]);
    }
  });

  test("adds only once, only its own kind, and nothing without a trip", () => {
    assert.deepEqual(addMadePatch(stateOf({ builderReturn: { ...TRIP, entryId: "new" } }), "song", NEW_ENTRY), {});
    assert.deepEqual(addMadePatch(stateOf({}), "sermon", NEW_ENTRY), {});
    assert.deepEqual(addMadePatch(stateOf({ builderReturn: null }), "song", NEW_ENTRY), {});
  });

  test("gives its name to the first one only", () => {
    assert.equal(nameForNew(TRIP, "song"), "Goodness of God");
    assert.equal(nameForNew(TRIP, "sermon"), "");
    assert.equal(nameForNew({ ...TRIP, entryId: "new" }, "song"), "");
    assert.equal(nameForNew(null, "song"), "");
  });

  test("goes back to that lineup in the builder", () => {
    const patch = backToBuilderPatch(TRIP);
    assert.equal(patch.lineupBuilderId, "lineup-1");
    assert.equal(patch.sidebarTab, "lineups");
    assert.equal(patch.songEditorOpen, false);
  });

  test("is over once the song editor closes, the Sermons tab is left with nothing made, or the lineup is deleted", () => {
    assert.equal(tripIsOver(stateOf({})), false);
    assert.equal(tripIsOver(stateOf({ songEditorOpen: false })), true);
    const sermonTrip: BuilderReturn = { ...TRIP, kind: "sermon" };
    assert.equal(tripIsOver(stateOf({ builderReturn: sermonTrip, sidebarTab: "sermons" })), false);
    assert.equal(tripIsOver(stateOf({ builderReturn: sermonTrip, sidebarTab: "bible" })), true);
    assert.equal(tripIsOver(stateOf({ builderReturn: { ...sermonTrip, entryId: "new" }, sidebarTab: "bible" })), false);
    assert.equal(tripIsOver(stateOf({ lineups: [] })), true);
    assert.equal(tripIsOver(stateOf({ builderReturn: null })), false);
  });
});
