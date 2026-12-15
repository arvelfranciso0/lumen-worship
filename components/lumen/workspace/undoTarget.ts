import { useEffect, useRef, useSyncExternalStore } from "react";

// What the header's Undo and Redo (and Ctrl+Z) act on while an editor is open: its unsaved edits, not the app's history.
export type UndoTarget = { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };

let target: UndoTarget | null = null;
const listeners = new Set<() => void>();

function setTarget(next: UndoTarget | null) {
  target = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function currentUndoTarget(): UndoTarget | null {
  return target;
}

export function useUndoTarget(): UndoTarget | null {
  return useSyncExternalStore(subscribe, currentUndoTarget, () => null);
}

// Makes the open editor what Undo and Redo act on, for as long as it's shown.
export function useRegisterUndoTarget({ undo, redo, canUndo, canRedo }: UndoTarget) {
  const actionsRef = useRef({ undo, redo });
  useEffect(() => {
    actionsRef.current = { undo, redo };
  });
  useEffect(() => {
    const registered: UndoTarget = {
      undo: () => actionsRef.current.undo(), redo: () => actionsRef.current.redo(), canUndo, canRedo,
    };
    setTarget(registered);
    return () => { if (target === registered) setTarget(null); };
  }, [canUndo, canRedo]);
}
