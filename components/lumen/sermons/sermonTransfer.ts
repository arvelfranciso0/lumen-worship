import type { Sermon } from "../data";
import type { LineupFileBackground, LineupFileContents } from "../lineups/lineupFile.ts";
import { sermonFingerprint } from "../lineups/lineupTransfer.ts";
import { createSermonId } from "./sermons.ts";
import { lookIdsOf } from "./slideMedia.ts";

// How a sermon file compares with this computer: not here yet, the same, or a different version of one here.
export type SermonFileStatus = { kind: "new" } | { kind: "same"; sermonId: string } | { kind: "changed"; existing: Sermon };

export function sermonFileStatus(contents: LineupFileContents, sermons: Sermon[]): SermonFileStatus {
  const imported = contents.sermons[0];
  const existing = sermons.find((sermon) => sermon.id === imported.id);
  if (!existing) return { kind: "new" };
  return sermonFingerprint(existing) === sermonFingerprint(imported) ? { kind: "same", sermonId: existing.id } : { kind: "changed", existing };
}

// "replace" overwrites the copy here; "copy" keeps both, giving the imported one a new id.
export type SermonImportMode = "replace" | "copy";

export type SermonImportPlan = { sermon: Sermon; addedBackgrounds: LineupFileBackground[] };

// Works out the sermon to save and the backgrounds this computer doesn't have yet, without saving anything.
export function planSermonImport(contents: LineupFileContents, library: { sermons: Sermon[]; backgroundIds: string[] }, mode: SermonImportMode): SermonImportPlan {
  const imported = contents.sermons[0];
  const exists = library.sermons.some((sermon) => sermon.id === imported.id);
  const sermon = exists && mode === "copy"
    ? { ...imported, id: createSermonId(), title: imported.title + " (imported)", updatedAt: Date.now() }
    : { ...imported, updatedAt: Date.now() };
  const usedIds = new Set(lookIdsOf(sermon.sections));
  const knownIds = new Set(library.backgroundIds);
  return {
    sermon,
    addedBackgrounds: contents.backgrounds.filter((background) => usedIds.has(background.id) && !knownIds.has(background.id)),
  };
}
