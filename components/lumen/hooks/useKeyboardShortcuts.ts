"use client";

import { useEffect } from "react";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { currentPresentTarget } from "../workspace/presentTarget";
import { currentUndoTarget } from "../workspace/undoTarget";
import type { LumenState } from "../lumenState";
import { resolveEscape } from "./escapeAction";
import type { PatchFn } from "./useUndoRedoHistory";
import { toggleBlack, toggleClearBackground, toggleClearText, toggleLogo } from "../presentation/screenClears";
import { overlayIsOpen } from "../ui/overlayOpen";

export type KeyboardShortcutHandlers = {
  state: LumenState;
  go: (direction: number) => void;
  patch: PatchFn<LumenState>;
  startPresenting: () => void;
  stopPresenting: () => void;
  undo: () => void;
  redo: () => void;
  // Puts the slides grid's preview on screen; null when it shows what's live.
  goLivePreview: (() => void) | null;
};

// Input types that don't take typed text, so Escape has nothing to leave.
const NON_TEXT_INPUT = /^(range|checkbox|radio|color|file|button)$/;
// Fields that take keys themselves: typing, and a dropdown's letters and arrows.
const KEY_FIELD_TAGS = /^(INPUT|TEXTAREA|SELECT)$/;
// Controls that Space presses.
const PRESSABLE_SELECTOR = "button,a[href],summary,[role=button],[role=menuitem],[role=checkbox],[role=switch],[role=tab]";

// Keys replayed from an output or stage window, which drive the show even while a dialog is open here.
const replayedKeys = new WeakSet<Event>();

// Global keyboard shortcuts: deck navigation, blank/black, undo/redo, present, search, escape-to-close.
export function useKeyboardShortcuts({ state, go, patch, startPresenting, stopPresenting, undo, redo, goLivePreview }: KeyboardShortcutHandlers) {
  useEffect(() => {
    const onKey = (keyboardEvent: KeyboardEvent) => {
      const pressedKey = keyboardEvent.key;
      const isCmdOrCtrl = keyboardEvent.metaKey || keyboardEvent.ctrlKey;
      const behindOverlay = !replayedKeys.has(keyboardEvent) && overlayIsOpen();
      if (pressedKey === "F5") {
        keyboardEvent.preventDefault();
        if (behindOverlay) return;
        const editorTarget = currentPresentTarget();
        if (editorTarget) editorTarget.present();
        else startPresenting();
        return;
      }
      const target = keyboardEvent.target as HTMLElement | null;
      const isTyping = !!target && (KEY_FIELD_TAGS.test(target.tagName) || target.isContentEditable);
      if (pressedKey === "Escape") {
        const isTypingText = isTyping && target.tagName !== "SELECT" && !(target instanceof HTMLInputElement && NON_TEXT_INPUT.test(target.type));
        const action = resolveEscape(state, isTypingText);
        if (action.kind === "stopPresenting") stopPresenting();
        else if (action.kind === "leaveField") target?.blur();
        else if (action.kind === "close") patch(action.patch);
        return;
      }
      if (isCmdOrCtrl && (pressedKey === "k" || pressedKey === "K")) {
        keyboardEvent.preventDefault();
        if (behindOverlay && !state.globalSearchOpen) return;
        patch((previousState) => ({ globalSearchOpen: !previousState.globalSearchOpen }));
        return;
      }
      if (isTyping) return;
      if (pressedKey === "?") {
        if (behindOverlay && !state.hotkeysOpen) return;
        keyboardEvent.preventDefault();
        patch((previousState) => ({ hotkeysOpen: !previousState.hotkeysOpen }));
        return;
      }
      if (behindOverlay) return;
      if ((pressedKey === " " || pressedKey === "Enter") && target?.closest(PRESSABLE_SELECTOR)) return;
      if (isCmdOrCtrl && (pressedKey === "z" || pressedKey === "Z")) {
        keyboardEvent.preventDefault();
        const history = currentUndoTarget() ?? { undo, redo };
        if (keyboardEvent.shiftKey) history.redo(); else history.undo();
        return;
      }
      if (isCmdOrCtrl && (pressedKey === "y" || pressedKey === "Y")) {
        keyboardEvent.preventDefault();
        (currentUndoTarget() ?? { redo }).redo();
        return;
      }
      // Enter puts a previewed item on screen, unless a button or link has focus.
      if (pressedKey === "Enter" && goLivePreview && !state.songEditorOpen && (!target || target === document.body)) {
        keyboardEvent.preventDefault();
        goLivePreview();
        return;
      }
      if (pressedKey === "ArrowRight" || pressedKey === " " || pressedKey === "PageDown") { keyboardEvent.preventDefault(); go(1); }
      else if (pressedKey === "ArrowLeft" || pressedKey === "PageUp" || pressedKey === "Backspace") { keyboardEvent.preventDefault(); go(-1); }
      // B clears the text, Shift+B blacks out, G clears the background and L shows the logo.
      else if (isCmdOrCtrl || keyboardEvent.altKey) return;
      else if (keyboardEvent.shiftKey && (pressedKey === "b" || pressedKey === "B")) patch(toggleBlack);
      else if (pressedKey === "b" || pressedKey === "B") patch(toggleClearText);
      else if (pressedKey === "g" || pressedKey === "G") patch(toggleClearBackground);
      else if ((pressedKey === "l" || pressedKey === "L") && state.logoLookId) patch(toggleLogo);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, go, patch, startPresenting, stopPresenting, undo, redo, goLivePreview]);

  // Replays keys pressed on a full-screen output or stage window as if pressed here; Escape there always ends the show.
  useEffect(() => getElectronDisplay()?.onPresentationKey?.((keyPress) => {
    if (keyPress.key === "Escape") { stopPresenting(); return; }
    const replayed = new KeyboardEvent("keydown", { ...keyPress, bubbles: true, cancelable: true });
    replayedKeys.add(replayed);
    document.body.dispatchEvent(replayed);
  }), [stopPresenting]);
}
