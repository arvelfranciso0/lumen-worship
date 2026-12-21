import { test } from "node:test";
import assert from "node:assert/strict";
import { isOwnTintLookId, MOTION_DESIGNS, MOTION_LOOKS, MOTION_TINTS, motionPartsOf, motionSvgOf } from "./motionBackgrounds.ts";

test("every design comes in every tint, its own first", () => {
  assert.equal(MOTION_LOOKS.length, MOTION_DESIGNS.length * MOTION_TINTS.length);
  assert.equal(new Set(MOTION_LOOKS.map((look) => look.id)).size, MOTION_LOOKS.length);
  for (const design of MOTION_DESIGNS) assert.deepEqual([...design.tints].sort(), MOTION_TINTS.map((tint) => tint.id).sort(), design.id);
});

test("a moving background's id names its design and tint", () => {
  for (const look of MOTION_LOOKS) {
    const parts = motionPartsOf(look.id);
    assert.ok(parts, look.id);
    assert.equal("motion-" + parts.design.id + "-" + parts.tint.id, look.id);
  }
  assert.equal(motionPartsOf("aurora"), null);
  assert.equal(motionPartsOf("motion-nothing-gold"), null);
});

test("only each design's own tint is offered in the pickers", () => {
  assert.equal(MOTION_LOOKS.filter((look) => isOwnTintLookId(look.id)).length, MOTION_DESIGNS.length);
  assert.ok(isOwnTintLookId("aurora"));
});

test("the still frame has no animation and the moving one does", () => {
  for (const look of MOTION_LOOKS.filter((look) => !motionPartsOf(look.id)?.design.shader)) {
    assert.ok(look.css.includes("%3Canimate"), look.id);
    assert.ok(look.still && !look.still.includes("%3Canimate"), look.id);
    assert.ok(!/[<>#"&]/.test(look.css.slice(look.css.indexOf(",") + 1, look.css.lastIndexOf('")'))), look.id + " is escaped");
  }
});

test("a prefixed SVG only points at its own gradients", () => {
  for (const design of MOTION_DESIGNS) {
    if (design.shader) continue;
    const svg = motionSvgOf(design, MOTION_TINTS[0], "live-");
    const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
    const used = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);
    assert.ok(used.length > 0, design.id);
    for (const id of used) assert.ok(id.startsWith("live-") && ids.has(id), design.id + " " + id);
  }
});

test("shader designs have a program and a plain fallback", () => {
  const shaderDesigns = MOTION_DESIGNS.filter((design) => design.shader);
  assert.equal(shaderDesigns.length, 6);
  for (const design of shaderDesigns) {
    assert.match(design.shader!.fragment, /void main\(\)/, design.id);
    assert.ok(design.shader!.maxPixels > 0, design.id);
  }
  for (const look of MOTION_LOOKS.filter((look) => motionPartsOf(look.id)?.design.shader)) {
    assert.ok(look.css.startsWith("radial-gradient("), look.id);
    assert.equal(look.still, look.css, look.id);
  }
});
