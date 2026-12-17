"use client";

import { useEffect, useRef } from "react";
import { presentSermon } from "./ribbon/SlideShowTab";
import {
  addSlideWithLayout, copyBoxes, copySlides, cutBoxes, cutSlides, pasteFromEvent, type ClipboardPlace,
} from "./slideCommands";
import type { SermonEditor } from "./useSermonEditor";
import type { SlideImport } from "./useSlideImport";
import type { UseLumen } from "../useLumen";
import { overlayIsOpen } from "../ui/overlayOpen";

const TEXT_FIELD_TAGS = /^(INPUT|TEXTAREA|SELECT)$/;
const BACKSTAGE_SELECTOR = "[data-sermon-backstage]";

// Where Ctrl+X/C/V act: the slide list, the slide, or nowhere when text is being typed or a dialog is open.
function clipboardPlaceOf(root: HTMLElement | null): ClipboardPlace | null {
  if (!root || overlayIsOpen() || root.querySelector(BACKSTAGE_SELECTOR)) return null;
  const active = document.activeElement as HTMLElement | null;
  if (active && (active.isContentEditable || TEXT_FIELD_TAGS.test(active.tagName))) return null;
  if (active?.closest("[data-sermon-slides]")) return "slides";
  if (!active || active === document.body || root.contains(active)) return "canvas";
  return null;
}

// PowerPoint's keys in the Sermons tab: cut, copy and paste boxes and slides, F5 / Shift+F5, Ctrl+M, Ctrl+G / Ctrl+Shift+G and Ctrl+S.
export function useSermonShortcuts(
  lumen: UseLumen, editor: SermonEditor, slideImport: SlideImport, rootRef: React.RefObject<HTMLElement | null>,
  // Undo and redo of the editor's unsaved edits instead of the app's history.
  history?: { undo: () => void; redo: () => void }
) {
  const latestRef = useRef({ lumen, editor, slideImport, history });
  useEffect(() => {
    latestRef.current = { lumen, editor, slideImport, history };
  });

  useEffect(() => {
    const onCopyOrCut = (clipboardEvent: ClipboardEvent) => {
      const place = clipboardPlaceOf(rootRef.current);
      if (!place || !clipboardEvent.clipboardData) return;
      if (window.getSelection()?.toString().trim()) return;
      const { editor: current } = latestRef.current;
      const cutting = clipboardEvent.type === "cut";
      if (place === "slides") {
        if (cutting) cutSlides(current, clipboardEvent.clipboardData);
        else copySlides(current, clipboardEvent.clipboardData);
      } else if (current.selectedBoxes.length > 0) {
        if (cutting) cutBoxes(current, current.selectedBoxes, clipboardEvent.clipboardData);
        else copyBoxes(current, current.selectedBoxes, clipboardEvent.clipboardData);
      } else {
        return;
      }
      clipboardEvent.preventDefault();
    };

    const onPaste = (clipboardEvent: ClipboardEvent) => {
      const place = clipboardPlaceOf(rootRef.current);
      if (!place || !clipboardEvent.clipboardData) return;
      clipboardEvent.preventDefault();
      pasteFromEvent(latestRef.current.editor, latestRef.current.slideImport, clipboardEvent.clipboardData, place);
    };

    // Runs before the app's own keys, so F5 presents this sermon rather than whatever is loaded.
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (overlayIsOpen() || rootRef.current?.querySelector(BACKSTAGE_SELECTOR)) return;
      const { lumen: currentLumen, editor: current, history: ownHistory } = latestRef.current;
      const isCommand = keyEvent.ctrlKey || keyEvent.metaKey;
      const active = document.activeElement as HTMLElement | null;
      const inField = !!active && TEXT_FIELD_TAGS.test(active.tagName);
      const key = keyEvent.key.toLowerCase();
      const isUndo = isCommand && !keyEvent.altKey && key === "z";
      const isRedo = isCommand && !keyEvent.altKey && key === "y";
      if (ownHistory && (isUndo || isRedo)) {
        if (inField || active?.isContentEditable) return;
        current.flush();
        if (isRedo || keyEvent.shiftKey) ownHistory.redo();
        else ownHistory.undo();
      } else if (keyEvent.key === "F5" && !isCommand && !keyEvent.altKey && current.display.canPresent) {
        presentSermon(currentLumen, current, keyEvent.shiftKey ? current.slideIndex : 0);
      } else if (isCommand && !keyEvent.shiftKey && !keyEvent.altKey && key === "m" && !inField) {
        addSlideWithLayout(current, "titleContent");
      } else if (isCommand && !keyEvent.altKey && key === "g" && current.selectedBoxes.length > 0 && clipboardPlaceOf(rootRef.current) === "canvas") {
        if (keyEvent.shiftKey) current.ungroupSelection();
        else current.groupSelection();
      } else if (isCommand && !keyEvent.altKey && key === "s") {
        current.flush();
        current.commit?.();
      } else {
        return;
      }
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
    };

    document.addEventListener("copy", onCopyOrCut);
    document.addEventListener("cut", onCopyOrCut);
    document.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("copy", onCopyOrCut);
      document.removeEventListener("cut", onCopyOrCut);
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [rootRef]);
}
