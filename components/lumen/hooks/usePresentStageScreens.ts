"use client";

import { useCallback, useEffect, useRef } from "react";
import type { OutputStatus } from "../electron-bridges/electronDisplay";
import { getElectronStage, type StageWindowInfo } from "../electron-bridges/electronStage";
import type { LumenState } from "../lumenState";
import { audienceDisplayIdsOf, planPresentStageScreens } from "../screens/presentPlan";

type PresentStageInput = { state: LumenState; outputStatus: OutputStatus; stageWindows: StageWindowInfo[] };

// Opens every assigned stage screen when Present goes live, and closes the ones it opened on Stop.
export function usePresentStageScreens({ state, outputStatus, stageWindows }: PresentStageInput) {
  const presentedRef = useRef(new Set<string>());
  const latestRef = useRef({ state, outputStatus, stageWindows });

  useEffect(() => {
    latestRef.current = { state, outputStatus, stageWindows };
    // A screen stopped by hand is no longer Present's to close.
    for (const screenId of [...presentedRef.current]) {
      if (!stageWindows.some((entry) => entry.screenId === screenId)) presentedRef.current.delete(screenId);
    }
  }, [state, outputStatus, stageWindows]);

  // Opens every assigned stage screen, or only the given ones.
  const openStageScreens = useCallback(async (onlyScreenIds?: Set<string>) => {
    const electronStage = getElectronStage();
    if (!electronStage) return;
    const latest = latestRef.current;
    const audienceDisplayIds = audienceDisplayIdsOf(latest.state.outputDisplayIds, latest.outputStatus);
    const plan = planPresentStageScreens(latest.state.stageScreens, latest.outputStatus.displays, audienceDisplayIds, latest.stageWindows);
    const toOpen = onlyScreenIds ? plan.open.filter((entry) => onlyScreenIds.has(entry.screenId)) : plan.open;
    if (toOpen.length === 0) return;
    await electronStage.setScreens(latest.state.stageScreens).catch(() => {});
    for (const entry of toOpen) {
      try {
        await electronStage.openWindow(entry.screenId, entry.title, entry.displayId);
        presentedRef.current.add(entry.screenId);
      } catch {
        // Leaves this one off; the Screens tab shows it as not showing.
      }
    }
  }, []);

  // While presenting, a stage screen given a monitor opens there.
  const presenting = state.presenting || state.outputEnabled;
  const assignmentKey = state.stageScreens.map((screen) => screen.id + ":" + (screen.displayId ?? "")).join(",");
  const lastAssignmentKeyRef = useRef(assignmentKey);
  useEffect(() => {
    const previous = new Map(lastAssignmentKeyRef.current.split(",").filter(Boolean).map((entry) => entry.split(":") as [string, string]));
    lastAssignmentKeyRef.current = assignmentKey;
    if (!presenting) return;
    const changed = new Set(
      assignmentKey.split(",").filter(Boolean).map((entry) => entry.split(":")).filter(([screenId, displayId]) => displayId !== "" && previous.get(screenId) !== displayId)
        .map(([screenId]) => screenId),
    );
    if (changed.size > 0) openStageScreens(changed);
  }, [assignmentKey, presenting, openStageScreens]);

  const closeStageScreens = useCallback(() => {
    const electronStage = getElectronStage();
    if (!electronStage) return;
    for (const screenId of presentedRef.current) electronStage.closeWindow(screenId).catch(() => {});
    presentedRef.current.clear();
  }, []);

  return { openStageScreens, closeStageScreens };
}
