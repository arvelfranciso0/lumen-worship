import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveEscape } from "./escapeAction.ts";

const IDLE = {
  presenting: false, confirmDialog: null, globalSearchOpen: false, hotkeysOpen: false,
  lineupItemDialog: null, lineupBuilderId: null, lineupDraft: null, songEditorOpen: false, bibleTranslationsPanelOpen: false, settingsOpen: false, sidebarDrawerOpen: false,
};

test("ends the show only when nothing is open and no text box is in use", () => {
  assert.deepEqual(resolveEscape(IDLE, false), { kind: "stopPresenting" });
  assert.deepEqual(resolveEscape(IDLE, true), { kind: "leaveField" });
});

test("closes one window at a time, top one first", () => {
  assert.deepEqual(resolveEscape({ ...IDLE, settingsOpen: true, hotkeysOpen: true }, false), { kind: "close", patch: { hotkeysOpen: false } });
  assert.deepEqual(resolveEscape({ ...IDLE, settingsOpen: true }, false), { kind: "close", patch: { settingsOpen: false } });
});

test("search closes from its own box, the song editor stays open and the lineup builder closes", () => {
  assert.equal(resolveEscape({ ...IDLE, globalSearchOpen: true }, true).kind, "close");
  assert.equal(resolveEscape({ ...IDLE, lineupBuilderId: "lineup-1" }, true).kind, "leaveField");
  assert.deepEqual(resolveEscape({ ...IDLE, lineupBuilderId: "lineup-1" }, false), { kind: "close", patch: { lineupBuilderId: null } });
  const draft = { lineup: { id: "lineup-1", name: "Sunday", entries: [] }, looks: {}, past: [], future: [] };
  assert.equal(resolveEscape({ ...IDLE, lineupBuilderId: "lineup-1", lineupDraft: draft }, false).kind, "none");
  assert.equal(resolveEscape({ ...IDLE, songEditorOpen: true }, false).kind, "none");
});

test("the full-screen overlay always stops", () => {
  assert.equal(resolveEscape({ ...IDLE, presenting: true, settingsOpen: true }, true).kind, "stopPresenting");
});
