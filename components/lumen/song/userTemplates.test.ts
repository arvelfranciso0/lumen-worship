import { test } from "node:test";
import assert from "node:assert/strict";
import type { SongStyle } from "../data";
import { decodeLineupFile, encodeLineupFile, type LineupFileContents } from "../lineups/lineupFile.ts";
import {
  cleanUserTemplates, nextTemplateName, planTemplateImport, templateImportMessage, templateStyleOf, uniqueTemplateName, userTemplateOf, type UserSongTemplate,
} from "./userTemplates.ts";

const STYLE: SongStyle = { font: "serif", lyricStyle: { bold: true, italic: false, outlineWidth: 0 }, scale: 1.1, lookId: "bg-upload-1" };
const OTHER_STYLE: SongStyle = { ...STYLE, lookId: "motion-orbits-violet" };

const template = (id: string, name: string, style: SongStyle = STYLE): UserSongTemplate => ({ id, name, style });

const fileOf = (templates: UserSongTemplate[], backgroundIds: string[] = []): LineupFileContents => ({
  lineups: [], songs: [], sermons: [], looks: {}, songTemplates: templates,
  backgrounds: backgroundIds.map((id) => ({ id, name: id, mediaType: "image", mimeType: "image/png", data: new Blob([id]) })),
});

test("uniqueTemplateName numbers a taken name, ignoring case and the template being renamed", () => {
  const templates = [template("a", "Christmas"), template("b", "christmas (2)")];
  assert.equal(uniqueTemplateName("Easter", templates), "Easter");
  assert.equal(uniqueTemplateName("  Christmas ", templates), "Christmas (3)");
  assert.equal(uniqueTemplateName("Christmas", templates, "a"), "Christmas");
  assert.equal(uniqueTemplateName("   ", []), "My template");
  assert.equal(nextTemplateName([template("a", "My template")]), "My template (2)");
});

test("templateStyleOf takes the background every slide shares, but not an imported page", () => {
  const notPage = () => false;
  const slides = (lookIds: (string | undefined)[]) => lookIds.map((lookId) => ({ label: "Verse", lines: ["Line"], ...(lookId ? { lookId } : {}) }));
  assert.equal(templateStyleOf(null, slides([undefined, undefined]), notPage), null);
  assert.deepEqual(templateStyleOf(STYLE, slides([undefined]), notPage), STYLE);
  assert.deepEqual(templateStyleOf(STYLE, slides(["bg-x", "bg-x"]), notPage), { ...STYLE, lookId: "bg-x" });
  assert.deepEqual(templateStyleOf(STYLE, slides(["bg-x", "bg-y"]), notPage), STYLE);
  assert.equal(templateStyleOf(null, slides(["bg-x", "bg-x"]), notPage)?.lookId, "bg-x");
  assert.deepEqual(templateStyleOf(STYLE, slides(["page-1", "page-1"]), (lookId) => lookId === "page-1"), STYLE);
  assert.equal(templateStyleOf(null, [], notPage), null);
});

test("userTemplateOf finds the template with the same design", () => {
  const templates = [template("a", "One", OTHER_STYLE), template("b", "Two")];
  assert.equal(userTemplateOf({ ...STYLE }, templates)?.id, "b");
  assert.equal(userTemplateOf(null, templates), undefined);
});

test("cleanUserTemplates drops broken entries and repeated ids", () => {
  const cleaned = cleanUserTemplates([
    template("a", "Good"),
    { id: "a", name: "Repeat", style: STYLE },
    { id: "../evil", name: "Bad id", style: STYLE },
    { id: "b", name: "No style" },
    { id: "c", name: "x".repeat(80), style: STYLE },
    "not a template",
  ]);
  assert.deepEqual(cleaned.map((entry) => entry.id), ["a", "c"]);
  assert.equal(cleaned[1].name.length, 60);
  assert.deepEqual(cleanUserTemplates("nope"), []);
});

test("a template file round-trips with its background", async () => {
  const blob = encodeLineupFile(fileOf([template("a", "Christmas")], ["bg-upload-1"]));
  const decoded = await decodeLineupFile(blob, "template");
  assert.deepEqual(decoded.songTemplates, [template("a", "Christmas")]);
  assert.equal(decoded.backgrounds.length, 1);
  assert.equal(await decoded.backgrounds[0].data.text(), "bg-upload-1");
});

test("each import names the file it was given the wrong tab for", async () => {
  const templateFile = encodeLineupFile(fileOf([template("a", "Christmas")]));
  await assert.rejects(decodeLineupFile(templateFile, "lineup"), /song template file/);
  await assert.rejects(decodeLineupFile(templateFile, "sermon"), /song template file/);
  const lineupFile = encodeLineupFile({ ...fileOf([]), lineups: [{ id: "lineup-1", name: "Sunday", entries: [] }] });
  await assert.rejects(decodeLineupFile(lineupFile, "template"), /lineup file/);
  await assert.rejects(decodeLineupFile(new Blob(["hello there, not a file"]), "template"), /Lumen song template file/);
});

test("planTemplateImport skips templates already here and renames clashes", () => {
  const library = { templates: [template("a", "Christmas"), template("b", "Easter", OTHER_STYLE)], backgroundIds: [] };
  const contents = fileOf([
    template("a", "Christmas"),
    template("b", "Easter"),
    template("c", "Christmas", OTHER_STYLE),
  ], ["bg-upload-1", "bg-unused"]);
  const plan = planTemplateImport(contents, library, () => "new-id");
  assert.equal(plan.skipped, 1);
  assert.deepEqual(plan.added.map((entry) => [entry.id, entry.name]), [["new-id", "Easter (2)"], ["c", "Christmas (2)"]]);
  assert.deepEqual(plan.addedBackgrounds.map((background) => background.id), ["bg-upload-1"]);
  assert.equal(templateImportMessage(plan), "Added 2 templates to My templates; 1 template was already here.");
});

test("planTemplateImport adds no background this computer already has", () => {
  const plan = planTemplateImport(fileOf([template("a", "Christmas")], ["bg-upload-1"]), { templates: [], backgroundIds: ["bg-upload-1"] });
  assert.equal(plan.addedBackgrounds.length, 0);
  assert.equal(templateImportMessage(plan), "Added “Christmas” to My templates.");
  assert.equal(templateImportMessage({ added: [], skipped: 1 }), "This template is already in My templates.");
});
