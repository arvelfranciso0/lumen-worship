import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section } from "../data";
import { sermonThemeIdOf, SLIDE_THEMES, themedSections, themeIdOf } from "./slideThemes.ts";

const options = { isPage: (lookId: string) => lookId.startsWith("page-"), defaultTextColor: "#ffffff" };
const bold = SLIDE_THEMES.find((theme) => theme.id === "bold")!;

test("themeIdOf matches a design to its theme however its fields are ordered", () => {
  assert.equal(themeIdOf(bold.style), "bold");
  const reordered = { ...bold.style, lyricStyle: { outlineColor: "#000000", outlineWidth: 2, italic: false, bold: false, color: "#FFFFFF" } };
  assert.equal(themeIdOf(reordered), "bold");
  assert.equal(themeIdOf({ ...bold.style, scale: 1.3 }), null);
});

test("themedSections themes every slide but imported pages, turning plain text into boxes", () => {
  const sections: Section[] = [
    { label: "Verse", lines: ["Amazing grace"] },
    { label: "Page", lines: [], lookId: "page-1" },
    { label: "Empty", lines: [], lookId: "midnight", videoPlayback: { loop: true, sound: false } },
  ];
  const themed = themedSections(sections, bold.style, options);
  assert.equal(themed[0].lookId, "ember");
  assert.equal(themed[0].textBoxes?.[0].font, "bebas");
  assert.equal(themed[0].textBoxes?.[0].text, "Amazing grace");
  assert.equal(themed[1], sections[1]);
  assert.equal(themed[2].textBoxes, undefined);
  assert.equal(themed[2].videoPlayback, undefined);
  assert.equal(sermonThemeIdOf(themed, options), "bold");

  const reset = themedSections(themed, null, options);
  assert.equal(reset[0].lookId, undefined);
  assert.equal(reset[0].textBoxes?.[0].font, undefined);
  assert.equal(sermonThemeIdOf(reset, options), "default");
});

test("themedSections for a song clears slide backgrounds and keeps lyrics slides plain", () => {
  const sections: Section[] = [
    { label: "Verse", lines: ["Amazing grace"], lookId: "aurora" },
    { label: "Chorus", lines: ["My chains"], textBoxes: [{ id: "box", text: "My chains", x: 10, y: 10, w: 80, h: 20, fontSize: 6, align: "center", color: "#000000" }] },
  ];
  const themed = themedSections(sections, bold.style, { ...options, forSong: true });
  assert.equal(themed[0].lookId, undefined);
  assert.equal(themed[0].textBoxes, undefined);
  assert.equal(themed[1].textBoxes?.[0].font, "bebas");
  assert.equal(themed[1].textBoxes?.[0].color, "#ffffff");
});
