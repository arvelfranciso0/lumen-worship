import { test } from "node:test";
import assert from "node:assert/strict";
import type { Song } from "../data";
import { decodeLineupFile, encodeLineupFile, type LineupFileContents } from "./lineupFile.ts";
import { collectLineups, planLineupImport, summarizeLineupImport, usedLookIds, type LineupLibrary } from "./lineupTransfer.ts";

function makeSong(id: string, title: string, labels = ["Verse 1", "Chorus"]): Song {
  return {
    id, title, artist: "", key: "G", bpm: "", cat: "", tags: [], ccli: "", fav: false, when: "Just added",
    sections: labels.map((label) => ({ label, lines: [title + " " + label] })),
  };
}

const HOME: LineupLibrary = {
  songs: [makeSong("custom-a", "Song A"), makeSong("custom-b", "Song B")],
  lineups: [{
    id: "lineup-1", name: "Sunday",
    entries: [
      { id: "entry-1", songId: "custom-a" },
      { id: "entry-2", songId: "item:entry-2", item: { type: "standby", slideCount: 2 } },
      { id: "entry-3", songId: "custom-a" },
      { id: "entry-4", songId: "deleted-song" },
    ],
  }],
  looks: { "lineup-1": { "entry-1": ["bg-photo", null], "entry-2": ["bg-deleted", "aurora"] } },
  backgroundIds: ["bg-newest", "bg-photo"],
  editedSongIds: [],
};
const CHURCH: LineupLibrary = { songs: [], lineups: [], looks: {}, backgroundIds: [], editedSongIds: [] };
const LOOK_IDS = { available: ["bg-newest", "bg-photo", "aurora"], fallback: "aurora" };
const USE_IMPORTED = { updateSongs: true, replaceLineups: true };

function exportHome(): LineupFileContents {
  return {
    ...collectLineups(["lineup-1"], HOME, LOOK_IDS),
    backgrounds: [
      { id: "bg-newest", name: "a.jpg", mediaType: "image", mimeType: "image/jpeg", data: new Blob(["first"]), framing: { zoom: 2, x: 1, y: 0 }, dim: 0.4 },
      { id: "bg-photo", name: "b.mp4", mediaType: "video", mimeType: "video/mp4", data: new Blob(["second file"]) },
    ],
  };
}

test("export keeps only used songs and writes the background each slide shows", () => {
  const contents = exportHome();
  assert.deepEqual(contents.songs.map((song) => song.id), ["custom-a"]);
  assert.deepEqual(contents.lineups[0].entries.map((entry) => entry.id), ["entry-1", "entry-2", "entry-3"]);
  assert.deepEqual(contents.looks["lineup-1"], {
    "entry-1": ["bg-photo", "bg-newest"], "entry-2": ["aurora", "aurora"], "entry-3": ["bg-newest", "bg-newest"],
  });
  assert.deepEqual([...usedLookIds(contents.looks)].sort(), ["aurora", "bg-newest", "bg-photo"]);
});

test("a file reads back as it was written, including background bytes", async () => {
  const contents = exportHome();
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.deepEqual(decoded.lineups, contents.lineups);
  assert.deepEqual(decoded.songs, contents.songs);
  assert.deepEqual(decoded.looks, contents.looks);
  assert.deepEqual(decoded.backgrounds[0].framing, { zoom: 2, x: 1, y: 0 });
  assert.equal(decoded.backgrounds[0].dim, 0.4);
  assert.equal(decoded.backgrounds[1].dim, undefined);
  assert.deepEqual(await Promise.all(decoded.backgrounds.map((background) => background.data.text())), ["first", "second file"]);
});

test("wrong, cut-off and newer files are refused", async () => {
  const file = encodeLineupFile(exportHome());
  await assert.rejects(decodeLineupFile(new Blob(["hello, not a lineup"])), /isn't a Lumen lineup/);
  await assert.rejects(decodeLineupFile(new Blob([])), /isn't a Lumen lineup/);
  await assert.rejects(decodeLineupFile(file.slice(0, file.size - 3)), /incomplete/);
  await assert.rejects(decodeLineupFile(file.slice(0, 40)), /incomplete/);
  const bytes = Buffer.from(await file.arrayBuffer());
  bytes.write("9", bytes.indexOf('"version":1') + '"version":'.length);
  await assert.rejects(decodeLineupFile(new Blob([bytes])), /newer version/);
});

test("unsafe ids and file types are dropped", async () => {
  const contents = exportHome();
  contents.backgrounds[0].id = "../../evil";
  contents.backgrounds[1].mimeType = "video/..\\..\\evil";
  contents.songs.push(makeSong("__proto__", "Bad"));
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.equal(decoded.backgrounds.length, 0);
  assert.deepEqual(decoded.songs.map((song) => song.id), ["custom-a"]);
});

test("importing on an empty computer adds everything", () => {
  const contents = exportHome();
  const plan = planLineupImport(contents, CHURCH, USE_IMPORTED);
  assert.deepEqual(plan.addedSongs.map((song) => song.id), ["custom-a"]);
  assert.deepEqual(plan.songEdits, []);
  assert.deepEqual(plan.lineups, contents.lineups);
  assert.deepEqual(plan.looks, contents.looks);
  assert.equal(plan.addedBackgrounds.length, 2);
});

test("importing the same file again adds no songs or backgrounds", () => {
  const summary = summarizeLineupImport(exportHome(), HOME);
  assert.deepEqual([summary.newSongs, summary.changedSongs, summary.newBackgrounds], [[], [], []]);
  assert.equal(summary.existingLineups.length, 1);
});

test("an identical song saved under another id is reused", () => {
  const library = { ...CHURCH, songs: [makeSong("custom-church", "Song A")] };
  const plan = planLineupImport(exportHome(), library, USE_IMPORTED);
  assert.deepEqual(plan.addedSongs, []);
  assert.equal(plan.lineups[0].entries[0].songId, "custom-church");
});

test("a changed song is updated or kept by choice, and other lineups keep backgrounds on the right slides", () => {
  const library: LineupLibrary = {
    ...CHURCH,
    songs: [makeSong("custom-a", "Song A", ["Intro", "Verse 1", "Chorus"])],
    lineups: [{ id: "lineup-church", name: "Youth", entries: [{ id: "entry-9", songId: "custom-a" }] }],
    looks: { "lineup-church": { "entry-9": ["one", "two", "three"] } },
  };
  const updated = planLineupImport(exportHome(), library, USE_IMPORTED);
  assert.equal(updated.songEdits[0].sections.length, 2);
  assert.deepEqual(updated.looks["lineup-church"], { "entry-9": ["two", "three"] });
  const kept = planLineupImport(exportHome(), library, { updateSongs: false, replaceLineups: true });
  assert.deepEqual(kept.songEdits, []);
  assert.equal(kept.looks["lineup-church"], undefined);
});

test("leftover edits of a deleted song don't hide the imported one", () => {
  const plan = planLineupImport(exportHome(), { ...CHURCH, editedSongIds: ["custom-a"] }, USE_IMPORTED);
  assert.equal(plan.addedSongs.length, 1);
  assert.equal(plan.songEdits[0].songId, "custom-a");
});

test("keeping both lineups gives the copy its own ids", () => {
  const plan = planLineupImport(exportHome(), HOME, { updateSongs: true, replaceLineups: false });
  const copy = plan.lineups[0];
  assert.notEqual(copy.id, "lineup-1");
  assert.equal(copy.name, "Sunday (imported)");
  assert.notEqual(copy.entries[1].id, "entry-2");
  assert.equal(copy.entries[1].songId, "item:" + copy.entries[1].id);
  assert.deepEqual(plan.looks[copy.id][copy.entries[0].id], ["bg-photo", "bg-newest"]);
});
