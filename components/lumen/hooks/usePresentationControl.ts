"use client";

import { useCallback, useEffect } from "react";
import { getElectronDisplay } from "../electron-bridges/electronDisplay";
import type { LumenState } from "../lumenState";
import type { PatchFn } from "./useUndoRedoHistory";

// Starts/stops presenting straight away; the desktop app always uses the output window
// (a separate window on this screen when there is no second one), the browser a full-screen overlay.
export function usePresentationControl(
  state: LumenState, patch: PatchFn<LumenState>, secondaryDisplayAvailable: boolean,
  { onLive, onStop, audienceReady = true, onNoAudience }: {
    onLive?: () => void; onStop?: () => void;
    // False in the desktop app when no chosen audience monitor is plugged in; Present then calls onNoAudience instead.
    audienceReady?: boolean; onNoAudience?: () => void;
  } = {},
) {
  const isPresenting = state.presenting || state.outputEnabled;

  const startPresenting = useCallback(() => {
    if (isPresenting) return;
    if (getElectronDisplay() && !audienceReady) { onNoAudience?.(); return; }
    patch((previousState) => (secondaryDisplayAvailable || getElectronDisplay()
      ? (previousState.outputEnabled ? {} : { outputEnabled: true, presentStartedAt: Date.now(), pausedService: null })
      : { presenting: true, presentStartedAt: Date.now(), pausedService: null }));
    onLive?.();
  }, [isPresenting, patch, secondaryDisplayAvailable, onLive, audienceReady, onNoAudience]);

  const stopPresenting = useCallback(() => {
    patch({ presenting: false, outputEnabled: false, presentStartedAt: null });
    onStop?.();
  }, [patch, onStop]);

  // Mirrors state.presenting into the operator window's real OS fullscreen state.
  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay) return;
    electronDisplay.setOperatorFullScreen(state.presenting).catch(() => {});
  }, [state.presenting]);

  return { isPresenting, startPresenting, stopPresenting };
}
