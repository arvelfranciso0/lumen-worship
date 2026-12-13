import { test } from "node:test";
import assert from "node:assert/strict";
import type { Sermon } from "../data";
import {
  createSermonId, filterSermons, isEmptySermonSlide, isSermonSongId, scriptureSlides, sermonAsSong, slideFitsByLookId, slideTextToLines, sortSermons,
} from "./sermons.ts";

function makeSermon(id: string, title: string, date: string, updatedAt = 0): Sermon {
  return { id, title, preacher: "Pastor Sam", date, series: "Advent", updatedAt, sections: [{ label: "Point 1", lines: ["Grace is enough"] }] };
}

test("sermon ids are recognizable", () => {
  assert.equal(isSermonSongId(createSermonId()), true);
  assert.equal(isSermonSongId("custom-abc"), false);
  assert.equal(isSermonSongId("item:entry-1"), false);
});

test("a sermon shows as a song with the preacher as artist", () => {
  const song = sermonAsSong(makeSermon("sermon-1", "Hope", "2026-12-13"));
  assert.equal(song.artist, "Pastor Sam");
  assert.equal(song.cat, "Sermon");
  assert.deepEqual(song.tags, ["Advent"]);
  assert.equal(song.sections[0].lines[0], "Grace is enough");
});

test("newest dated sermons come first, undated ones last", () => {
  const sorted = sortSermons([
    makeSermon("sermon-a", "Undated", "", 5),
    makeSermon("sermon-b", "Older", "2026-11-01"),
    makeSermon("sermon-c", "Newer", "2026-12-13"),
  ]);
  assert.deepEqual(sorted.map((sermon) => sermon.title), ["Newer", "Older", "Undated"]);
});

test("search matches title, preacher, series, and slide text", () => {
  const sermons = [makeSermon("sermon-1", "Hope", ""), { ...makeSermon("sermon-2", "Joy", ""), preacher: "Ana", series: "" }];
  assert.equal(filterSermons(sermons, "hope").length, 1);
  assert.equal(filterSermons(sermons, "pastor sam").length, 1);
  assert.equal(filterSermons(sermons, "GRACE").length, 2);
  assert.equal(filterSermons(sermons, "  ").length, 2);
});

test("verse slides carry their reference as a caption", () => {
  const slides = scriptureSlides({
    type: "scripture", reference: "John 3:16-17", translation: "KJV",
    verses: [{ label: "16", text: "For God so loved" }, { label: "17", text: "For God sent not" }],
  });
  assert.deepEqual(slides.map((slide) => slide.label), ["John 3:16", "John 3:17"]);
  assert.equal(slides[0].caption, "John 3:16 KJV");
  assert.deepEqual(slides[1].lines, ["For God sent not"]);
});

test("slide text trims blank lines at the ends and spots empty slides", () => {
  assert.deepEqual(slideTextToLines("\n  \nFirst  \n\nSecond\n\n"), ["First", "", "Second"]);
  assert.deepEqual(slideTextToLines(""), [""]);
  assert.equal(isEmptySermonSlide({ label: "Point", lines: ["  "] }), true);
  assert.equal(isEmptySermonSlide({ label: "Point", lines: [""], note: "Tell the story" }), false);
});

test("each imported page takes its sermon's slide size, fit when not set", () => {
  const cropped: Sermon = { ...makeSermon("sermon-1", "Hope", ""), slideFit: "fill", sections: [{ label: "1", lines: [""], lookId: "bg-page-1" }] };
  const plain: Sermon = { ...makeSermon("sermon-2", "Joy", ""), sections: [{ label: "1", lines: [""], lookId: "bg-page-2" }] };
  const fits = slideFitsByLookId([cropped, plain]);
  assert.equal(fits.get("bg-page-1"), "fill");
  assert.equal(fits.get("bg-page-2"), "fit");
  assert.equal(fits.has("bg-unused"), false);
});
