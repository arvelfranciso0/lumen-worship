import { test } from "node:test";
import assert from "node:assert/strict";
import type { Sermon, Song } from "../data";
import { decodeLineupFile, encodeLineupFile, type LineupFileContents } from "./lineupFile.ts";
import { collectLineups, planLineupImport, summarizeLineupImport, usedLookIds, type LineupLibrary } from "./lineupTransfer.ts";

function makeSong(id: string, title: string, labels = ["Verse 1", "Chorus"]): Song {
  return {
    id, title, artist: "", key: "G", bpm: "", cat: "", tags: [], ccli: "", fav: false, when: "Just added",
    sections: labels.map((label) => ({ label, lines: [title + " " + label] })),
  };
}

function makeSermon(id: string, title: string, labels = ["Title", "Point 1"]): Sermon {
  return {
    id, title, preacher: "Pastor Sam", date: "2026-12-13", series: "Advent", updatedAt: 1,
    sections: labels.map((label) => ({ label, lines: [title + " " + label] })),
  };
}

const HOME: LineupLibrary = {
  songs: [makeSong("custom-a", "Song A"), makeSong("custom-b", "Song B")],
  sermons: [],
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
const CHURCH: LineupLibrary = { songs: [], sermons: [], lineups: [], looks: {}, backgroundIds: [], editedSongIds: [] };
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

test("a slide's own darkening travels in the file, kept between none and full", async () => {
  const contents = exportHome();
  const [song] = contents.songs;
  const darkened = { ...song, sections: [{ ...song.sections[0], backgroundDim: 0.45 }, { ...song.sections[1], backgroundDim: 7 }] };
  const decoded = await decodeLineupFile(encodeLineupFile({ ...contents, songs: [darkened] }));
  assert.deepEqual(decoded.songs[0].sections.map((section) => section.backgroundDim), [0.45, 1]);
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

test("sermons in a lineup travel with the file and are added on import", async () => {
  const sermon = makeSermon("sermon-1", "Hope");
  const library: LineupLibrary = {
    ...HOME, sermons: [sermon],
    lineups: [{ id: "lineup-2", name: "Sermon Sunday", entries: [{ id: "entry-9", songId: "sermon-1" }] }],
  };
  const contents = { ...collectLineups(["lineup-2"], library, LOOK_IDS), backgrounds: [] };
  assert.deepEqual(contents.sermons.map((saved) => saved.id), ["sermon-1"]);
  assert.equal(contents.lineups[0].entries.length, 1);

  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.deepEqual(decoded.sermons[0].sections, sermon.sections);
  const plan = planLineupImport(decoded, CHURCH, USE_IMPORTED);
  assert.deepEqual(plan.savedSermons.map((saved) => saved.title), ["Hope"]);
});

test("a changed sermon is only replaced when the imported version is chosen", () => {
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-2", name: "Sermon Sunday", entries: [{ id: "entry-9", songId: "sermon-1" }] }],
    songs: [], sermons: [makeSermon("sermon-1", "Hope", ["Title", "Point 1", "Point 2"])], looks: {}, backgrounds: [],
  };
  const library = { ...CHURCH, sermons: [makeSermon("sermon-1", "Hope")] };
  assert.equal(summarizeLineupImport(contents, library).changedSermons.length, 1);
  assert.equal(planLineupImport(contents, library, USE_IMPORTED).savedSermons.length, 1);
  assert.equal(planLineupImport(contents, library, { updateSongs: false, replaceLineups: true }).savedSermons.length, 0);
});

test("sermon ids from a file must look like sermon ids", async () => {
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-2", name: "Sermon Sunday", entries: [] }],
    songs: [], sermons: [makeSermon("custom-a", "Not a sermon id")], looks: {}, backgrounds: [],
  };
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.deepEqual(decoded.sermons, []);
});

test("slide designs and video settings survive a lineup file", async () => {
  const sermon = makeSermon("sermon-2", "Video Sunday", ["Intro"]);
  sermon.sections[0] = { ...sermon.sections[0], lookId: "bg-design", videoPlayback: { loop: false, sound: true } };
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-3", name: "Video Sunday", entries: [{ id: "entry-1", songId: "sermon-2" }] }],
    songs: [], sermons: [sermon], looks: {},
    backgrounds: [{ id: "bg-design", name: "1.mp4", mediaType: "video", mimeType: "video/mp4", forSlide: true, data: new Blob(["v"]) }],
  };
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.equal(decoded.backgrounds[0].forSlide, true);
  assert.deepEqual(decoded.sermons[0].sections[0].videoPlayback, { loop: false, sound: true });
});

test("a video placed on a slide keeps its playback through a lineup file", async () => {
  const sermon = makeSermon("sermon-5", "Placed video", ["Intro"]);
  const videoBox = { id: "box-v", text: "", image: "bg-clip", x: 10, y: 10, w: 40, h: 40, fontSize: 6, align: "center" as const, color: "#ffffff", videoPlayback: { loop: true, sound: false } };
  sermon.sections[0] = { ...sermon.sections[0], textBoxes: [videoBox, { ...videoBox, id: "box-w", image: undefined }] };
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-5", name: "Placed video", entries: [{ id: "entry-1", songId: "sermon-5" }] }],
    songs: [], sermons: [sermon], looks: {},
    backgrounds: [{ id: "bg-clip", name: "clip.mp4", mediaType: "video", mimeType: "video/mp4", forSlide: true, data: new Blob(["v"]) }],
  };
  const [placed, withoutMedia] = (await decodeLineupFile(encodeLineupFile(contents))).sermons[0].sections[0].textBoxes ?? [];
  assert.deepEqual(placed.videoPlayback, { loop: true, sound: false });
  assert.equal(withoutMedia.videoPlayback, undefined);
  const startsAtOnce = { ...videoBox, videoPlayback: { loop: false, sound: true, autoStart: true } };
  const restarted: LineupFileContents = { ...contents, sermons: [{ ...sermon, sections: [{ ...sermon.sections[0], textBoxes: [startsAtOnce] }] }] };
  const [decodedBox] = (await decodeLineupFile(encodeLineupFile(restarted))).sermons[0].sections[0].textBoxes ?? [];
  assert.deepEqual(decodedBox.videoPlayback, { loop: false, sound: true, autoStart: true });
});

test("a sermon's slide size survives a lineup file and counts as a change", async () => {
  const stretched: Sermon = { ...makeSermon("sermon-4", "Wide"), slideFit: "stretch" };
  const odd = { ...makeSermon("sermon-5", "Odd"), slideFit: "squash" } as unknown as Sermon;
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-4", name: "Wide", entries: [] }], songs: [], sermons: [stretched, odd], looks: {}, backgrounds: [],
  };
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.equal(decoded.sermons[0].slideFit, "stretch");
  assert.equal(decoded.sermons[1].slideFit, undefined);
  const library = { ...CHURCH, sermons: [makeSermon("sermon-4", "Wide")] };
  assert.equal(summarizeLineupImport(decoded, library).changedSermons.length, 1);
});

test("a sermon's template survives a lineup file; whether it's untouched doesn't", async () => {
  const templated: Sermon = { ...makeSermon("sermon-6", "Templated"), templateId: "youth-worship", untouchedKey: "abc" };
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-6", name: "Templated", entries: [] }], songs: [], sermons: [templated], looks: {}, backgrounds: [],
  };
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.equal(decoded.sermons[0].templateId, "youth-worship");
  assert.equal(decoded.sermons[0].untouchedKey, undefined);
});

test("designed slides keep their text boxes through a lineup file, cleaned", async () => {
  const sermon = makeSermon("sermon-3", "Designed", ["Title"]);
  sermon.sections[0] = {
    ...sermon.sections[0],
    textBoxes: [
      {
        id: "box-1", text: "Hope [[holds]]", x: 10, y: 20, w: 80, h: 30, fontSize: 9, align: "left", color: "#ffcc00", bold: true, font: "serif",
        animation: "rise", appearOnNext: true,
      },
      {
        id: "box-2", text: "Bad", x: 500, y: -4, w: 80, h: 30, fontSize: 9, align: "center", color: "red; background:url(x)",
        animation: "spin" as "fade",
      },
    ],
  };
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-4", name: "Designed", entries: [{ id: "entry-1", songId: "sermon-3" }] }],
    songs: [], sermons: [sermon], looks: {}, backgrounds: [],
  };
  const [first, second] = (await decodeLineupFile(encodeLineupFile(contents))).sermons[0].sections[0].textBoxes ?? [];
  assert.deepEqual(first, sermon.sections[0].textBoxes?.[0]);
  assert.equal(second.x, 100);
  assert.equal(second.y, 0);
  assert.equal(second.color, "#ffffff");
  assert.equal(second.animation, undefined);
});

test("slide animations survive a lineup file, cleaned", async () => {
  const sermon = makeSermon("sermon-6", "Animated", ["Title"]);
  sermon.sections[0] = {
    ...sermon.sections[0],
    textBoxes: [{ id: "box-1", text: "Faith\nHope", x: 10, y: 10, w: 80, h: 30, fontSize: 8, align: "center", color: "#ffffff" }],
    animations: [
      { id: "anim-1", boxId: "box-1", kind: "entrance", effect: "fly", direction: "left", start: "click", durationMs: 600, delayMs: 0, sequence: "lineClick" },
      { id: "anim-2", boxId: "box-9", kind: "exit", effect: "fade", start: "click", durationMs: 500, delayMs: 0 },
    ],
  };
  const contents: LineupFileContents = {
    lineups: [{ id: "lineup-6", name: "Animated", entries: [{ id: "entry-1", songId: "sermon-6" }] }],
    songs: [], sermons: [sermon], looks: {}, backgrounds: [],
  };
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.deepEqual(decoded.sermons[0].sections[0].animations?.map((item) => [item.id, item.effect, item.sequence]), [["anim-1", "fly", "lineClick"]]);
});

test("section headings and the service date travel in a lineup file", async () => {
  const library: LineupLibrary = {
    ...HOME,
    lineups: [{
      id: "lineup-1", name: "Sunday", date: "2026-12-13",
      entries: [
        { id: "entry-h", songId: "heading:entry-h", heading: "Worship" },
        { id: "entry-1", songId: "custom-a" },
      ],
    }],
    looks: {},
  };
  const contents = { ...collectLineups(["lineup-1"], library, LOOK_IDS), backgrounds: [] };
  assert.deepEqual(contents.lineups[0].entries[0], { id: "entry-h", songId: "heading:entry-h", heading: "Worship" });
  const decoded = await decodeLineupFile(encodeLineupFile(contents));
  assert.deepEqual(decoded.lineups, contents.lineups);
  const copy = planLineupImport(decoded, library, { updateSongs: true, replaceLineups: false }).lineups[0];
  assert.notEqual(copy.entries[0].id, "entry-h");
  assert.equal(copy.entries[0].songId, "heading:" + copy.entries[0].id);
  assert.equal(copy.entries[0].heading, "Worship");
  assert.equal(copy.date, "2026-12-13");
});
