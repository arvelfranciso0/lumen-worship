"use client";

import { useMemo } from "react";
import type { Lineup } from "../data";
import type { UseLumen } from "../useLumen";
import { draftHasChanges, type DraftSnapshot, type LineupDraft } from "./lineupEdits";

const UNDO_LIMIT = 100;

// The lineup builder's draft of one lineup: edits stay in it until Save, Discard drops them, and it has its own Undo.
export function useLineupDraft(lumen: UseLumen, saved: Lineup) {
  const { state, patch, saveLineupDraft } = lumen;
  const draft = state.lineupDraft?.lineup.id === saved.id ? state.lineupDraft : null;
  const changed = useMemo(() => draftHasChanges(draft, state.lineups), [draft, state.lineups]);

  // Applies a change to the draft (starting one from the saved lineup), remembering the step before for Undo.
  const changeSnapshot = (change: (snapshot: DraftSnapshot) => DraftSnapshot) => patch((previousState) => {
    const savedNow = previousState.lineups.find((lineup) => lineup.id === saved.id);
    if (!savedNow) return {};
    const current: LineupDraft = previousState.lineupDraft?.lineup.id === saved.id
      ? previousState.lineupDraft
      : { lineup: savedNow, looks: {}, past: [], future: [] };
    const next = change({ lineup: current.lineup, looks: current.looks });
    if (next.lineup === current.lineup && next.looks === current.looks) return {};
    return {
      lineupDraft: { ...next, past: [...current.past.slice(-UNDO_LIMIT), { lineup: current.lineup, looks: current.looks }], future: [] },
    };
  });
  const edit = (change: (lineup: Lineup) => Lineup) => changeSnapshot((snapshot) => {
    const lineup = change(snapshot.lineup);
    return lineup === snapshot.lineup ? snapshot : { ...snapshot, lineup };
  });

  const step = (direction: "undo" | "redo") => patch((previousState) => {
    const current = previousState.lineupDraft;
    if (!current || current.lineup.id !== saved.id) return {};
    const restored = (direction === "undo" ? current.past : current.future).at(-1);
    if (!restored) return {};
    const here = { lineup: current.lineup, looks: current.looks };
    return {
      lineupDraft: direction === "undo"
        ? { ...restored, past: current.past.slice(0, -1), future: [...current.future, here] }
        : { ...restored, past: [...current.past, here], future: current.future.slice(0, -1) },
    };
  });

  return {
    lineup: draft?.lineup ?? saved,
    changed,
    edit, changeSnapshot,
    undo: () => step("undo"), redo: () => step("redo"),
    canUndo: !!draft && draft.past.length > 0, canRedo: !!draft && draft.future.length > 0,
    save: () => saveLineupDraft(saved.id),
    discard: () => patch({ lineupDraft: null }),
  };
}

export type LineupDraftControls = ReturnType<typeof useLineupDraft>;
