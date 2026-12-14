import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSongStyle } from "./songStyle.ts";

test("cleanSongStyle keeps a valid design and clamps its numbers", () => {
  const style = cleanSongStyle({
    font: "serif", lookId: "aurora", scale: 9,
    lyricStyle: { bold: true, italic: "yes", color: "#ffcc00", outlineColor: "red", outlineWidth: 40 },
  });
  assert.deepEqual(style, {
    font: "serif", lookId: "aurora", scale: 1.5,
    lyricStyle: { bold: true, italic: false, color: "#ffcc00", outlineWidth: 8 },
  });
});

test("cleanSongStyle drops anything that isn't a design", () => {
  assert.equal(cleanSongStyle(null), null);
  assert.equal(cleanSongStyle({ font: "serif" }), null);
  assert.equal(cleanSongStyle({ font: "<script>", lookId: "aurora" }), null);
});
