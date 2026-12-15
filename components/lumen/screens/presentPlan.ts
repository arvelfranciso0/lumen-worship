import type { DisplayInfo, OutputStatus } from "../electron-bridges/electronDisplay";
import type { StageWindowInfo } from "../electron-bridges/electronStage";
import type { StageScreen } from "../stage/stageLayout";

// Monitors the audience output is set to, plugged in or not; null (never chosen) picks a second monitor,
// or this computer's own screen when there is none.
export function audienceChoicesOf(outputDisplayIds: number[] | null, displays: DisplayInfo[]): number[] {
  if (outputDisplayIds) return outputDisplayIds;
  const fallback = displays.find((display) => !display.isPrimary) ?? displays.find((display) => display.isPrimary);
  return fallback ? [fallback.id] : [];
}

// The chosen audience monitors that are plugged in right now, in the order they were chosen.
export function audienceDisplayIdsOf(outputDisplayIds: number[] | null, outputStatus: Pick<OutputStatus, "displays">): number[] {
  return audienceChoicesOf(outputDisplayIds, outputStatus.displays)
    .filter((displayId) => outputStatus.displays.some((display) => display.id === displayId));
}

// Reads the older single-monitor setting as a list of monitors.
export function migrateOutputDisplayId(outputDisplayId: number | "auto" | "window" | "none" | undefined): number[] | null {
  if (typeof outputDisplayId === "number") return [outputDisplayId];
  if (outputDisplayId === "none") return [];
  return null;
}

export type PresentOpen = { screenId: string; title: string; displayId: number };
export type PresentSkip = { screenId: string; reason: "unassigned" | "unplugged" | "in-use" };

// Which stage screens Present opens, and where; never covers the audience or another stage screen. Overlays live in OBS.
export function planPresentStageScreens(
  screens: StageScreen[], displays: DisplayInfo[], audienceDisplayIds: number[], openWindows: StageWindowInfo[],
): { open: PresentOpen[]; skipped: PresentSkip[] } {
  const open: PresentOpen[] = [];
  const skipped: PresentSkip[] = [];
  const taken = new Set<number>(openWindows.flatMap((entry) => (entry.displayId === null ? [] : [entry.displayId])));
  for (const displayId of audienceDisplayIds) taken.add(displayId);
  for (const screen of screens) {
    if ((screen.kind && screen.kind !== "stage") || screen.withPresent === false || openWindows.some((entry) => entry.screenId === screen.id)) continue;
    if (screen.displayId === undefined || screen.displayId === null) {
      skipped.push({ screenId: screen.id, reason: "unassigned" });
      continue;
    }
    const display = displays.find((candidate) => candidate.id === screen.displayId);
    if (!display) skipped.push({ screenId: screen.id, reason: "unplugged" });
    else if (taken.has(display.id)) skipped.push({ screenId: screen.id, reason: "in-use" });
    else {
      taken.add(display.id);
      open.push({ screenId: screen.id, title: screen.name, displayId: display.id });
    }
  }
  return { open, skipped };
}
