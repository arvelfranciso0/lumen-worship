import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildScriptureItem, isLineupItemSongId, pickedScripture, standbySlideCount, lineupItemSections, lineupItemSong, lineupItemSongId, lineupItemTitle,
} from "./lineupItems.ts";

const BOOKS = [
  {
    name: "John",
    chapters: [{ number: 3, verses: [15, 16, 17, 18, 19].map((number) => ({ number, text: "Verse " + number })) }],
  },
];

test("item song ids are recognizable and tied to the entry", () => {
  assert.equal(lineupItemSongId("entry-1"), "item:entry-1");
  assert.equal(isLineupItemSongId("item:entry-1"), true);
  assert.equal(isLineupItemSongId("s1"), false);
});

test("standby is one empty slide", () => {
  assert.deepEqual(lineupItemSections({ type: "standby" }), [{ label: "Standby", lines: [] }]);
  assert.equal(lineupItemSections({ type: "standby", slideCount: 3 }).length, 3);
  assert.equal(standbySlideCount({ type: "standby", slideCount: 0 }), 1);
  assert.equal(lineupItemTitle({ type: "standby", name: "  Welcome  " }), "Welcome");
  assert.equal(lineupItemTitle({ type: "standby", name: "   " }), "Standby");
  assert.equal(lineupItemSections({ type: "standby", name: "Welcome", slideCount: 2 })[1].label, "Welcome");
  assert.deepEqual(
    lineupItemSections({ type: "standby", name: "Welcome", slideCount: 3, slideNames: ["Countdown", " ", "Offering"] }).map((section) => section.label),
    ["Countdown", "Welcome", "Offering"]
  );
});

test("an item of a removed type falls back to a standby slide", () => {
  const legacyItem = { type: "announcement", title: "Welcome", body: "" } as unknown as Parameters<typeof lineupItemSections>[0];
  assert.deepEqual(lineupItemSections(legacyItem), [{ label: "Standby", lines: [] }]);
});

test("scripture range keeps only the requested verses", () => {
  const result = buildScriptureItem(BOOKS, "john 3:16-18", "KJV");
  assert.ok("item" in result);
  assert.equal(lineupItemTitle(result.item), "John 3:16-18 KJV");
  assert.deepEqual(lineupItemSections(result.item).map((section) => section.label), ["v16", "v17", "v18"]);
});

test("scripture without verses takes the whole chapter", () => {
  const result = buildScriptureItem(BOOKS, "John 3", "KJV");
  assert.ok("item" in result);
  assert.equal(lineupItemSections(result.item).length, 5);
  assert.equal(lineupItemTitle(result.item), "John 3 KJV");
});

test("scripture with an unknown book reports an error", () => {
  assert.ok("error" in buildScriptureItem(BOOKS, "Hezekiah 1:1", "KJV"));
});

test("item song carries the item's slides and title", () => {
  const song = lineupItemSong({ id: "entry-9", songId: "item:entry-9", item: { type: "standby" } });
  assert.equal(song.id, "item:entry-9");
  assert.equal(song.title, "Standby");
  assert.equal(song.sections.length, 1);
});

test("picked verses keep passage order and name their runs", () => {
  const built = buildScriptureItem(BOOKS, "John 3", "KJV");
  assert.ok("item" in built && built.item.type === "scripture");
  const item = built.item;
  const picked = pickedScripture(item, ["19", "15", "16", "18"]);
  assert.equal(picked.reference, "John 3:15-16, 18-19");
  assert.deepEqual(picked.verses.map((verse) => verse.label), ["15", "16", "18", "19"]);
  assert.equal(pickedScripture(item, ["17"]).reference, "John 3:17");
  assert.equal(pickedScripture(item, []), item);
});
