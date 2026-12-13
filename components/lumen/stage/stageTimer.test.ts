import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjustTimer, formatTimer, idleTimer, isTimerIdle, msUntilTimeOfDay, pauseTimer, startTimer, timerRemaining, timerTone,
} from "./stageTimer.ts";

test("the countdown shows minutes and seconds, then counts up past zero", () => {
  assert.equal(formatTimer(5 * 60_000), "5:00");
  assert.equal(formatTimer(4 * 60_000 + 5_001), "4:06");
  assert.equal(formatTimer(400), "0:01");
  assert.equal(formatTimer(0), "0:00");
  assert.equal(formatTimer(-400), "0:00");
  assert.equal(formatTimer(-12_300), "-0:12");
  assert.equal(formatTimer(62 * 60_000), "1:02:00");
});

test("start, pause, adjust and resume keep the time left", () => {
  const timer = idleTimer(60_000);
  assert.ok(isTimerIdle(timer));
  const running = startTimer(timer, 1_000);
  assert.equal(timerRemaining(running, 21_000), 40_000);
  assert.equal(startTimer(running, 5_000), running);
  const paused = pauseTimer(running, 21_000);
  assert.equal(timerRemaining(paused, 99_000), 40_000);
  assert.ok(!isTimerIdle(paused));
  assert.equal(timerRemaining(adjustTimer(paused, 60_000), 0), 100_000);
  const resumed = startTimer(paused, 50_000);
  assert.equal(timerRemaining(adjustTimer(resumed, -30_000), 60_000), 0);
  assert.equal(timerRemaining(resumed, 100_000), -10_000);
});

test("the last minute is a warning and running over is marked", () => {
  assert.equal(timerTone(61_000), "normal");
  assert.equal(timerTone(60_000), "warning");
  assert.equal(timerTone(0), "over");
  assert.equal(timerTone(-5_000), "over");
});

test("counting down to a time of day", () => {
  const now = new Date(2026, 11, 13, 9, 45, 30).getTime();
  assert.equal(msUntilTimeOfDay("10:00", now), 14 * 60_000 + 30_000);
  assert.equal(msUntilTimeOfDay("9:00", now), null);
  assert.equal(msUntilTimeOfDay("soon", now), null);
});
