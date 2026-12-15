import { test } from "node:test";
import assert from "node:assert/strict";
import type { Section, Sermon } from "../data";
import { editsOf, hasUnsavedEdits, recordEdit, redoEdit, savedFieldsOf, undoEdit, unsavedSermonIds } from "./sermonEdits.ts";

const slide = (text: string): Section => ({ label: text, lines: [text] });

const SERMON: Sermon = {
  id: "sermon-a", title: "Grace", preacher: "Sam", date: "2026-12-15", series: "", sections: [slide("one"), slide("two"), slide("three")],
  createdAt: 1, updatedAt: 1,
} as Sermon;

test("an edit keeps the saved sermon as it was and is unsaved until undone", () => {
  const fields = { ...savedFieldsOf(SERMON), sections: [slide("one!"), ...SERMON.sections.slice(1)] };
  const edits = recordEdit(null, SERMON, fields, [0, 1, 2], []);
  assert.equal(hasUnsavedEdits(edits), true);
  assert.equal(SERMON.sections[0].lines[0], "one");
  const undone = undoEdit(edits);
  assert.equal(undone.fields.sections, SERMON.sections);
  assert.equal(hasUnsavedEdits(undone), false);
  const redone = redoEdit(undone);
  assert.equal(redone.fields, fields);
  assert.equal(hasUnsavedEdits(redone), true);
});

test("slide positions are traced back to the saved sermon across several edits", () => {
  const firstSections = [slide("new"), ...SERMON.sections];
  const first = recordEdit(null, SERMON, { ...savedFieldsOf(SERMON), sections: firstSections }, [null, 0, 1, 2], []);
  const secondSections = [firstSections[3], firstSections[0], firstSections[1]];
  const second = recordEdit(first, SERMON, { ...savedFieldsOf(SERMON), sections: secondSections }, [3, 0, 1], ["page-1"]);
  assert.deepEqual(second.sourceIndexes, [2, null, 0]);
  assert.deepEqual(second.importedPageIds, ["page-1"]);
});

test("edits made on an older copy of the sermon are dropped", () => {
  const edits = recordEdit(null, SERMON, { ...savedFieldsOf(SERMON), title: "Mercy" }, [0, 1, 2], []);
  const all = { [SERMON.id]: edits };
  assert.equal(editsOf(all, SERMON), edits);
  assert.deepEqual(unsavedSermonIds([SERMON], all), [SERMON.id]);
  const resaved = { ...SERMON, updatedAt: 2 };
  assert.equal(editsOf(all, resaved), null);
  assert.deepEqual(unsavedSermonIds([resaved], all), []);
});
