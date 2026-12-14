import { test } from "node:test";
import assert from "node:assert/strict";
import { chordSheetLine, chordSheetText, transposeSections, withoutChords } from "./chordSheet.ts";
import { parseLyricsBlock, sectionsToText } from "./songImport.ts";

test("chordSheetLine puts chords over their words and keeps them apart", () => {
  assert.deepEqual(chordSheetLine("Amazing grace", [{ at: 0, chord: "G" }, { at: 8, chord: "C" }]), { chords: "G       C", words: "Amazing grace" });
  assert.equal(chordSheetLine("Hi", [{ at: 0, chord: "Gmaj7" }, { at: 1, chord: "D" }]).chords, "Gmaj7 D");
  assert.equal(chordSheetLine("Amazing", [{ at: 0, chord: "G" }], 2).chords, "A");
});

test("transposing keeps the words and moves every chord", () => {
  const sections = parseLyricsBlock("Verse 1\n[G]Amazing [D/F#]grace");
  assert.equal(sectionsToText(transposeSections(sections, 2)), "Verse 1\n[A]Amazing [E/G#]grace");
  assert.equal(sectionsToText(withoutChords(sections)), "Verse 1\nAmazing grace");
});

test("chordSheetText writes chords above lyrics with section headings", () => {
  const sections = parseLyricsBlock("Chorus\n[G]Amazing grace\n\n[C]How sweet");
  assert.equal(chordSheetText("Grace", "G", sections), "Grace\nKey: G\n\n[Chorus]\nG\nAmazing grace\n\nC\nHow sweet\n");
});
