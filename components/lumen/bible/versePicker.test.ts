import { test } from "node:test";
import assert from "node:assert/strict";
import {
  referenceWithBook, resolveVersePick, scriptureItemOfVerses, verseClipboardText, verseRangesLabel,
} from "./versePicker.ts";
import { buildScriptureItem } from "../song/lineupItems.ts";

const versesOf = (numbers: number[]) => numbers.map((number) => ({ number, text: "Verse " + number }));
const BOOKS = [
  { name: "Joshua", chapters: [{ number: 1, verses: versesOf([1, 2, 3]) }] },
  { name: "Job", chapters: [{ number: 1, verses: versesOf([1, 2]) }, { number: 2, verses: versesOf([1]) }] },
  { name: "John", chapters: [{ number: 1, verses: versesOf([1, 2]) }, { number: 3, verses: versesOf([14, 15, 16, 17, 18, 19]) }] },
  { name: "1 John", chapters: [{ number: 1, verses: versesOf([1, 2, 3]) }] },
  { name: "2 John", chapters: [{ number: 1, verses: versesOf([1]) }] },
  { name: "Jude", chapters: [{ number: 1, verses: [{ number: 1, text: "One" }, { number: 2, endNumber: 3, text: "Two and three" }, { number: 4, text: "Four" }] }] },
  { name: "Empty", chapters: [] },
  { name: "Hollow", chapters: [{ number: 1, verses: [] }] },
];
const names = (books: { name: string }[]) => books.map((book) => book.name);

test("nothing typed, or only a verse with no book, shows nothing", () => {
  assert.deepEqual(resolveVersePick(BOOKS, ""), { kind: "empty" });
  assert.deepEqual(resolveVersePick(BOOKS, "   "), { kind: "empty" });
  assert.deepEqual(resolveVersePick(BOOKS, "3:16"), { kind: "empty" });
});

test("a partial book name lists the books it matches, in Bible order", () => {
  const pick = resolveVersePick(BOOKS, "jo");
  assert.equal(pick.kind, "books");
  assert.deepEqual(pick.kind === "books" && names(pick.books), ["Joshua", "Job", "John"]);
  const none = resolveVersePick(BOOKS, "Hezekiah");
  assert.deepEqual(none.kind === "books" && none.books, []);
});

test("a lone number starts a numbered book, not a chapter", () => {
  const pick = resolveVersePick(BOOKS, "1");
  assert.deepEqual(pick.kind === "chapters" && pick.book.name, "1 John");
  const two = resolveVersePick(BOOKS, "2 j");
  assert.deepEqual(two.kind === "chapters" && two.book.name, "2 John");
});

test("one matching book and no chapter offers its chapters", () => {
  const pick = resolveVersePick(BOOKS, "John ");
  assert.equal(pick.kind, "chapters");
  assert.deepEqual(pick.kind === "chapters" && pick.book.chapters.map((chapter) => chapter.number), [1, 3]);
});

test("a chapter lists its verses with all of them chosen", () => {
  const pick = resolveVersePick(BOOKS, "john 3");
  assert.equal(pick.kind, "verses");
  if (pick.kind !== "verses") return;
  assert.equal(pick.book.name, "John");
  assert.equal(pick.chapter.number, 3);
  assert.deepEqual(pick.typedIndexes, [0, 1, 2, 3, 4, 5]);
  assert.equal(pick.namesVerses, false);
  assert.equal(pick.missingChapter, null);
});

test("a verse or a range chooses just those verses, by verse number", () => {
  const single = resolveVersePick(BOOKS, "John 3:16");
  assert.deepEqual(single.kind === "verses" && single.typedIndexes, [2]);
  const range = resolveVersePick(BOOKS, "John 3:16-18");
  assert.deepEqual(range.kind === "verses" && range.typedIndexes, [2, 3, 4]);
  const dotted = resolveVersePick(BOOKS, "john 3.15 – 16");
  assert.deepEqual(dotted.kind === "verses" && dotted.typedIndexes, [1, 2]);
});

test("verses past the end, backwards ranges and verse 0 still choose something sensible", () => {
  const past = resolveVersePick(BOOKS, "John 3:99");
  assert.deepEqual(past.kind === "verses" && past.typedIndexes, [5]);
  const overEnd = resolveVersePick(BOOKS, "John 3:18-40");
  assert.deepEqual(overEnd.kind === "verses" && overEnd.typedIndexes, [4, 5]);
  const backwards = resolveVersePick(BOOKS, "John 3:18-16");
  assert.deepEqual(backwards.kind === "verses" && backwards.typedIndexes, [4]);
  const zero = resolveVersePick(BOOKS, "John 3:0");
  assert.deepEqual(zero.kind === "verses" && zero.typedIndexes, [0]);
});

test("a chapter the book doesn't have shows its last chapter and says so", () => {
  const pick = resolveVersePick(BOOKS, "John 99");
  assert.equal(pick.kind === "verses" && pick.chapter.number, 3);
  assert.equal(pick.kind === "verses" && pick.missingChapter, 99);
});

test("an ambiguous book takes the first match and offers the others", () => {
  const pick = resolveVersePick(BOOKS, "jo 1");
  assert.equal(pick.kind === "verses" && pick.book.name, "Joshua");
  assert.deepEqual(pick.kind === "verses" && names(pick.otherBooks), ["Job", "John"]);
  assert.equal(referenceWithBook("jo 1:2-3", "John"), "John 1:2-3");
  assert.equal(referenceWithBook("jo 1", "Job"), "Job 1");
  assert.equal(referenceWithBook("jo", "Job"), "Job ");
});

test("a book with no chapters, or a chapter with no verses, is reported", () => {
  assert.equal(resolveVersePick(BOOKS, "Empty 1").kind, "problem");
  assert.equal(resolveVersePick(BOOKS, "Hollow 1").kind, "problem");
});

test("what the picker chooses matches what a lineup's scripture item would hold", () => {
  for (const reference of ["John 3", "john 3:16", "John 3:16-18", "John 3:99", "John 3:18-40", "John 99", "jo 1", "Jude 1:2-4"]) {
    const pick = resolveVersePick(BOOKS, reference);
    const built = buildScriptureItem(BOOKS, reference, "KJV");
    assert.ok(pick.kind === "verses" && "item" in built && built.item.type === "scripture", reference);
    const chosen = scriptureItemOfVerses(pick.book.name, pick.chapter, pick.typedIndexes, "KJV");
    assert.deepEqual(chosen?.verses, built.item.verses, reference);
  }
});

test("chosen verses become ranges, in Bible order, whatever order they were ticked in", () => {
  const chapter = BOOKS[2].chapters[1];
  assert.equal(verseRangesLabel(chapter, [4, 0, 2, 1]), "14-16, 18");
  assert.equal(verseRangesLabel(chapter, [3]), "17");
  assert.equal(verseRangesLabel(chapter, [5, 5, 99, -1]), "19");
  const item = scriptureItemOfVerses("John", chapter, [4, 2, 0], "KJV");
  assert.equal(item?.reference, "John 3:14, 16, 18");
  assert.deepEqual(item?.verses.map((verse) => verse.label), ["14", "16", "18"]);
  assert.equal(scriptureItemOfVerses("John", chapter, [0, 1, 2, 3, 4, 5], "KJV")?.reference, "John 3");
  assert.equal(scriptureItemOfVerses("John", chapter, [], "KJV"), null);
  assert.equal(scriptureItemOfVerses("John", chapter, [42], "KJV"), null);
});

test("a joined verse keeps its own range in the label and the reference", () => {
  const chapter = BOOKS[5].chapters[0];
  assert.equal(verseRangesLabel(chapter, [1]), "2-3");
  assert.equal(verseRangesLabel(chapter, [0, 1]), "1-3");
  assert.deepEqual(scriptureItemOfVerses("Jude", chapter, [1, 2], "")?.verses.map((verse) => verse.label), ["2-3", "4"]);
});

test("copied text is the verse then its reference; several verses are numbered", () => {
  const chapter = BOOKS[2].chapters[1];
  assert.equal(verseClipboardText(scriptureItemOfVerses("John", chapter, [2], "KJV")!), "Verse 16\nJohn 3:16 KJV");
  assert.equal(
    verseClipboardText(scriptureItemOfVerses("John", chapter, [2, 3, 5], "KJV")!),
    "16 Verse 16\n17 Verse 17\n19 Verse 19\nJohn 3:16-17, 19 KJV"
  );
  assert.equal(verseClipboardText(scriptureItemOfVerses("John", chapter, [2], "")!), "Verse 16\nJohn 3:16");
});
