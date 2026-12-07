import type { LumenState } from "../lumenState";

export type EscapeAction =
  | { kind: "stopPresenting" }
  | { kind: "leaveField" }
  | { kind: "none" }
  | { kind: "close"; patch: Partial<LumenState> };

type EscapeState = Pick<
  LumenState,
  "presenting" | "presentCountdown" | "confirmDialog" | "globalSearchOpen" | "hotkeysOpen" | "lineupItemDialog"
  | "lineupModalOpen" | "songEditorOpen" | "bibleTranslationsPanelOpen" | "settingsOpen" | "sidebarDrawerOpen"
>;

// Decides what Escape does: one press closes one window or leaves one text box before it can end the show.
export function resolveEscape(state: EscapeState, isTypingText: boolean): EscapeAction {
  // The full-screen overlay and the countdown cover every window.
  if (state.presenting || state.presentCountdown !== null) return { kind: "stopPresenting" };
  if (state.confirmDialog) return { kind: "close", patch: { confirmDialog: null } };
  if (state.globalSearchOpen) return { kind: "close", patch: { globalSearchOpen: false, globalSearchQuery: "" } };
  if (state.hotkeysOpen) return { kind: "close", patch: { hotkeysOpen: false } };
  if (isTypingText) return { kind: "leaveField" };
  if (state.lineupItemDialog) return { kind: "close", patch: { lineupItemDialog: null } };
  if (state.bibleTranslationsPanelOpen) return { kind: "close", patch: { bibleTranslationsPanelOpen: false } };
  if (state.settingsOpen) return { kind: "close", patch: { settingsOpen: false } };
  if (state.sidebarDrawerOpen) return { kind: "close", patch: { sidebarDrawerOpen: false } };
  // The editor panels close only with Cancel or ✕, so unsaved work is never lost.
  if (state.songEditorOpen || state.lineupModalOpen) return { kind: "none" };
  return { kind: "stopPresenting" };
}
