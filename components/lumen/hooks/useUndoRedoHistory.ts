"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type PatchFn<TState> = (next: Partial<TState> | ((previousState: TState) => Partial<TState>)) => void;

function pickTrackedKeys<TState extends Record<string, unknown>>(
  source: TState, keys: (keyof TState)[]
): Partial<TState> {
  const result: Partial<TState> = {};
  for (const key of keys) result[key] = source[key];
  return result;
}

// Changes to the same keys closer together than this are one undo step, like a color dragged in the picker.
const MERGE_WITHIN_MS = 800;
// The longest run of changes merged into one step.
const LONGEST_MERGE_MS = 5000;

// Generic undo/redo stack over a subset of a state object's keys.
export function useUndoRedoHistory<TState extends Record<string, unknown>>(
  state: TState, patch: PatchFn<TState>, trackedKeys: (keyof TState)[], stackCap: number,
  // Saves what an undo or redo is about to change.
  onReplay?: (stateBefore: TState, replayed: Partial<TState>) => void,
) {
  const previousStateForHistoryRef = useRef(state);
  const [undoStack, setUndoStack] = useState<Partial<TState>[]>([]);
  const [redoStack, setRedoStack] = useState<Partial<TState>[]>([]);
  const isUndoRedoApplyingRef = useRef(false);
  // The keys of the last captured change, when it happened and when its run of changes began.
  const lastChangeRef = useRef<{ keys: string; at: number; startedAt: number } | null>(null);

  useEffect(() => {
    const previousState = previousStateForHistoryRef.current;
    previousStateForHistoryRef.current = state;
    if (isUndoRedoApplyingRef.current) { isUndoRedoApplyingRef.current = false; lastChangeRef.current = null; return; }
    const touchedKeys = trackedKeys.filter((key) => state[key] !== previousState[key]);
    if (touchedKeys.length === 0) return;
    const keys = touchedKeys.join("|");
    const now = Date.now();
    const last = lastChangeRef.current;
    const continuesLast = !!last && last.keys === keys && now - last.at < MERGE_WITHIN_MS && now - last.startedAt < LONGEST_MERGE_MS;
    lastChangeRef.current = { keys, at: now, startedAt: continuesLast ? last.startedAt : now };
    if (continuesLast) return;
    setUndoStack((stack) => [...stack, pickTrackedKeys(previousState, touchedKeys)].slice(-stackCap));
    setRedoStack([]);
  }, [state, trackedKeys, stackCap]);

  const undo = useCallback(() => {
    const snapshot = undoStack[undoStack.length - 1];
    if (!snapshot) return;
    isUndoRedoApplyingRef.current = true;
    setRedoStack((stack) => [...stack, pickTrackedKeys(state, Object.keys(snapshot) as (keyof TState)[])]);
    setUndoStack((stack) => stack.slice(0, -1));
    patch(snapshot);
    onReplay?.(state, snapshot);
  }, [undoStack, state, patch, onReplay]);

  const redo = useCallback(() => {
    const snapshot = redoStack[redoStack.length - 1];
    if (!snapshot) return;
    isUndoRedoApplyingRef.current = true;
    setUndoStack((stack) => [...stack, pickTrackedKeys(state, Object.keys(snapshot) as (keyof TState)[])]);
    setRedoStack((stack) => stack.slice(0, -1));
    patch(snapshot);
    onReplay?.(state, snapshot);
  }, [redoStack, state, patch, onReplay]);

  // Marks the next state change as hydration/replay, so it isn't itself captured for undo.
  const markAsHydration = useCallback(() => {
    isUndoRedoApplyingRef.current = true;
  }, []);

  // Every earlier or undone state still reachable by undo or redo.
  const snapshots = useMemo(() => [...undoStack, ...redoStack], [undoStack, redoStack]);

  return { undo, redo, canUndo: undoStack.length > 0, canRedo: redoStack.length > 0, markAsHydration, snapshots };
}
