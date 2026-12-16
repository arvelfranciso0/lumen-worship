import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section } from "../data";
import { decodeLineupFile, encodeLineupFile, type LineupFileContents } from "../lineups/lineupFile.ts";
import { templateImportMessage } from "../song/userTemplates.ts";
import { findSermonTemplate, sermonTemplateSlides } from "./sermonTemplates.ts";
import { unusedSlideDesignIds } from "./slideMedia.ts";
import {
  asSermonTemplate, cleanUserSermonTemplates, isUserSermonTemplateId, planSermonTemplateImport, type UserSermonTemplate,
} from "./userSermonTemplates.ts";

const SLIDES: Section[] = [
  {
    label: "Title", lines: ["Easter Sunday"], lookId: "bg-page-1",
    textBoxes: [{ id: "box-1", text: "Easter Sunday", x: 10, y: 30, w: 80, h: 20, fontSize: 9, align: "center", color: "#ffffff" }],
    animations: [{ id: "anim-1", boxId: "box-1", kind: "entrance", effect: "fade", start: "click", durationMs: 500, delayMs: 0 }],
  },
  { label: "Point", lines: ["He is risen"] },
];

const template = (id: string, name: string, sections: Section[] = SLIDES): UserSermonTemplate => ({ id, name, sections });

const fileOf = (templates: UserSermonTemplate[], backgroundIds: string[] = []): LineupFileContents => ({
  lineups: [], songs: [], sermons: [], looks: {}, sermonTemplates: templates,
  backgrounds: backgroundIds.map((id) => ({ id, name: id, mediaType: "image", mimeType: "image/png", forSlide: true, data: new Blob([id]) })),
});

test("a sermon template file round-trips with its slides and pages", async () => {
  const decoded = await decodeLineupFile(encodeLineupFile(fileOf([{ ...template("mytemplate-a", "Easter"), slideFit: "fill" }], ["bg-page-1"])), "sermonTemplate");
  assert.equal(decoded.sermonTemplates?.length, 1);
  assert.equal(decoded.sermonTemplates?.[0].name, "Easter");
  assert.equal(decoded.sermonTemplates?.[0].slideFit, "fill");
  assert.equal(decoded.sermonTemplates?.[0].sections[0].textBoxes?.[0].text, "Easter Sunday");
  assert.equal(decoded.backgrounds[0].forSlide, true);
});

test("song and sermon template files each name where they belong", async () => {
  const sermonTemplateFile = encodeLineupFile(fileOf([template("mytemplate-a", "Easter")]));
  await assert.rejects(decodeLineupFile(sermonTemplateFile, "template"), /sermon template file/);
  await assert.rejects(decodeLineupFile(sermonTemplateFile, "sermon"), /sermon template file/);
  const songTemplateFile = encodeLineupFile({
    lineups: [], songs: [], sermons: [], looks: {}, backgrounds: [],
    songTemplates: [{ id: "template-a", name: "Blue", style: { font: "serif", lyricStyle: { bold: false, italic: false, outlineWidth: 0 }, scale: 1, lookId: "aurora" } }],
  });
  await assert.rejects(decodeLineupFile(songTemplateFile, "sermonTemplate"), /song template file/);
  await assert.rejects(decodeLineupFile(new Blob(["nope"]), "sermonTemplate"), /isn't a Lumen sermon template file/);
});

test("cleanUserSermonTemplates keeps only templates with slides and a template id", () => {
  const cleaned = cleanUserSermonTemplates([
    template("mytemplate-a", "Good"),
    template("mytemplate-a", "Repeat"),
    template("series", "Looks built in"),
    template("mytemplate-b", "No slides", []),
    { id: "mytemplate-c", name: "x".repeat(80), sections: SLIDES },
    "not a template",
  ]);
  assert.deepEqual(cleaned.map((entry) => entry.id), ["mytemplate-a", "mytemplate-c"]);
  assert.equal(cleaned[1].name.length, 60);
  assert.deepEqual(cleanUserSermonTemplates(null), []);
});

test("planSermonTemplateImport skips copies already here, renames clashes and gives new ids where needed", () => {
  const otherSlides: Section[] = [{ label: "Other", lines: ["Other"] }];
  const library = { templates: [template("mytemplate-a", "Easter")], backgroundIds: [] };
  const plan = planSermonTemplateImport(fileOf([
    template("mytemplate-a", "Easter"),
    template("mytemplate-a", "Easter", otherSlides),
    template("series", "Christmas"),
  ], ["bg-page-1", "bg-unused"]), library, () => "mytemplate-new");
  assert.equal(plan.skipped, 1);
  assert.deepEqual(plan.added.map((entry) => [entry.id, entry.name]), [["mytemplate-new", "Easter (2)"], ["mytemplate-new", "Christmas"]]);
  assert.deepEqual(plan.addedBackgrounds.map((background) => background.id), ["bg-page-1"]);
  assert.equal(templateImportMessage(plan), "Added 2 templates to My templates; 1 template was already here.");
  const withPage = planSermonTemplateImport(fileOf([template("mytemplate-b", "Pages")], ["bg-page-1", "bg-unused"]), { templates: [], backgroundIds: [] });
  assert.deepEqual(withPage.addedBackgrounds.map((background) => background.id), ["bg-page-1"]);
  assert.equal(withPage.added[0].id, "mytemplate-b");
});

test("a user template builds fresh copies of its slides that a new sermon can start from", () => {
  const saved = asSermonTemplate(template("mytemplate-a", "Easter"));
  assert.ok(isUserSermonTemplateId(saved.id));
  assert.equal(findSermonTemplate("mytemplate-a", [saved]), saved);
  assert.equal(findSermonTemplate("mytemplate-a"), undefined);
  const slides = sermonTemplateSlides("mytemplate-a", { title: "", preacher: "", date: "", series: "" }, "#ffffff", [saved]);
  assert.equal(slides.length, 2);
  assert.equal(slides[0].textBoxes?.[0].text, "Easter Sunday");
  assert.notEqual(slides[0].textBoxes?.[0].id, "box-1");
  assert.equal(slides[0].animations?.[0].boxId, slides[0].textBoxes?.[0].id);
  slides[0].lines.push("changed");
  assert.deepEqual(SLIDES[0].lines, ["Easter Sunday"]);
});

test("pages a sermon template shows aren't cleaned up", () => {
  const unused = unusedSlideDesignIds({
    customBackgrounds: [{ id: "bg-page-1", forSlide: true }, { id: "bg-orphan", forSlide: true }],
    sermons: [], customSongs: [], songOverrides: {}, lineupSongLooks: {},
    sermonTemplates: [template("mytemplate-a", "Easter")],
  });
  assert.deepEqual(unused, ["bg-orphan"]);
});
