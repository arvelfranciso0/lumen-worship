import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, Sermon } from "../data";
import { decodeLineupFile, encodeLineupFile, type LineupFileContents } from "../lineups/lineupFile.ts";
import { planSermonImport, sermonFileStatus } from "./sermonTransfer.ts";

function makeSermon(id: string, title: string, sections: Section[]): Sermon {
  return { id, title, preacher: "Pastor Ann", date: "2026-12-13", series: "", sections, updatedAt: 1 };
}

const SLIDES: Section[] = [
  {
    label: "Title", lines: ["Hope"], lookId: "bg-page", transition: { type: "fade", durationMs: 600 },
    textBoxes: [{ id: "box-1", text: "Hope", placeholder: "Click to add title", x: 8, y: 26, w: 84, h: 26, fontSize: 11, align: "center", color: "#ffffff" }],
  },
  { label: "Verse", lines: ["For God so loved"], caption: "John 3:16", lookId: "aurora" },
];

function sermonFile(sermon: Sermon): LineupFileContents {
  return {
    lineups: [], songs: [], sermons: [sermon], looks: {},
    backgrounds: [
      { id: "bg-page", name: "1.png", mediaType: "image", mimeType: "image/png", forSlide: true, data: new Blob(["png"]) },
      { id: "bg-unused", name: "2.png", mediaType: "image", mimeType: "image/png", data: new Blob(["png"]) },
    ],
  };
}

test("a sermon file reads back with its slides, transitions and placeholders", async () => {
  const decoded = await decodeLineupFile(encodeLineupFile(sermonFile(makeSermon("sermon-a", "Hope", SLIDES))), "sermon");
  assert.equal(decoded.lineups.length, 0);
  assert.deepEqual(decoded.sermons[0].sections[0].transition, { type: "fade", durationMs: 600 });
  assert.equal(decoded.sermons[0].sections[0].textBoxes?.[0].placeholder, "Click to add title");
  assert.equal(decoded.sermons[0].sections[1].transition, undefined);
  assert.equal(decoded.backgrounds.length, 2);
});

test("bad transitions are dropped or clamped", async () => {
  const sermon = makeSermon("sermon-a", "Hope", [
    { label: "A", lines: ["a"], transition: { type: "spin" as "fade", durationMs: 500 } },
    { label: "B", lines: ["b"], transition: { type: "zoom", durationMs: 99999 } },
  ]);
  const decoded = await decodeLineupFile(encodeLineupFile(sermonFile(sermon)), "sermon");
  assert.equal(decoded.sermons[0].sections[0].transition, undefined);
  assert.deepEqual(decoded.sermons[0].sections[1].transition, { type: "zoom", durationMs: 2000 });
});

test("sermon and lineup files are told apart", async () => {
  const sermonBlob = encodeLineupFile(sermonFile(makeSermon("sermon-a", "Hope", SLIDES)));
  await assert.rejects(decodeLineupFile(sermonBlob), /sermon file/);
  const emptyBlob = encodeLineupFile({ lineups: [{ id: "lineup-1", name: "Sunday", entries: [] }], songs: [], sermons: [], looks: {}, backgrounds: [] });
  await assert.rejects(decodeLineupFile(emptyBlob, "sermon"), /lineup file/);
  const nothingBlob = encodeLineupFile({ lineups: [], songs: [], sermons: [], looks: {}, backgrounds: [] });
  await assert.rejects(decodeLineupFile(nothingBlob, "sermon"), /no sermon/);
  await assert.rejects(decodeLineupFile(new Blob(["nope"]), "sermon"), /isn't a Lumen sermon file/);
});

test("a file's sermon is new, the same, or a changed copy of one here", () => {
  const sermon = makeSermon("sermon-a", "Hope", SLIDES);
  const contents = sermonFile(sermon);
  assert.equal(sermonFileStatus(contents, []).kind, "new");
  assert.deepEqual(sermonFileStatus(contents, [{ ...sermon, updatedAt: 99 }]), { kind: "same", sermonId: "sermon-a" });
  const edited = { ...sermon, sections: [{ ...SLIDES[0], transition: { type: "cut" as const, durationMs: 375 } }, SLIDES[1]] };
  assert.equal(sermonFileStatus(contents, [edited]).kind, "changed");
});

test("importing adds only the backgrounds the sermon shows and this computer lacks", () => {
  const sermon = makeSermon("sermon-a", "Hope", SLIDES);
  const plan = planSermonImport(sermonFile(sermon), { sermons: [], backgroundIds: [] }, "replace");
  assert.equal(plan.sermon.id, "sermon-a");
  assert.deepEqual(plan.addedBackgrounds.map((background) => background.id), ["bg-page"]);
  assert.deepEqual(planSermonImport(sermonFile(sermon), { sermons: [], backgroundIds: ["bg-page"] }, "replace").addedBackgrounds, []);
});

test("keeping both gives the imported sermon its own id and name; replacing keeps the id", () => {
  const sermon = makeSermon("sermon-a", "Hope", SLIDES);
  const library = { sermons: [{ ...sermon, title: "Hope (old)" }], backgroundIds: [] };
  const copy = planSermonImport(sermonFile(sermon), library, "copy");
  assert.notEqual(copy.sermon.id, "sermon-a");
  assert.match(copy.sermon.id, /^sermon-/);
  assert.equal(copy.sermon.title, "Hope (imported)");
  assert.equal(planSermonImport(sermonFile(sermon), library, "replace").sermon.id, "sermon-a");
});
