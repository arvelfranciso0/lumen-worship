import { test } from "node:test";
import assert from "node:assert/strict";
import { isMotionFrameDue } from "./motionFrames.ts";

// Frames drawn in ten seconds on a screen with this refresh rate.
function framesPerSecondOn(refreshRate: number): number {
  let lastDrawnAt = -Infinity;
  let drawn = 0;
  for (let refresh = 0; refresh < refreshRate * 10; refresh += 1) {
    const now = (refresh * 1000) / refreshRate;
    if (!isMotionFrameDue(now, lastDrawnAt)) continue;
    lastDrawnAt = now;
    drawn += 1;
  }
  return drawn / 10;
}

test("moving backgrounds draw about 30 frames a second on any screen", () => {
  for (const refreshRate of [30, 59.94, 60, 120, 144, 165, 240]) {
    const rate = framesPerSecondOn(refreshRate);
    assert.ok(rate >= 27 && rate <= 32, refreshRate + " Hz drew " + rate);
  }
});
