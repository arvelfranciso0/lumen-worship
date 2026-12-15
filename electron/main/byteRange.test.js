const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mediaContentType, parseByteRange } = require("./byteRange.js");

test("parseByteRange reads open, closed and suffix ranges", () => {
  assert.equal(parseByteRange(null, 100), null);
  assert.deepEqual(parseByteRange("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(parseByteRange("bytes=10-19", 100), { start: 10, end: 19 });
  assert.deepEqual(parseByteRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.deepEqual(parseByteRange("bytes=-30", 100), { start: 70, end: 99 });
});

test("parseByteRange refuses ranges it can't serve", () => {
  assert.equal(parseByteRange("bytes=100-", 100), "invalid");
  assert.equal(parseByteRange("bytes=20-10", 100), "invalid");
  assert.equal(parseByteRange("bytes=-", 100), "invalid");
  assert.equal(parseByteRange("bytes=0-5,10-15", 100), "invalid");
  assert.equal(parseByteRange("items=0-5", 100), "invalid");
});

test("mediaContentType rebuilds the type from the stored file name", () => {
  assert.equal(mediaContentType("abc.mp4"), "video/mp4");
  assert.equal(mediaContentType("abc.quicktime"), "video/quicktime");
  assert.equal(mediaContentType("abc.svg+xml"), "image/svg+xml");
  assert.equal(mediaContentType("abc.bin"), "application/octet-stream");
});
