"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getElectronDisplay, type OutputStatus } from "../electron-bridges/electronDisplay";
import type { LumenState } from "../lumenState";
import { audienceDisplayIdsOf } from "../screens/presentPlan";
import { audienceDisplayName } from "../screens/screenStatus";
import type { PatchFn } from "./useUndoRedoHistory";

const DEFAULT_OUTPUT_STATUS: OutputStatus = { active: false, displayIds: [], display: null, displays: [] };

// Tracks and drives the audience output windows, one per chosen monitor (Electron only).
export function useOutputWindow(state: LumenState, patch: PatchFn<LumenState>) {
  const [outputStatus, setOutputStatus] = useState<OutputStatus>(DEFAULT_OUTPUT_STATUS);

  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay) return;
    electronDisplay.getStatus().then(setOutputStatus).catch(() => {});
    return electronDisplay.onStatusChanged(setOutputStatus);
  }, []);

  // The chosen monitors that are plugged in, as a stable key so the effect only reruns when they change.
  const targetKey = audienceDisplayIdsOf(state.outputDisplayIds, outputStatus).join(",");
  const hasTarget = targetKey !== "";
  const outputTitle = audienceDisplayName(state.audienceName);

  // Opens, closes, or moves the output windows when the chosen monitors change.
  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay) return;
    if (state.outputEnabled && targetKey) {
      electronDisplay.openOutput(targetKey.split(",").map(Number), outputTitle).then((result) => {
        if (!result.ok) {
          // Resets outputEnabled if opening fails; no reason means it was closed again before it finished opening.
          if (result.reason) console.error("Failed to open second-monitor output window:", result.reason);
          patch({ outputEnabled: false });
          return;
        }
        setOutputStatusFromOpenResult();
      }).catch((error) => {
        console.error("output:open IPC call failed:", error);
        patch({ outputEnabled: false });
      });
    } else {
      electronDisplay.closeOutput().catch((error) => {
        console.error("output:close IPC call failed:", error);
      });
    }

    function setOutputStatusFromOpenResult() {
      electronDisplay!.getStatus().then(setOutputStatus).catch((error) => {
        console.error("display:status IPC call failed:", error);
      });
    }
  }, [state.outputEnabled, targetKey, outputTitle, patch]);

  // Stops presenting when every output window is closed by hand.
  const wasActiveRef = useRef(false);
  useEffect(() => {
    const wasActive = wasActiveRef.current;
    wasActiveRef.current = outputStatus.active;
    if (wasActive && !outputStatus.active && state.outputEnabled && hasTarget) patch({ outputEnabled: false });
  }, [outputStatus.active, state.outputEnabled, hasTarget, patch]);

  // Present/F5/Fullscreen route to a second monitor when available, otherwise fall back to same-window fullscreen.
  const secondaryDisplayAvailable = useMemo(
    () => outputStatus.displays.some((display) => !display.isPrimary),
    [outputStatus.displays]
  );

  // Shape of the first monitor showing or about to show the output, for cropping previews consistently.
  const firstTargetId = hasTarget ? Number(targetKey.split(",")[0]) : null;
  const outputAspectRatio = useMemo(() => {
    const targetDisplay = outputStatus.display
      ?? outputStatus.displays.find((display) => display.id === firstTargetId)
      ?? outputStatus.displays.find((display) => !display.isPrimary)
      ?? null;
    return targetDisplay && targetDisplay.height > 0 ? targetDisplay.width / targetDisplay.height : 16 / 9;
  }, [outputStatus.display, outputStatus.displays, firstTargetId]);

  return { outputStatus, secondaryDisplayAvailable, outputAspectRatio };
}
