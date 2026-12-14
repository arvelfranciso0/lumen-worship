"use client";

import { useEffect } from "react";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import { currentPresentTarget } from "../workspace/presentTarget";
import type { LumenState } from "../lumenState";
import { resolveEscape } from "./escapeAction";
import type { PatchFn } from "./useUndoRedoHistory";

export type KeyboardShortcutHandlers = {
  state: LumenState;
  go: (direction: number) => void;
  patch: PatchFn<LumenState>;
  startPresenting: () => void;
  stopPresenting: () => void;
  undo: () => void;
  redo: () => void;
};

// Input types that don't take typed text, so Escape has nothing to leave.
const NON_TEXT_INPUT = /^(range|checkbox|radio|color|file|button)$/;

// Global keyboard shortcuts: deck navigation, blank/black, undo/redo, present, search, escape-to-close.
export function useKeyboardShortcuts({ state, go, patch, startPresenting, stopPresenting, undo, redo }: KeyboardShortcutHandlers) {
  useEffect(() => {
    const onKey = (keyboardEvent: KeyboardEvent) => {
      const pressedKey = keyboardEvent.key;
      const isCmdOrCtrl = keyboardEvent.metaKey || keyboardEvent.ctrlKey;
      if (pressedKey === "F5") {
        keyboardEvent.preventDefault();
        const editorTarget = currentPresentTarget();
        if (editorTarget) editorTarget.present();
        else startPresenting();
        return;
      }
      const target = keyboardEvent.target as HTMLElement | null;
      const isTyping = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (pressedKey === "Escape") {
        const isTypingText = isTyping && !(target instanceof HTMLInputElement && NON_TEXT_INPUT.test(target.type));
        const action = resolveEscape(state, isTypingText);
        if (action.kind === "stopPresenting") stopPresenting();
        else if (action.kind === "leaveField") target?.blur();
        else if (action.kind === "close") patch(action.patch);
        return;
      }
      if (isCmdOrCtrl && (pressedKey === "k" || pressedKey === "K")) {
        keyboardEvent.preventDefault();
        patch((previousState) => ({ globalSearchOpen: !previousState.globalSearchOpen }));
        return;
      }
      if (isTyping) return;
      if (pressedKey === "?") {
        keyboardEvent.preventDefault();
        patch((previousState) => ({ hotkeysOpen: !previousState.hotkeysOpen }));
        return;
      }
      if (isCmdOrCtrl && (pressedKey === "z" || pressedKey === "Z")) {
        keyboardEvent.preventDefault();
        if (keyboardEvent.shiftKey) redo(); else undo();
        return;
      }
      if (isCmdOrCtrl && (pressedKey === "y" || pressedKey === "Y")) {
        keyboardEvent.preventDefault();
        redo();
        return;
      }
      if (pressedKey === "ArrowRight" || pressedKey === " " || pressedKey === "PageDown") { keyboardEvent.preventDefault(); go(1); }
      else if (pressedKey === "ArrowLeft" || pressedKey === "PageUp" || pressedKey === "Backspace") { keyboardEvent.preventDefault(); go(-1); }
      // B toggles Blank, Shift+B toggles Black.
      else if (keyboardEvent.shiftKey && (pressedKey === "b" || pressedKey === "B")) {
        patch((previousState) => ({ black: !previousState.black, blank: false }));
      } else if (pressedKey === "b" || pressedKey === "B") {
        patch((previousState) => ({ blank: !previousState.blank, black: false }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, go, patch, startPresenting, stopPresenting, undo, redo]);

  // Replays keys pressed on a full-screen output or stage window as if pressed here; Escape there always ends the show.
  useEffect(() => getElectronDisplay()?.onPresentationKey?.((keyPress) => {
    if (keyPress.key === "Escape") { stopPresenting(); return; }
    document.body.dispatchEvent(new KeyboardEvent("keydown", { ...keyPress, bubbles: true, cancelable: true }));
  }), [stopPresenting]);
}
