import { test } from "node:test";
import assert from "node:assert/strict";
import type { Sermon } from "../data";
import {
  createSermonId, filterSermons, isEmptySermonSlide, isSermonSongId, modifiedLabel, nextSermonName, recentSermons, scriptureSlides, sermonAsSong, slideFitsByLookId, slideTextToLines, sortSermons, isUntouched, slidesKey,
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

test("recent sermons are the last edited, newest first", () => {
  const sermons = [makeSermon("sermon-a", "A", "2026-12-01", 10), makeSermon("sermon-b", "B", "", 30), makeSermon("sermon-c", "C", "2026-12-20", 20)];
  assert.deepEqual(recentSermons(sermons, 2).map((sermon) => sermon.id), ["sermon-b", "sermon-c"]);
});

test("date modified reads today, yesterday, or the date", () => {
  const now = new Date(2026, 11, 14, 15, 0).getTime();
  assert.match(modifiedLabel(new Date(2026, 11, 14, 9, 5).getTime(), now), /^Today, 9:05\sAM$/);
  assert.match(modifiedLabel(new Date(2026, 11, 13, 23, 30).getTime(), now), /^Yesterday, 11:30\sPM$/);
  assert.equal(modifiedLabel(new Date(2026, 11, 9, 12, 0).getTime(), now), "Dec 9, 2026");
});

test("a new sermon is named one past the highest Sermon N", () => {
  assert.equal(nextSermonName([]), "Sermon 1");
  assert.equal(nextSermonName([{ title: "Sermon 1" }, { title: "Grace" }, { title: "Sermon 4" }, { title: "Sermon 2b" }]), "Sermon 5");
});

test("slidesKey tells untouched slides from changed ones", () => {
  const slides = [{ label: "Title", lines: ["Sermon"] }, { label: "Point", lines: ["One"], note: "Pause" }];
  const key = slidesKey(slides);
  assert.equal(slidesKey(JSON.parse(JSON.stringify(slides))), key);
  assert.ok(isUntouched(key, slides));
  assert.ok(!isUntouched(key, [slides[0], { ...slides[1], lines: ["Two"] }]));
  assert.ok(!isUntouched(key, slides.slice(0, 1)));
  assert.ok(!isUntouched(undefined, slides));
});
