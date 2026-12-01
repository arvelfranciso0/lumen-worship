import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionColor } from "./sectionColors.ts";

test("numbered sections of the same type share a color", () => {
  assert.equal(sectionColor("Verse 1"), sectionColor("Verse 2"));
});

test("different section types get different colors", () => {
  const colors = ["Verse 1", "Chorus", "Bridge", "Pre-Chorus", "Intro", "Outro", "Tag"].map(sectionColor);
  assert.equal(new Set(colors).size, colors.length);
});

test("matching ignores case and accepts Spanish labels", () => {
  assert.equal(sectionColor("CHORUS"), sectionColor("chorus"));
  assert.equal(sectionColor("Coro"), sectionColor("Chorus"));
  assert.equal(sectionColor("Verso 2"), sectionColor("Verse 1"));
});

test("pre-chorus is not treated as chorus", () => {
  assert.notEqual(sectionColor("Pre-Chorus"), sectionColor("Chorus"));
});

test("unknown labels have no color", () => {
  assert.equal(sectionColor("Genesis 1:1"), null);
  assert.equal(sectionColor(""), null);
});
