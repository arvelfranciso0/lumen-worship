import type { SlideSourceSettings } from "./stageLayout";
import type { StageContentKind } from "./stageSnapshot";

// The OBS scene a full-slide source asks for: the sermon scene while a sermon is live, the other one for anything else.
export function obsSceneFor(settings: SlideSourceSettings, contentKind: StageContentKind, presenting: boolean): string | null {
  if (!settings.scenes.enabled || !presenting) return null;
  const scene = contentKind === "sermon" ? settings.scenes.sermon : settings.scenes.other;
  return scene.trim() || null;
}
