import type { StageScreen } from "../stage/stageLayout";
import type { StageState } from "../stage/stageSnapshot";

// A stage screen open on this computer: full screen on a display, or a normal window (displayId null).
export type StageWindowInfo = { screenId: string; displayId: number | null };

// Stage screens bridge (Electron only); their status arrives with the phone remote's status.
export type ElectronStageBridge = {
  setScreens: (screens: StageScreen[]) => Promise<void>;
  openWindow: (screenId: string, title: string, displayId?: number | null) => Promise<StageWindowInfo[]>;
  closeWindow: (screenId: string) => Promise<StageWindowInfo[]>;
  // This computer's address of a screen, for OBS; null when the screen isn't known yet.
  localUrl?: (screenId: string) => Promise<string | null>;
  getWindows: () => Promise<StageWindowInfo[]>;
  onWindowsChanged: (callback: (windows: StageWindowInfo[]) => void) => () => void;
  identifyDisplays: () => Promise<void>;
  sendState: (payload: StageState) => void;
};

declare global {
  interface Window {
    electronStage?: ElectronStageBridge;
  }
}

export function getElectronStage(): ElectronStageBridge | null {
  return typeof window !== "undefined" ? window.electronStage ?? null : null;
}
