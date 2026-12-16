import type { LumenState } from "../lumenState";

export type EscapeAction =
  | { kind: "stopPresenting" }
  | { kind: "leaveField" }
  | { kind: "none" }
  | { kind: "close"; patch: Partial<LumenState> };

type EscapeState = Pick<
  LumenState,
  "presenting" | "confirmDialog" | "globalSearchOpen" | "hotkeysOpen" | "lineupItemDialog"
  | "lineupBuilderId" | "lineupDraft" | "songEditorOpen" | "bibleTranslationsPanelOpen" | "settingsOpen" | "sidebarDrawerOpen"
>;

// Decides what Escape does: one press closes one window or leaves one text box before it can end the show.
export function resolveEscape(state: EscapeState, isTypingText: boolean): EscapeAction {
  // The full-screen overlay covers every window.
  if (state.presenting) return { kind: "stopPresenting" };
  if (state.confirmDialog) return { kind: "close", patch: { confirmDialog: null } };
  if (state.globalSearchOpen) return { kind: "close", patch: { globalSearchOpen: false, globalSearchQuery: "" } };
  if (state.hotkeysOpen) return { kind: "close", patch: { hotkeysOpen: false } };
  if (isTypingText) return { kind: "leaveField" };
  if (state.lineupItemDialog) return { kind: "close", patch: { lineupItemDialog: null } };
  if (state.bibleTranslationsPanelOpen) return { kind: "close", patch: { bibleTranslationsPanelOpen: false } };
  if (state.settingsOpen) return { kind: "close", patch: { settingsOpen: false } };
  if (state.sidebarDrawerOpen) return { kind: "close", patch: { sidebarDrawerOpen: false } };
  // The song editor closes only with Close, so unsaved work is never lost.
  if (state.songEditorOpen) return { kind: "none" };
  // The lineup builder closes, unless it holds a draft, which only Done, Save or Discard settle.
  if (state.lineupBuilderId) {
    return state.lineupDraft?.lineup.id === state.lineupBuilderId ? { kind: "none" } : { kind: "close", patch: { lineupBuilderId: null } };
  }
  return { kind: "stopPresenting" };
}
