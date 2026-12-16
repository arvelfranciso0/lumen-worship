import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { lastUsedDates, nextServiceDate, nextServiceName, serviceNameOf, usedAgoLabel } from "./lineupNames.ts";

const WEDNESDAY = new Date(2026, 11, 16);

describe("nextServiceName", () => {
  test("names the coming Sunday", () => {
    assert.equal(nextServiceName([], WEDNESDAY), "Sunday, Dec 20");
    assert.equal(nextServiceDate(WEDNESDAY), "2026-12-20");
  });

  test("uses today when today is Sunday", () => {
    assert.equal(nextServiceName([], new Date(2026, 11, 20)), "Sunday, Dec 20");
  });

  test("crosses into the next month", () => {
    assert.equal(nextServiceName([], new Date(2026, 11, 28)), "Sunday, Jan 3");
    assert.equal(nextServiceDate(new Date(2026, 11, 28)), "2027-01-03");
  });

  test("numbers a second lineup for the same Sunday", () => {
    assert.equal(nextServiceName(["Sunday, Dec 20"], WEDNESDAY), "Sunday, Dec 20 (2)");
    assert.equal(nextServiceName(["Sunday, Dec 20", "Sunday, Dec 20 (2)"], WEDNESDAY), "Sunday, Dec 20 (3)");
  });

  test("names any date", () => {
    assert.equal(serviceNameOf("2026-12-24"), "Thursday, Dec 24");
  });
});

describe("usedAgoLabel", () => {
  test("says how long ago a past service was", () => {
    assert.equal(usedAgoLabel("2026-12-16", WEDNESDAY), "used today");
    assert.equal(usedAgoLabel("2026-12-15", WEDNESDAY), "used yesterday");
    assert.equal(usedAgoLabel("2026-12-13", WEDNESDAY), "used 3 days ago");
    assert.equal(usedAgoLabel("2026-12-06", WEDNESDAY), "used 1 week ago");
    assert.equal(usedAgoLabel("2026-11-29", WEDNESDAY), "used 2 weeks ago");
    assert.equal(usedAgoLabel("2026-09-13", WEDNESDAY), "used 3 months ago");
    assert.equal(usedAgoLabel("2025-11-30", WEDNESDAY), "used over a year ago");
  });

  test("a service still ahead isn't a use", () => {
    assert.equal(usedAgoLabel("2026-12-20", WEDNESDAY), null);
    assert.equal(usedAgoLabel("", WEDNESDAY), null);
  });
});

describe("lastUsedDates", () => {
  test("keeps each song's latest past service, leaving out the lineup being built and undated ones", () => {
    const lineups = [
      { id: "old", name: "", date: "2026-11-29", entries: [{ id: "e1", songId: "a" }, { id: "e2", songId: "b" }] },
      { id: "recent", name: "", date: "2026-12-13", entries: [{ id: "e3", songId: "a" }] },
      { id: "ahead", name: "", date: "2026-12-27", entries: [{ id: "e4", songId: "b" }] },
      { id: "undated", name: "", entries: [{ id: "e5", songId: "c" }] },
      { id: "building", name: "", date: "2026-12-14", entries: [{ id: "e6", songId: "b" }] },
    ];
    assert.deepEqual(Object.fromEntries(lastUsedDates(lineups, "building", WEDNESDAY)), { a: "2026-12-13", b: "2026-11-29" });
  });
});
