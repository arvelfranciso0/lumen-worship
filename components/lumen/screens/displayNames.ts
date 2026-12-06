import type { DisplayInfo } from "../electron-bridges/electronDisplay";

export const LAPTOP_TILE_LABEL = "This laptop";
export const LAPTOP_TILE_TAG = "Lumen's controls are here";

// "Display 2", or "Display 1 (this laptop)" for the screen Lumen runs on; numbered like the Identify overlay.
export function displayName(displays: DisplayInfo[], displayId: number | null | undefined): string {
  const index = displays.findIndex((display) => display.id === displayId);
  if (index < 0) return "Display";
  return "Display " + (index + 1) + (displays[index].isPrimary ? " (this laptop)" : "");
}

// Short name for a monitor tile: "This laptop" for Lumen's own screen, otherwise "Display 2".
export function displayTileLabel(displays: DisplayInfo[], display: DisplayInfo): string {
  return display.isPrimary ? LAPTOP_TILE_LABEL : displayName(displays, display.id);
}

// Warning shown when a full-screen output is set to the screen Lumen runs on.
export const LAPTOP_COVER_WARNING = "It will cover Lumen on this laptop while it's showing. Press Esc to come back.";

export function displaySize(display: DisplayInfo): string {
  return display.width + "×" + display.height;
}
