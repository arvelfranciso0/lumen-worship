import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSearchText, songSearchTextOf } from "./songSearch.ts";

const song = { title: "Way Maker", artist: "Sinach", tags: ["worship"] };
const sections = [{ label: "Verse 1", lines: ["You are here,", "moving in our midst"] }, { label: "Chorus", lines: ["That\u2019s who You are"] }];

test("finds a song by title, artist, tag or any lyric line", () => {
  const text = songSearchTextOf(song, sections);
  for (const query of ["way maker", "SINACH", "worship", "moving in our", "here, moving", "that's who"]) {
    assert.ok(text.includes(normalizeSearchText(query)), query);
  }
  assert.ok(!text.includes(normalizeSearchText("amazing grace")));
});
