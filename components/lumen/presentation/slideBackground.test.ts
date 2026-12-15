import { test } from "node:test";
import assert from "node:assert/strict";
import type { LookOption } from "../data";
import { slideBackgroundOf, withSlideDim } from "./slideBackground.ts";

const PHOTO = { id: "photo", name: "Photo", kind: "Image", swatch: "#000", css: "#000", dim: 0.3 } as LookOption;
const PLAIN = { id: "plain", name: "Plain", kind: "Solid", swatch: "#000", css: "#000" } as LookOption;

test("a slide's own darkening replaces its background's, and a slide without one keeps it", () => {
  assert.equal(withSlideDim(PHOTO, undefined), PHOTO);
  assert.equal(withSlideDim(PHOTO, 0.3), PHOTO, "the same amount needs no copy");
  assert.equal(withSlideDim(PHOTO, 0.6).dim, 0.6);
  assert.equal(withSlideDim(PHOTO, 0).dim, 0, "a slide can turn the darkening off");
  assert.equal(withSlideDim(PHOTO, 0.6), withSlideDim(PHOTO, 0.6), "the same copy each time, so pictures don't redraw");
  assert.equal(PHOTO.dim, 0.3, "the background itself is unchanged");
});

test("a slide shows its own background, or the fallback, darkened as the slide says", () => {
  const looks = [PHOTO, PLAIN];
  assert.equal(slideBackgroundOf({ lookId: "photo" }, looks, PLAIN), PHOTO);
  assert.equal(slideBackgroundOf({ lookId: "photo", backgroundDim: 0.5 }, looks, PLAIN).dim, 0.5);
  assert.equal(slideBackgroundOf({ backgroundDim: 0.5 }, looks, PLAIN).id, "plain");
  assert.equal(slideBackgroundOf({ lookId: "gone" }, looks, PLAIN), PLAIN);
  assert.equal(slideBackgroundOf(null, looks, PLAIN), PLAIN);
});
