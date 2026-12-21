import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { LineupEntry } from "../data";
import { copiesOf, insertCopies, nudgeTarget } from "./lineupEdits.ts";
import { lineupEntryMenu } from "./lineupEntryMenu.ts";

const SONG: LineupEntry = { id: "a", songId: "s1" };
const HEADING: LineupEntry = { id: "h", songId: "heading:h", heading: "Worship" };
const STANDBY: LineupEntry = { id: "b", songId: "item:b", item: { type: "standby", name: "Welcome" } };
const nothing = () => {};
const ACTIONS = {
  goLive: { label: "Go live", run: nothing }, edit: { label: "Edit", run: nothing },
  duplicate: nothing, moveDown: nothing, addHeadingAbove: nothing, remove: nothing,
};
const labelsOf = (entries: LineupEntry[]) => lineupEntryMenu(entries, ACTIONS).map((entry) => (entry === "separator" ? "-" : entry.label));

describe("lineupEntryMenu", () => {
  test("one song has every command", () => {
    assert.deepEqual(labelsOf([SONG]), [
      "Go live", "-", "Edit", "Duplicate", "-", "Move up", "Move down", "Add heading above", "-", "Remove from lineup",
    ]);
  });

  test("a heading can't be duplicated or have a heading above", () => {
    const withoutGoLive = lineupEntryMenu([HEADING], { ...ACTIONS, goLive: undefined });
    assert.deepEqual(withoutGoLive.map((entry) => (entry === "separator" ? "-" : entry.label)), ["Edit", "-", "Move up", "Move down", "-", "Remove heading"]);
  });

  test("several rows keep only what works on all of them", () => {
    assert.deepEqual(labelsOf([SONG, HEADING]), ["Duplicate 2 items", "-", "Move up", "Move down", "Add heading above", "-", "Remove 2 items"]);
  });

  test("moves that aren't possible are off", () => {
    const moveUp = lineupEntryMenu([SONG], ACTIONS).find((entry) => entry !== "separator" && entry.label === "Move up");
    assert.equal(moveUp !== "separator" && moveUp?.disabled, true);
  });
});

describe("nudgeTarget", () => {
  const ROWS = ["a", "b", "c", "d"];
  test("moves one place up or down, or not at the ends", () => {
    assert.equal(nudgeTarget(ROWS, ["b"], -1), "a");
    assert.equal(nudgeTarget(ROWS, ["a"], -1), undefined);
    assert.equal(nudgeTarget(ROWS, ["b"], 1), "d");
    assert.equal(nudgeTarget(ROWS, ["c"], 1), null);
    assert.equal(nudgeTarget(ROWS, ["d"], 1), undefined);
    assert.equal(nudgeTarget(ROWS, [], 1), undefined);
  });
  test("moves several rows together", () => {
    assert.equal(nudgeTarget(ROWS, ["b", "c"], 1), null);
    assert.equal(nudgeTarget(ROWS, ["a", "b"], 1), "d");
  });
});

describe("duplicating entries", () => {
  const LINEUP = { id: "lineup-1", name: "Sunday", entries: [HEADING, SONG, STANDBY, { id: "c", songId: "s2" }] };
  test("puts copies after the last one, with their own ids and slide backgrounds", () => {
    const copies = copiesOf(LINEUP, ["b", "a"], { a: ["look-1"], c: ["look-2"] });
    const entries = insertCopies(LINEUP, copies.entries, ["b", "a"]).entries;
    assert.deepEqual(entries.map((entry) => entry.id), ["h", "a", "b", copies.entries[0].id, copies.entries[1].id, "c"]);
    assert.equal(entries[3].songId, "s1");
    assert.deepEqual(entries[4].item, STANDBY.item);
    assert.notEqual(entries[4].songId, STANDBY.songId);
    assert.deepEqual(copies.looks, { [copies.entries[0].id]: ["look-1"] });
  });
});
