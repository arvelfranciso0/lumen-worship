import { test } from "node:test";
import assert from "node:assert/strict";
import { longSlideNotice, MAX_SLIDE_LINES, parseLyricsBlock, sectionLabelOf } from "./songImport.ts";

test("section names are read bare, in brackets, in parentheses or with a colon", () => {
  assert.equal(sectionLabelOf("Chorus"), "Chorus");
  assert.equal(sectionLabelOf("[Chorus]"), "Chorus");
  assert.equal(sectionLabelOf("[Verse 2]"), "Verse 2");
  assert.equal(sectionLabelOf("[ verse 1 ]"), "Verse 1");
  assert.equal(sectionLabelOf("(Bridge)"), "Bridge");
  assert.equal(sectionLabelOf("{Intro}"), "Intro");
  assert.equal(sectionLabelOf("Chorus:"), "Chorus");
  assert.equal(sectionLabelOf("[Pre-Chorus]"), "Pre-Chorus");
  assert.equal(sectionLabelOf("[Pre Chorus]"), "Pre-Chorus");
  assert.equal(sectionLabelOf("Prechorus 2"), "Pre-Chorus 2");
  assert.equal(sectionLabelOf("[Coro]"), "Chorus");
});

test("lyric lines and chords are never read as section names", () => {
  assert.equal(sectionLabelOf("[G]Amazing grace"), null);
  assert.equal(sectionLabelOf("[Repeat]"), null);
  assert.equal(sectionLabelOf("The chorus of angels"), null);
  assert.equal(sectionLabelOf("[Chorus"), null);
});

test("a chord sheet with bracketed section names splits into sections", () => {
  const sections = parseLyricsBlock("[Verse 1]\nG       C\nAmazing grace\n\n[Chorus]\n[D]My chains are [G]gone");
  assert.deepEqual(sections.map((section) => section.label), ["Verse 1", "Chorus"]);
  assert.deepEqual(sections[0].lines, ["Amazing grace"]);
  assert.deepEqual(sections[0].lineChords, [[{ at: 0, chord: "G" }, { at: 8, chord: "C" }]]);
  assert.deepEqual(sections[1].lines, ["My chains are gone"]);
});

test("a slide with too many lines is named, and slides that fit say nothing", () => {
  const longLyrics = Array.from({ length: MAX_SLIDE_LINES + 1 }, (_line, lineIndex) => "Line " + lineIndex).join("\n");
  assert.equal(longSlideNotice(parseLyricsBlock("Verse 1\nOne\nTwo\n\nChorus\nThree")), "");
  assert.match(longSlideNotice(parseLyricsBlock("Chorus\n" + longLyrics)), /^Chorus has 13 lines on one slide/);
  assert.match(longSlideNotice(parseLyricsBlock(longLyrics + "\n\n" + longLyrics)), /^2 slides have more than 12 lines/);
});
