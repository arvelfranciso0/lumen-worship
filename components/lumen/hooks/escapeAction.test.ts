import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveEscape } from "./escapeAction.ts";

const IDLE = {
  presenting: false, presentCountdown: null, confirmDialog: null, globalSearchOpen: false, hotkeysOpen: false,
  lineupItemDialog: null, lineupModalOpen: false, songEditorOpen: false, bibleTranslationsPanelOpen: false, settingsOpen: false, sidebarDrawerOpen: false,
};

test("ends the show only when nothing is open and no text box is in use", () => {
  assert.deepEqual(resolveEscape(IDLE, false), { kind: "stopPresenting" });
  assert.deepEqual(resolveEscape(IDLE, true), { kind: "leaveField" });
});

test("closes one window at a time, top one first", () => {
  assert.deepEqual(resolveEscape({ ...IDLE, settingsOpen: true, hotkeysOpen: true }, false), { kind: "close", patch: { hotkeysOpen: false } });
  assert.deepEqual(resolveEscape({ ...IDLE, settingsOpen: true }, false), { kind: "close", patch: { settingsOpen: false } });
});

test("search closes from its own box, but the editor panels stay open and keep the show going", () => {
  assert.equal(resolveEscape({ ...IDLE, globalSearchOpen: true }, true).kind, "close");
  assert.equal(resolveEscape({ ...IDLE, lineupModalOpen: true }, true).kind, "leaveField");
  assert.equal(resolveEscape({ ...IDLE, lineupModalOpen: true }, false).kind, "none");
  assert.equal(resolveEscape({ ...IDLE, songEditorOpen: true }, false).kind, "none");
});

test("the countdown and the full-screen overlay always stop", () => {
  assert.equal(resolveEscape({ ...IDLE, presentCountdown: 2, settingsOpen: true }, false).kind, "stopPresenting");
  assert.equal(resolveEscape({ ...IDLE, presenting: true, settingsOpen: true }, true).kind, "stopPresenting");
});
