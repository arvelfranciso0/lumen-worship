import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section } from "../data";
import {
  backgroundSections, effectOf, effectSections, FONT_PAIRS, fontPairIdOf, refontSections, sermonThemeIdOf, SLIDE_THEMES, themedSections, themeIdOf, themeVariants,
} from "./slideThemes.ts";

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

test("a theme's variant still counts as that theme", () => {
  const classic = SLIDE_THEMES.find((theme) => theme.id === "classic")!;
  const [, second] = themeVariants(classic);
  assert.equal(themeIdOf(second), "classic");
  const sections = themedSections([{ label: "Verse", lines: ["Grace"] }], second, options);
  assert.equal(sermonThemeIdOf(sections, options), "classic");
});

test("theme fonts give headings and body text their own fonts", () => {
  const sections: Section[] = [{
    label: "Point", lines: [], textBoxes: [
      { id: "title", text: "Title", x: 0, y: 0, w: 10, h: 10, fontSize: 9, align: "left", color: "#ffffff" },
      { id: "body", text: "Body", x: 0, y: 20, w: 10, h: 10, fontSize: 4, align: "left", color: "#ffffff" },
    ],
  }];
  const pair = FONT_PAIRS.find((candidate) => candidate.id === "elegant")!;
  const refonted = refontSections(sections, pair, options.isPage);
  assert.deepEqual(refonted[0].textBoxes?.map((box) => box.font), ["playfair", "inter"]);
  assert.equal(fontPairIdOf(refonted, options.isPage), "elegant");
});

test("a light background style turns light text dark, but not text on a filled shape", () => {
  const sections: Section[] = [{
    label: "One", lines: [], textBoxes: [
      { id: "text", text: "Hi", x: 0, y: 0, w: 10, h: 10, fontSize: 5, align: "left", color: "#f8fafc" },
      { id: "shape", text: "Go", x: 0, y: 0, w: 10, h: 10, fontSize: 5, align: "left", color: "#ffffff", shape: "rect", fill: "#4472c4" },
    ],
  }];
  const restyled = backgroundSections(sections, "style-office-1", true, { isPage: options.isPage });
  assert.equal(restyled[0].lookId, "style-office-1");
  assert.equal(restyled[0].textBoxes?.[0].color, "#1a1a1a");
  assert.equal(restyled[0].textBoxes?.[1].color, "#ffffff");
  const withShadow = effectSections(restyled, "shadow", options.isPage);
  assert.equal(withShadow[0].textBoxes?.[1].effect, "shadow");
  assert.equal(withShadow[0].textBoxes?.[0].effect, undefined);
  assert.equal(effectOf(withShadow), "shadow");
});
