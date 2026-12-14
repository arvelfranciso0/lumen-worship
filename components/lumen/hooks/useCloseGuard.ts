"use client";

import { useEffect, useRef } from "react";
import { hasElectronApi } from "@/lib/repository/electron";
import { songEditorHasUnsavedChanges } from "../songWorkspace/songEditorLeave";
import type { UseLumen } from "../useLumen";
import { isCloseHeld, whenCloseReleased } from "./closeHold";

// Stops the window closing mid-import or on an unsaved song; the desktop app waits or asks, a browser shows its own prompt.
export function useCloseGuard(lumen: UseLumen) {
  const { askConfirm } = lumen;
  const closeAllowedRef = useRef(false);
  const closeWaitingRef = useRef(false);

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
      if (closeAllowedRef.current || !songEditorHasUnsavedChanges()) return;
      unloadEvent.preventDefault();
      unloadEvent.returnValue = true;
      if (!hasElectronApi()) return;
      askConfirm({
        title: "Close without saving this song?",
        body: "You haven't saved this song. Closing Lumen throws away the changes; press Cancel to keep editing, then Save.",
        confirmLabel: "Close without saving",
        danger: true,
        onConfirm: () => { closeAllowedRef.current = true; window.close(); },
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [askConfirm]);
}
