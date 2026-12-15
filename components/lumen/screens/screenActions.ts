import { getElectronStage } from "../electron-bridges/electronStage";
import { isObsSource, type StageScreen } from "../stage/stageLayout";
import type { UseLumen } from "../useLumen";

export function updateScreen(lumen: UseLumen, screenId: string, update: (screen: StageScreen) => StageScreen) {
  lumen.patch((previousState) => ({
    stageScreens: previousState.stageScreens.map((entry) => (entry.id === screenId ? update(entry) : entry)),
  }));
}

// Asks before deleting a stage screen or OBS source, then closes it everywhere and goes back to All screens.
export function confirmDeleteScreen(lumen: UseLumen, screen: StageScreen) {
  const obsSource = isObsSource(screen);
  lumen.askConfirm({
    title: obsSource ? "Delete livestream source?" : "Delete stage screen?",
    body: obsSource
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
