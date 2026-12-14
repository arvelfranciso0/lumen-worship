const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createScreenControl } = require("./screenControl.js");

function createClock() {
  let time = 1000;
  return { now: () => time, advance: (milliseconds) => { time += milliseconds; } };
}

test("the first phone to act controls the screen; others are refused", () => {
  const control = createScreenControl();
  assert.equal(control.claimFor("leader"), true);
  assert.equal(control.claimFor("reader"), false);
  assert.equal(control.claimFor("leader"), true);
  assert.deepEqual(control.getOwner(), { kind: "phone", pairingId: "leader" });
});

test("Done frees the screen for the next phone", () => {
  const control = createScreenControl();
  control.claimFor("leader");
  assert.equal(control.releaseBy("reader"), false);
  assert.equal(control.releaseBy("leader"), true);
  assert.equal(control.claimFor("reader"), true);
});

test("an idle controlling phone is released after the idle time", () => {
  const clock = createClock();
  const control = createScreenControl({ idleReleaseMs: 5000, now: clock.now });
  control.claimFor("leader");
  clock.advance(4000);
  assert.equal(control.claimFor("reader"), false);
  clock.advance(1500);
  assert.equal(control.claimFor("reader"), true);
  assert.deepEqual(control.getOwner(), { kind: "phone", pairingId: "reader" });
});

test("activity keeps control; only true idleness releases it", () => {
  const clock = createClock();
  const control = createScreenControl({ idleReleaseMs: 5000, now: clock.now });
  control.claimFor("leader");
  clock.advance(4000);
  control.claimFor("leader");
  clock.advance(4000);
  assert.equal(control.claimFor("reader"), false);
  clock.advance(1001);
  assert.equal(control.claimFor("reader"), true);
});

test("asking to take over: granted when free, otherwise pending until answered", () => {
  const control = createScreenControl();
  assert.equal(control.requestControl("leader"), "granted");
  assert.equal(control.requestControl("reader"), "requested");
  assert.equal(control.getRequest().pairingId, "reader");
  assert.equal(control.answerRequest(false), true);
  assert.equal(control.getRequest(), null);
  assert.deepEqual(control.getOwner(), { kind: "phone", pairingId: "leader" });
  control.requestControl("reader");
  control.answerRequest(true);
  assert.deepEqual(control.getOwner(), { kind: "phone", pairingId: "reader" });
});

test("releasing the screen lets the next phone take it", () => {
  const control = createScreenControl();
  control.claimFor("leader");
  assert.equal(control.claimFor("reader"), false);
  control.releaseScreen();
  assert.equal(control.claimFor("reader"), true);
});

test("Up next only accepts play commands and removes items once taken", () => {
  const control = createScreenControl();
  assert.equal(control.enqueue("reader", "next", {}, "Next"), null);
  const item = control.enqueue("reader", "playVerse", { book: "John", chapter: 3, verseIndex: 15 }, "John 3:16");
  assert.equal(control.getUpNext().length, 1);
  assert.equal(control.removeQueued(item.id).description, "John 3:16");
  assert.equal(control.getUpNext().length, 0);
});

test("forgetting a phone releases it, clears its request, and can drop its queue", () => {
  const control = createScreenControl();
  control.claimFor("leader");
  control.requestControl("reader");
  control.enqueue("reader", "playSong", { songId: "a" }, "A");
  assert.equal(control.forgetPhone("reader", { dropQueued: true }), true);
  assert.equal(control.getRequest(), null);
  assert.equal(control.getUpNext().length, 0);
  control.forgetPhone("leader");
  assert.equal(control.getOwner(), null);
});

test("a waiting take-over request isn't replaced by another phone until it has gone unanswered a while", () => {
  let time = 0;
  const control = createScreenControl({ now: () => time });
  control.claimFor("leader");
  assert.equal(control.requestControl("reader"), "requested");
  assert.equal(control.requestControl("singer"), "busy");
  assert.equal(control.getRequest().pairingId, "reader");
  assert.equal(control.requestControl("reader"), "requested");
  time += 31 * 1000;
  assert.equal(control.requestControl("singer"), "requested");
  assert.equal(control.getRequest().pairingId, "singer");
});
