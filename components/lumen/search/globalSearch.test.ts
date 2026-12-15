import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVerseResultId, searchAll, type SearchIndex } from "./globalSearch.ts";

const verse = (number: number, text: string) => ({ number, text });
const INDEX = {
  songs: [],
  sermons: [
    { id: "sermon-1", title: "Grace Sermon", preacher: "Pastor Ana", date: "", series: "Romans", sections: [], updatedAt: 0 },
    { id: "sermon-2", title: "Hope", preacher: "", date: "", series: "", sections: [], updatedAt: 0 },
  ],
  bibleBooks: [
    { number: 1, name: "Genesis", testament: "Old", chapters: [{ number: 1, verses: [verse(1, "In the beginning God created"), verse(2, "And the earth was without form")] }] },
    { number: 43, name: "John", testament: "New", chapters: [{ number: 3, verses: [verse(16, "For God so loved the world"), verse(17, "For God sent not his Son")] }] },
  ],
  lineups: [],
  looks: [],
} as unknown as SearchIndex;

const ofKind = (query: string, kind: string) => searchAll(query, INDEX).filter((result) => result.kind === kind);

test("sermons are found by title, preacher or series", () => {
  assert.deepEqual(ofKind("grace", "sermon").map((result) => result.id), ["sermon-1"]);
  assert.deepEqual(ofKind("pastor ana", "sermon").map((result) => result.id), ["sermon-1"]);
  assert.deepEqual(ofKind("romans", "sermon").map((result) => result.id), ["sermon-1"]);
  assert.deepEqual(ofKind("zzz", "sermon"), []);
});

test("a typed reference finds that verse", () => {
  const [found] = ofKind("john 3:17", "bible-verse");
  assert.equal(found.title, "John 3:17");
  assert.equal(found.subtitle, "For God sent not his Son");
  assert.deepEqual(parseVerseResultId(found.id), { book: "John", chapter: 3, verseIndex: 1 });
  assert.equal(ofKind("Gen 1:2", "bible-verse")[0].title, "Genesis 1:2");
});

test("verse words are searched once three characters are typed", () => {
  assert.deepEqual(ofKind("beginning", "bible-verse").map((result) => result.title), ["Genesis 1:1"]);
  assert.deepEqual(ofKind("for god", "bible-verse").map((result) => result.title), ["John 3:16", "John 3:17"]);
  assert.deepEqual(ofKind("in", "bible-verse"), []);
  assert.deepEqual(ofKind("   ", "bible-verse"), []);
});

test("songs are found by any lyric line, which the result names", () => {
  const index = {
    ...INDEX,
    songs: [{
      id: "song-1", title: "Living Hope", artist: "Phil", tags: ["easter"],
      sections: [{ label: "Verse", lines: ["How great the chasm"] }, { label: "Chorus", lines: ["Hallelujah, praise the One", "who set me free"] }],
    }],
  } as unknown as SearchIndex;
  const found = (query: string) => searchAll(query, index).filter((result) => result.kind === "song");
  assert.deepEqual(found("set me free").map((result) => result.subtitle), ["“who set me free”"]);
  assert.deepEqual(found("living").map((result) => result.subtitle), ["Phil"]);
  assert.deepEqual(found("easter").map((result) => result.id), ["song-1"]);
  assert.deepEqual(found("nowhere"), []);
});
