import { test } from "node:test";
import assert from "node:assert/strict";
import { holdClose, isCloseHeld, whenCloseReleased } from "./closeHold.ts";

test("the window is held until every hold is released", () => {
  const releaseFirst = holdClose();
  const releaseSecond = holdClose();
  let ran = 0;
  whenCloseReleased(() => { ran += 1; });
  releaseFirst();
  releaseFirst();
  assert.equal(isCloseHeld(), true);
  assert.equal(ran, 0);
  releaseSecond();
  assert.equal(isCloseHeld(), false);
  assert.equal(ran, 1);
});

test("with nothing held, waiting runs straight away", () => {
  let ran = false;
  whenCloseReleased(() => { ran = true; });
  assert.equal(ran, true);
});
