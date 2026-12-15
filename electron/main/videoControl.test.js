const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cleanVideoCommand, cleanVideoStatus } = require("./videoControl.js");

test("video commands keep only known actions and a valid seek time", () => {
  assert.deepEqual(cleanVideoCommand({ action: "play", extra: 1 }), { action: "play" });
  assert.deepEqual(cleanVideoCommand({ action: "seek", time: 12.5 }), { action: "seek", time: 12.5 });
  assert.equal(cleanVideoCommand({ action: "seek", time: -1 }), null);
  assert.equal(cleanVideoCommand({ action: "seek", time: "3" }), null);
  assert.equal(cleanVideoCommand({ action: "delete" }), null);
  assert.equal(cleanVideoCommand(null), null);
});

test("a video command can name one video on the slide", () => {
  assert.deepEqual(cleanVideoCommand({ action: "pause", videoId: "box-2" }), { action: "pause", videoId: "box-2" });
  assert.deepEqual(cleanVideoCommand({ action: "seek", time: 3, videoId: "background" }), { action: "seek", time: 3, videoId: "background" });
  assert.equal(cleanVideoCommand({ action: "play", videoId: 7 }), null);
  assert.equal(cleanVideoCommand({ action: "play", videoId: "" }), null);
  assert.equal(cleanVideoCommand({ action: "play", videoId: "x".repeat(81) }), null);
});

test("video status lists each video with every field of the right type", () => {
  const first = { id: "background", playing: true, time: 3, duration: 10, muted: false, area: { left: 0, top: 0, width: 1, height: 1 } };
  const second = { id: "box-2", playing: false, time: 0, duration: 48, muted: true, area: { left: 0.5, top: 0.3, width: 0.4, height: 0.5 } };
  const status = { slideKey: "songs|s1|0", videos: [first, second] };
  assert.deepEqual(cleanVideoStatus({ ...status, extra: "x", videos: [{ ...first, extra: 1 }, second] }), status);
  assert.equal(cleanVideoStatus({ ...status, videos: [{ ...first, time: Number.NaN }] }), null);
  assert.equal(cleanVideoStatus({ ...status, videos: [{ ...first, playing: "yes" }] }), null);
  assert.equal(cleanVideoStatus({ ...status, videos: [{ ...first, id: 4 }] }), null);
  assert.equal(cleanVideoStatus({ ...status, videos: [{ ...first, area: undefined }] }), null);
  assert.equal(cleanVideoStatus({ ...status, videos: [{ ...first, area: { ...first.area, width: "wide" } }] }), null);
  assert.deepEqual(cleanVideoStatus({ ...status, videos: [{ ...first, area: { ...first.area, extra: 1 } }] }), { ...status, videos: [first] });
  assert.deepEqual(cleanVideoStatus({ ...status, videos: [] }), { slideKey: status.slideKey, videos: [] });
  assert.equal(cleanVideoStatus({ ...status, videos: undefined }), null);
  assert.equal(cleanVideoStatus({ ...status, videos: Array.from({ length: 13 }, () => first) }), null);
  assert.equal(cleanVideoStatus({ ...status, slideKey: 5 }), null);
});
