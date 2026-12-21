"use client";

import { useCallback, useEffect, useRef } from "react";
import type { UpdateStatus } from "../electron-bridges/electronUpdater";
import type { ConfirmDialogState } from "../lumenState";
import { overlayIsOpen } from "../ui/overlayOpen";
import { isCloseHeld } from "./closeHold";

const PROMPT_CHECK_EVERY_MS = 1000;

function isTypingInField(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLElement && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
}

// Offers a restart once per downloaded update, when nothing is on screen and the user isn't in the middle of something.
export function useUpdateRestart({ updateStatus, restartForUpdate, isPresenting, touring, askConfirm }: {
  updateStatus: UpdateStatus; restartForUpdate: () => void; isPresenting: boolean; touring: boolean;
  askConfirm: (options: ConfirmDialogState) => void;
}) {
  const promptedVersionRef = useRef<string | null>(null);
  const readyVersion = updateStatus.status === "downloaded" ? updateStatus.version : null;

  useEffect(() => {
    if (!readyVersion || isPresenting || touring || promptedVersionRef.current === readyVersion) return;
    const timer = setInterval(() => {
      if (overlayIsOpen() || isTypingInField() || isCloseHeld()) return;
      clearInterval(timer);
      promptedVersionRef.current = readyVersion;
      askConfirm({
        title: "Update ready. Restart now?",
        body: "Lumen " + readyVersion + " is downloaded. Restarting takes about half a minute. Choose Later to keep working, and it installs when you close Lumen; wait half a minute before opening it again.",
        confirmLabel: "Restart now",
        cancelLabel: "Later",
        focusCancel: true,
        onConfirm: restartForUpdate,
      });
    }, PROMPT_CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [readyVersion, isPresenting, touring, askConfirm, restartForUpdate]);

  // The Updates button's restart; asks first while a show is running.
  const installUpdate = useCallback(() => {
    if (!isPresenting) {
      restartForUpdate();
      return;
    }
    askConfirm({
      title: "Stop the show and restart?",
      body: "You're presenting. Restarting closes the audience and stage screens until Lumen opens again.",
      confirmLabel: "Stop and restart",
      danger: true,
      onConfirm: restartForUpdate,
    });
  }, [isPresenting, askConfirm, restartForUpdate]);

  return { installUpdate };
}
