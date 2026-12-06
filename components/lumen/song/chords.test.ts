import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chordSummary, chordsFromChordLine, isChord, isChordOnlyLine, lineWithInlineChords, parseInlineChords, transposeChord,
} from "./chords.ts";
import { parseLyricsBlock, sectionsToText } from "./songImport.ts";

test("recognizes common chord spellings", () => {
  for (const chord of ["G", "Em", "D/F#", "Cmaj7", "Asus4", "Bb", "F#m7b5", "Gadd9", "C#dim", "E7(#9)"]) {
    assert.equal(isChord(chord), true, chord);
  }
  for (const word of ["Amazing", "Be", "Add", "Chorus", "x2", "Gone", "Dim"]) {
    assert.equal(isChord(word), false, word);
  }
});

test("chord-only lines allow bar lines but need a chord", () => {
  assert.equal(isChordOnlyLine("G   D/F#  Em  C"), true);
  assert.equal(isChordOnlyLine("| G | D | x2"), true);
  assert.equal(isChordOnlyLine("Amazing grace"), false);
  assert.equal(isChordOnlyLine("| x2"), false);
});

test("inline chords are removed from the text and keep their positions", () => {
  assert.deepEqual(parseInlineChords("[G]Amazing [C]grace how [G]sweet"), {
    text: "Amazing grace how sweet",
    chords: [{ at: 0, chord: "G" }, { at: 8, chord: "C" }, { at: 18, chord: "G" }],
  });
});

test("non-chord brackets stay in the lyric", () => {
  assert.deepEqual(parseInlineChords("Sing it [x2] [D]now"), { text: "Sing it [x2] now", chords: [{ at: 13, chord: "D" }] });
});

test("chord line columns are shifted by the lyric indent", () => {
  assert.deepEqual(chordsFromChordLine("  G      C", 2), [{ at: 0, chord: "G" }, { at: 7, chord: "C" }]);
});

test("inline round trip keeps chords past the end of the line", () => {
  const chords = [{ at: 0, chord: "G" }, { at: 5, chord: "D" }, { at: 9, chord: "Em" }];
  const written = lineWithInlineChords("Hello", chords);
  assert.equal(written, "[G]Hello[D]    [Em]");
  assert.deepEqual(parseInlineChords(written), { text: "Hello", chords });
});

test("transposes root and bass, keeping flats", () => {
  assert.equal(transposeChord("D/F#", 2), "E/G#");
  assert.equal(transposeChord("Bbmaj7", 2), "Cmaj7");
  assert.equal(transposeChord("Em", -2), "Dm");
  assert.equal(transposeChord("G", 0), "G");
});

test("summary collapses repeats across lines and transposes", () => {
  const lineChords = [[{ at: 4, chord: "C" }, { at: 0, chord: "G" }], [{ at: 0, chord: "C" }, { at: 3, chord: "D" }]];
  assert.deepEqual(chordSummary(lineChords), ["G", "C", "D"]);
  assert.deepEqual(chordSummary(lineChords, 2), ["A", "D", "E"]);
});

test("parses chords written above the lyric", () => {
  const [section] = parseLyricsBlock("Verse 1\nG          C        G\nAmazing grace how sweet\nThat saved a wretch");
  assert.deepEqual(section.lines, ["Amazing grace how sweet", "That saved a wretch"]);
  assert.deepEqual(section.lineChords, [[{ at: 0, chord: "G" }, { at: 11, chord: "C" }, { at: 20, chord: "G" }], []]);
});

test("a chord line with no lyric under it becomes an empty line", () => {
  const [intro] = parseLyricsBlock("Intro\nG  D  Em  C");
  assert.deepEqual(intro.lines, [""]);
  assert.deepEqual(intro.lineChords, [[{ at: 0, chord: "G" }, { at: 3, chord: "D" }, { at: 6, chord: "Em" }, { at: 10, chord: "C" }]]);
});

test("songs without chords get no lineChords field", () => {
  const [section] = parseLyricsBlock("Verse 1\nAmazing grace\nHow sweet the sound");
  assert.equal("lineChords" in section, false);
});

test("sectionsToText writes chords inline and parses back the same", () => {
  const sections = parseLyricsBlock("Verse 1\nG          C\nAmazing grace\n\nChorus\n[D]My chains are [G]gone");
  const text = sectionsToText(sections);
  assert.equal(text, "Verse 1\n[G]Amazing gra[C]ce\n\nChorus\n[D]My chains are [G]gone");
  assert.deepEqual(parseLyricsBlock(text), sections);
});
