import { test } from "node:test";
import assert from "node:assert/strict";
import type { Sermon } from "../data";
import { slideDesignsToDelete, unusedSlideDesignIds } from "./slideMedia.ts";

const sermon = (lookIds: string[]): Sermon => ({
  id: "sermon-1", title: "Hope", preacher: "", date: "", series: "", updatedAt: 0,
  sections: lookIds.map((lookId) => ({ label: "Page", lines: [""], lookId })),
});

test("only slide designs nothing uses are cleaned up", () => {
  const unused = unusedSlideDesignIds({
    customBackgrounds: [
      { id: "bg-in-sermon", forSlide: true }, { id: "bg-in-lineup", forSlide: true },
      { id: "bg-orphan", forSlide: true }, { id: "bg-uploaded" },
    ],
    sermons: [sermon(["bg-in-sermon"])],
    customSongs: [],
    songOverrides: {},
    lineupSongLooks: { "lineup-1": { "entry-1": [null, "bg-in-lineup"] } },
  });
  assert.deepEqual(unused, ["bg-orphan"]);
});

test("a deleted sermon's pages go, but not Media images or pages another sermon still shows", () => {
  const otherSermon = { ...sermon(["bg-shared"]), id: "sermon-2" };
  const toDelete = slideDesignsToDelete(["bg-page", "bg-shared", "bg-uploaded", "bg-page"], {
    customBackgrounds: [{ id: "bg-page", forSlide: true }, { id: "bg-shared", forSlide: true }, { id: "bg-uploaded" }],
    sermons: [otherSermon],
    customSongs: [],
    songOverrides: {},
    lineupSongLooks: {},
  });
  assert.deepEqual(toDelete, ["bg-page"]);
});
