// Preview versus live: what a sidebar tab is looking at, and what putting it on screen changes.

import type { LumenState, SidebarTab, ViewTarget } from "../lumenState";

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
      activeLineupId: lineup.id, setEntries: lineup.entries, setName: lineup.name,
    };
  }
  return { views, mode: "songs", songId: target.songId, liveEntryId: null, liveLineupId: null, idx: slideIndex, reveal };
}
