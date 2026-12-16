import { test } from "node:test";
import assert from "node:assert/strict";
import { colorVariantOf, groupColorVariants } from "./templateVariants.ts";

const item = (id: string, name: string) => ({ id, name });

test("a name ending in a Lumen color is a color variant", () => {
  assert.equal(colorVariantOf("Hands Raised · Sapphire")?.base, "Hands Raised");
  assert.equal(colorVariantOf("Hands Raised · Sapphire")?.tint.id, "sapphire");
  assert.equal(colorVariantOf("Light Over the Crowd - gold")?.tint.id, "gold");
  assert.equal(colorVariantOf("Sunday · Morning"), null);
  assert.equal(colorVariantOf("Gold"), null);
});

test("colors of one design share a card, where the first one was", () => {
  const groups = groupColorVariants([
    item("a", "Easter"),
    item("b", "Light Over the Crowd · Gold"),
    item("c", "Christmas · Silver"),
    item("d", "Light Over the Crowd · Sapphire"),
    item("e", "light over the crowd · Teal"),
  ]);
  assert.deepEqual(groups.map((group) => group.name), ["Easter", "Light Over the Crowd", "Christmas · Silver"]);
  assert.deepEqual(groups[1].variants.map((variant) => variant.item.id), ["b", "d", "e"]);
  assert.deepEqual(groups[1].variants.map((variant) => variant.tint?.id), ["gold", "sapphire", "teal"]);
  assert.equal(groups[2].variants[0].tint, null);
});
