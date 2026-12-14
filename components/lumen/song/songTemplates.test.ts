import { test } from "node:test";
import assert from "node:assert/strict";
import { MOTION_LOOKS } from "../media/motionBackgrounds.ts";
import { SONG_TEMPLATE_LABELS, SONG_TEMPLATES, songTemplateOf, songTemplatesIn, songTemplateStyle, templateTints } from "./songTemplates.ts";

test("every label has at least ten templates with unique ids", () => {
  for (const label of SONG_TEMPLATE_LABELS) assert.ok(songTemplatesIn(label).length >= 10, label);
  assert.equal(new Set(SONG_TEMPLATES.map((template) => template.id)).size, SONG_TEMPLATES.length);
});

test("every template in every color uses a moving background and is recognized again", () => {
  const lookIds = new Set(MOTION_LOOKS.map((look) => look.id));
  for (const template of SONG_TEMPLATES) {
    const tints = templateTints(template);
    assert.equal(tints[0].id, template.tintId);
    for (const tint of tints) {
      const style = songTemplateStyle(template, tint.id);
      assert.ok(lookIds.has(style.lookId), style.lookId);
      const found = songTemplateOf(style);
      assert.equal(found?.template.id, template.id, template.id + " " + tint.id);
      assert.equal(found?.tintId, tint.id);
    }
  }
});

test("a design that isn't a template's is no template", () => {
  assert.equal(songTemplateOf(null), null);
  const style = songTemplateStyle(SONG_TEMPLATES[0]);
  assert.equal(songTemplateOf({ ...style, scale: 2 }), null);
  assert.equal(songTemplateOf({ ...style, lookId: "aurora" }), null);
});
