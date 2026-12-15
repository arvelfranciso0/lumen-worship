import type { DisplayInfo, OutputStatus } from "../electron-bridges/electronDisplay";
import type { StageScreenStatus } from "../electron-bridges/electronRemote";
import type { StageWindowInfo } from "../electron-bridges/electronStage";
import { displayName, LAPTOP_TILE_TAG } from "./displayNames";
import { audienceChoicesOf } from "./presentPlan";

export type ScreenStatus = { live: boolean; text: string };

export const DEFAULT_AUDIENCE_NAME = "Main output";

export function audienceDisplayName(audienceName: string): string {
  return audienceName.trim() || DEFAULT_AUDIENCE_NAME;
}

// "Display 2", "Display 2 and Display 3", or "3 monitors".
export function monitorListText(displays: DisplayInfo[], displayIds: number[]): string {
  const names = displayIds.map((displayId) => displayName(displays, displayId));
  if (names.length > 2) return names.length + " monitors";
  return names.join(" and ");
}

export function audienceStatus(outputStatus: OutputStatus, outputEnabled: boolean, outputDisplayIds: number[] | null): ScreenStatus {
  if (audienceChoicesOf(outputDisplayIds, outputStatus.displays).length === 0) return { live: false, text: "Not connected" };
  if (outputStatus.active) return { live: true, text: "Live on " + monitorListText(outputStatus.displays, outputStatus.displayIds) };
  if (outputEnabled) return { live: false, text: "Starting…" };
  return { live: false, text: "Off" };
}

export function stageStatus(
  screenId: string, windows: StageWindowInfo[], networkStatuses: StageScreenStatus[], displays: DisplayInfo[], blanked = false,
): ScreenStatus {
  const stageWindow = windows.find((entry) => entry.screenId === screenId);
  const otherDevices = networkStatuses.find((entry) => entry.id === screenId)?.connected ?? 0;
  const parts: string[] = [];
  if (stageWindow) parts.push(stageWindow.displayId === null ? "In a window" : "On " + displayName(displays, stageWindow.displayId));
  if (otherDevices > 0) parts.push(otherDevices + (otherDevices === 1 ? " device" : " devices") + " on Wi-Fi");
  if (parts.length && blanked) parts.push("Blanked");
  return parts.length ? { live: true, text: parts.join(" · ") } : { live: false, text: "Not showing" };
}

// A livestream overlay: how many OBS sources (or browsers) have it open.
export function overlayStatus(screenId: string, networkStatuses: StageScreenStatus[], blanked = false): ScreenStatus {
  const connected = networkStatuses.find((entry) => entry.id === screenId)?.connected ?? 0;
  if (connected === 0) return { live: false, text: "Not connected" };
  const text = connected === 1 ? "OBS connected" : connected + " connected";
  return { live: true, text: blanked ? text + " · Hidden" : text };
}

// What each display is used for, for the Displays list.
export function displayUses(
  displays: DisplayInfo[], outputStatus: OutputStatus, windows: StageWindowInfo[], screenNames: Record<string, string>,
  audienceName = DEFAULT_AUDIENCE_NAME,
): Record<number, string[]> {
  const uses: Record<number, string[]> = Object.fromEntries(displays.map((display) => [display.id, []]));
  for (const display of displays) if (display.isPrimary) uses[display.id].push(LAPTOP_TILE_TAG);
  for (const displayId of outputStatus.displayIds) uses[displayId]?.push(audienceName);
  for (const stageWindow of windows) {
    if (stageWindow.displayId !== null) uses[stageWindow.displayId]?.push(screenNames[stageWindow.screenId] ?? "Stage screen");
  }
  return uses;
}
