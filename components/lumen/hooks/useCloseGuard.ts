"use client";

import { useEffect, useRef } from "react";
import { hasElectronApi } from "@/lib/repository/electron";
import { songEditorHasUnsavedChanges } from "../songWorkspace/songEditorLeave";
import { openSermonEditorHasUnsavedChanges } from "../sermonWorkspace/useSermonEdits";
import { unsavedSermonIds } from "../sermons/sermonEdits";
import type { UseLumen } from "../useLumen";
import { isCloseHeld, whenCloseReleased } from "./closeHold";

// Stops the window closing mid-import or on an unsaved song or sermon; the desktop app waits or asks, a browser shows its own prompt.
export function useCloseGuard(lumen: UseLumen) {
  const { askConfirm } = lumen;
  const closeAllowedRef = useRef(false);
  const closeWaitingRef = useRef(false);
  const stateRef = useRef(lumen.state);
  useEffect(() => {
    stateRef.current = lumen.state;
  });

  useEffect(() => {
    const onBeforeUnload = (unloadEvent: BeforeUnloadEvent) => {
      if (isCloseHeld()) {
        unloadEvent.preventDefault();
        unloadEvent.returnValue = true;
        if (!hasElectronApi() || closeWaitingRef.current) return;
        closeWaitingRef.current = true;
        whenCloseReleased(() => { closeWaitingRef.current = false; window.close(); });
        return;
      }
      if (closeAllowedRef.current) return;
      const unsavedSong = songEditorHasUnsavedChanges();
      const { sermons, sermonEdits } = stateRef.current;
      const unsavedSermon = openSermonEditorHasUnsavedChanges() || unsavedSermonIds(sermons, sermonEdits).length > 0;
      if (!unsavedSong && !unsavedSermon) return;
      unloadEvent.preventDefault();
      unloadEvent.returnValue = true;
      if (!hasElectronApi()) return;
      const what = unsavedSong ? "this song" : "your sermon changes";
      askConfirm({
        title: "Close without saving " + what + "?",
        body: "You haven't saved " + what + ". Closing Lumen throws them away; press Cancel to keep editing, then Save.",
        confirmLabel: "Close without saving",
        danger: true,
        onConfirm: () => { closeAllowedRef.current = true; window.close(); },
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [askConfirm]);
}
