import { getElectronStage } from "../electron-bridges/electronStage";
import { isOverlay, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";

// Asks before deleting a stage screen or overlay, then closes it everywhere and goes back to All screens.
export function confirmDeleteScreen(lumen: UseLumen, screen: StageScreen) {
  const overlay = isOverlay(screen);
  lumen.askConfirm({
    title: overlay ? "Delete livestream overlay?" : "Delete stage screen?",
    body: overlay
      ? screen.name + " will stop showing in OBS, and its address will no longer work."
      : screen.name + " will stop showing everywhere it is open.",
    danger: true,
    onConfirm: () => {
      getElectronStage()?.closeWindow(screen.id).catch(() => {});
      lumen.patch((previousState) => ({
        stageScreens: previousState.stageScreens.filter((entry) => entry.id !== screen.id),
        screensView: previousState.screensView === screen.id ? "overview" : previousState.screensView,
      }));
    },
  });
}

export function renameScreen(lumen: UseLumen, screenId: string, name: string) {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return;
  lumen.patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screenId ? { ...entry, name: trimmed } : entry)),
  }));
}
