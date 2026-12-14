import { useEffect, useRef, useSyncExternalStore } from "react";

// What Present and F5 start while an editor is open: that editor's sermon or song from its first slide, not what's live.
export type PresentTarget = { title: string; present: () => void };

let target: PresentTarget | null = null;
const listeners = new Set<() => void>();

function setTarget(next: PresentTarget | null) {
  target = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function currentPresentTarget(): PresentTarget | null {
  return target;
}

export function usePresentTarget(): PresentTarget | null {
  return useSyncExternalStore(subscribe, currentPresentTarget, () => null);
}

// Makes the open editor what Present starts, for as long as it's shown.
export function useRegisterPresentTarget(title: string, present: () => void) {
  const presentRef = useRef(present);
  useEffect(() => {
    presentRef.current = present;
  });
  useEffect(() => {
    const registered = { title, present: () => presentRef.current() };
    setTarget(registered);
    return () => { if (target === registered) setTarget(null); };
  }, [title]);
}
