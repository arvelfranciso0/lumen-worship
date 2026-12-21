// Preview versus live: what a sidebar tab is looking at, and what putting it on screen changes.

import type { LumenState, ServicePlace, SidebarTab, ViewTarget } from "../lumenState";
import { isSermonSongId } from "../sermons/sermons.ts";
import { isLineupHeading } from "./lineupItems.ts";
import { PAST_START_INDEX, resolveAdjacentSetSong } from "./navigation.ts";

type LiveFields = Pick<LumenState, "mode" | "songId" | "book" | "chapter" | "liveLineupId" | "liveEntryId">;

// What's on screen, in the same terms as a preview.
export function liveTargetOf(state: LiveFields): ViewTarget {
  if (state.mode === "bible") return { kind: "bible", book: state.book, chapter: state.chapter };
  if (state.mode === "lineups" && state.liveLineupId && state.liveEntryId) {
    return { kind: "song", songId: state.songId, lineupId: state.liveLineupId, entryId: state.liveEntryId };
  }
  return { kind: "song", songId: state.songId };
}

export function sameTarget(first: ViewTarget, second: ViewTarget): boolean {
  if (first.kind === "bible" || second.kind === "bible") {
    return first.kind === "bible" && second.kind === "bible" && first.book === second.book && first.chapter === second.chapter;
  }
  return first.songId === second.songId && (first.entryId ?? null) === (second.entryId ?? null)
    && (first.lineupId ?? null) === (second.lineupId ?? null);
}

// The preview the slides grid shows for the browsed tab, or null when it shows what's live.
export function viewOf(state: LiveFields & Pick<LumenState, "views" | "sidebarTab">): ViewTarget | null {
  const view = state.views[state.sidebarTab];
  return view && !sameTarget(view, liveTargetOf(state)) ? view : null;
}

// Opens an item in a tab's preview, or shows what's live there when the item is already live; a picked slide is kept.
export function previewPatch(state: LumenState, tab: SidebarTab, target: ViewTarget): Partial<LumenState> {
  const views = { ...state.views };
  if (target.slideIndex == null && sameTarget(target, liveTargetOf(state))) delete views[tab];
  else views[tab] = target;
  return { views };
}

type ServiceFields = Pick<LumenState, "mode" | "songId" | "liveLineupId" | "liveEntryId" | "pausedService" | "lineups">;

const isPresentingState = (state: Pick<LumenState, "presenting" | "outputEnabled">) => state.presenting || state.outputEnabled;

// True when the item on screen is a sermon.
export const sermonOnScreen = (state: Pick<LumenState, "mode" | "songId">) => state.mode !== "bible" && isSermonSongId(state.songId);

// True while a song or sermon is being presented, on its own or from a lineup.
export function isSongLive(state: Pick<LumenState, "mode" | "songId" | "presenting" | "outputEnabled">, songId: string): boolean {
  return isPresentingState(state) && state.mode !== "bible" && state.songId === songId;
}

// Where the running service is in its lineup: the entry on screen (or last on screen, behind a Bible verse), or the one a sermon interrupted.
export function servicePlaceOf(state: ServiceFields): ServicePlace | null {
  const place = state.mode === "songs" || !state.liveLineupId || !state.liveEntryId
    ? state.pausedService
    : { lineupId: state.liveLineupId, entryId: state.liveEntryId };
  const lineup = place && state.lineups.find((candidate) => candidate.id === place.lineupId);
  return lineup?.entries.some((entry) => entry.id === place?.entryId) ? place : null;
}

// The place to carry on from once this sermon ends; a sermon that was next in the lineup counts as that entry.
function pausedPlaceFor(state: LumenState, sermonId: string): ServicePlace | null {
  const place = isPresentingState(state) ? servicePlaceOf(state) : null;
  if (!place) return null;
  const entries = state.lineups.find((lineup) => lineup.id === place.lineupId)?.entries ?? [];
  const placeIndex = entries.findIndex((entry) => entry.id === place.entryId);
  const next = entries.slice(placeIndex + 1).find((entry) => !isLineupHeading(entry));
  return next?.songId === sermonId ? { ...place, entryId: next.id } : place;
}

// Takes the sermon off and waits, with no words, before the lineup's next item; after the last one, at the end of the set.
export function endSermonPatch(state: LumenState, sectionCountOf: (songId: string) => number): Partial<LumenState> {
  const place = sermonOnScreen(state) ? servicePlaceOf(state) : null;
  const lineup = place && state.lineups.find((candidate) => candidate.id === place.lineupId);
  const entry = lineup?.entries.find((candidate) => candidate.id === place?.entryId);
  if (!lineup || !entry) return {};
  const next = resolveAdjacentSetSong(lineup.entries, entry.id, entry.songId, 1, sectionCountOf);
  const target: ViewTarget = {
    kind: "song", songId: next?.songId ?? entry.songId, lineupId: lineup.id, entryId: next?.entryId ?? entry.id,
  };
  const live = goLivePatch(state, target, next ? PAST_START_INDEX : sectionCountOf(entry.songId));
  // The song editor keeps its tab, so unsaved work isn't left behind.
  if (state.songEditorOpen) return live;
  const views = { ...live.views };
  delete views.lineups;
  return {
    ...live, views, sidebarTab: "lineups", viewingLineupId: lineup.id, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false,
  };
}

// Puts an item on screen at a slide; previews of it, in any tab, give way to the live slides.
export function goLivePatch(state: LumenState, target: ViewTarget, slideIndex: number): Partial<LumenState> {
  const views = Object.fromEntries(Object.entries(state.views).filter(([, view]) => view && !sameTarget(view, target)));
  const reveal = { key: "", step: 0 };
  if (target.kind === "bible") {
    return { views, mode: "bible", book: target.book, chapter: target.chapter, idx: slideIndex, reveal };
  }
  const lineup = target.lineupId ? state.lineups.find((candidate) => candidate.id === target.lineupId) : undefined;
  if (lineup && target.entryId) {
    return {
      views, mode: "lineups", songId: target.songId, liveEntryId: target.entryId, liveLineupId: lineup.id, idx: slideIndex, reveal,
      activeLineupId: lineup.id, setEntries: lineup.entries, setName: lineup.name, pausedService: null,
    };
  }
  if (isSermonSongId(target.songId)) {
    // A sermon already on screen from the lineup only changes slide, so the lineup keeps running.
    if (isPresentingState(state) && state.mode === "lineups" && state.songId === target.songId) return { views, idx: slideIndex, reveal };
    return {
      views, mode: "songs", songId: target.songId, pausedService: pausedPlaceFor(state, target.songId),
      liveEntryId: null, liveLineupId: null, idx: slideIndex, reveal,
    };
  }
  return { views, mode: "songs", songId: target.songId, liveEntryId: null, liveLineupId: null, idx: slideIndex, reveal };
}
