import type { LineupEntry } from "../data";
import type { LumenState } from "../lumenState";
import { changedDraft, insertBefore } from "./lineupEdits.ts";

// A trip out of the lineup builder to make a song or sermon for it.
export type BuilderReturn = {
  lineupId: string;
  kind: "song" | "sermon";
  // Where the new one goes: before this entry, or at the end.
  beforeEntryId: string | null;
  // The name it starts with, from a search that found nothing.
  title: string;
  // Its entry in the lineup, once it's made.
  entryId: string | null;
};

const PANELS_CLOSED = { mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false };

// Opens the editor for a new song or sermon, remembering the way back and the place in the lineup.
export function makeForLineupPatch(trip: Omit<BuilderReturn, "entryId">): Partial<LumenState> {
  const builderReturn: BuilderReturn = { ...trip, title: trip.title.trim(), entryId: null };
  return trip.kind === "song"
    ? { builderReturn, songEditorOpen: true, songEditorMode: "create", songEditorTab: "templates" }
    : { builderReturn, sidebarTab: "sermons", openSermonId: null, sermonSlideIndex: 0, sermonRibbonTab: "home", ...PANELS_CLOSED };
}

// The name a new song or sermon starts with when it's being made for a lineup.
export function nameForNew(trip: BuilderReturn | null, kind: BuilderReturn["kind"]): string {
  return trip?.kind === kind && !trip.entryId ? trip.title : "";
}

// Puts the song or sermon just made into the builder's draft, once; nothing happens when it wasn't made for a lineup.
export function addMadePatch(state: LumenState, kind: BuilderReturn["kind"], entry: LineupEntry): Partial<LumenState> {
  const trip = state.builderReturn;
  if (!trip || trip.kind !== kind || trip.entryId) return {};
  const saved = state.lineups.find((lineup) => lineup.id === trip.lineupId);
  if (!saved) return { builderReturn: null };
  const lineupDraft = changedDraft(state.lineupDraft, saved, (snapshot) => ({
    ...snapshot, lineup: insertBefore(snapshot.lineup, [entry], trip.beforeEntryId),
  }));
  return { lineupDraft, builderReturn: { ...trip, entryId: entry.id } };
}

// Goes back to the builder, which picks the new entry.
export function backToBuilderPatch(trip: BuilderReturn): Partial<LumenState> {
  return { songEditorOpen: false, sidebarTab: "lineups", lineupBuilderId: trip.lineupId, viewingLineupId: trip.lineupId, ...PANELS_CLOSED };
}

// Whether the trip was dropped by going elsewhere, so a song or sermon made later isn't added to the lineup.
export function tripIsOver(state: Pick<LumenState, "builderReturn" | "lineups" | "songEditorOpen" | "sidebarTab">): boolean {
  const trip = state.builderReturn;
  if (!trip) return false;
  if (!state.lineups.some((lineup) => lineup.id === trip.lineupId)) return true;
  if (trip.kind === "song") return !state.songEditorOpen;
  return !trip.entryId && state.sidebarTab !== "sermons";
}
