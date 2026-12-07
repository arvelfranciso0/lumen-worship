"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StageScreen } from "../stage/stageLayout";
import type { LumenState } from "../lumenState";
import type { PatchFn } from "./useUndoRedoHistory";

type Design = Pick<StageScreen, "name" | "background" | "elements">;
type Stacks = { undo: Design[]; redo: Design[] };
type InputSource = { id: string; kind: "pointer" | "keys" };

const STACK_CAP = 50;
// Keyboard edits (typing a name, arrow nudges) this close together become one undo step.
const KEY_MERGE_MS = 1000;

const designOf = (screen: StageScreen): Design => ({ name: screen.name, background: screen.background, elements: screen.elements });

const sameDesign = (first: StageScreen, second: StageScreen) =>
  first.name === second.name && first.background === second.background && first.elements === second.elements;

// Per-screen undo/redo for stage screen layouts; one drag, slider move or burst of keys is one step.
export function useStageLayoutHistory(stageScreens: StageScreen[], patch: PatchFn<LumenState>, activeScreenId: string | null) {
  const [histories, setHistories] = useState<Record<string, Stacks>>({});
  const previousScreensRef = useRef(stageScreens);
  const applyingRef = useRef(false);
  const inputRef = useRef<InputSource>({ id: "", kind: "keys" });
  const lastChangeRef = useRef<{ screenId: string; inputId: string; at: number } | null>(null);

  useEffect(() => {
    let pointerCount = 0;
    const onPointerDown = () => { inputRef.current = { id: "pointer-" + ++pointerCount, kind: "pointer" }; };
    const onKeyDown = () => { inputRef.current = { id: "keys", kind: "keys" }; };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  useEffect(() => {
    const previousScreens = previousScreensRef.current;
    previousScreensRef.current = stageScreens;
    if (applyingRef.current) {
      applyingRef.current = false;
      return;
    }
    for (const screen of stageScreens) {
      const before = previousScreens.find((candidate) => candidate.id === screen.id);
      if (!before || sameDesign(before, screen)) continue;
      const now = Date.now();
      const input = inputRef.current;
      const last = lastChangeRef.current;
      const sameGesture = !!last && last.screenId === screen.id && last.inputId === input.id
        && (input.kind === "pointer" || now - last.at < KEY_MERGE_MS);
      lastChangeRef.current = { screenId: screen.id, inputId: input.id, at: now };
      if (sameGesture) continue;
      setHistories((current) => ({
        ...current,
        [screen.id]: { undo: [...(current[screen.id]?.undo ?? []), designOf(before)].slice(-STACK_CAP), redo: [] },
      }));
    }
  }, [stageScreens]);

  const applyDesign = useCallback((screenId: string, design: Design) => {
    applyingRef.current = true;
    lastChangeRef.current = null;
    patch((previousState) => ({
      stageScreens: previousState.stageScreens.map((screen) => (screen.id === screenId ? { ...screen, ...design } : screen)),
    }));
  }, [patch]);

  const step = useCallback((direction: "undo" | "redo") => {
    const screen = stageScreens.find((candidate) => candidate.id === activeScreenId);
    const stacks = screen ? histories[screen.id] : undefined;
    if (!screen || !stacks) return;
    const from = direction === "undo" ? stacks.undo : stacks.redo;
    const target = from[from.length - 1];
    if (!target) return;
    const to = direction === "undo" ? stacks.redo : stacks.undo;
    const nextFrom = from.slice(0, -1);
    const nextTo = [...to, designOf(screen)];
    setHistories((current) => ({
      ...current,
      [screen.id]: direction === "undo" ? { undo: nextFrom, redo: nextTo } : { undo: nextTo, redo: nextFrom },
    }));
    applyDesign(screen.id, target);
  }, [stageScreens, activeScreenId, histories, applyDesign]);

  const activeStacks = activeScreenId ? histories[activeScreenId] : undefined;
  return {
    undo: useCallback(() => step("undo"), [step]),
    redo: useCallback(() => step("redo"), [step]),
    canUndo: (activeStacks?.undo.length ?? 0) > 0,
    canRedo: (activeStacks?.redo.length ?? 0) > 0,
  };
}
