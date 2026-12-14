"use client";

import { useEffect, useRef, useState } from "react";
import {
  stepSurface, tourStepsFor, type TourContext, type TourStep, type TourSurface,
} from "./tourSteps";
import { songEditorHasUnsavedChanges } from "../songWorkspace/songEditorLeave";
import type { UseLumen } from "../useLumen";

// Resolves the active tour's steps, auto-starts tours, and advances/finishes them.
export function useTourStepNavigation(lumen: UseLumen) {
  const { state, patch, prefsLoaded } = lumen;
  const startedModesRef = useRef<Set<string>>(new Set());
  // The dialog the tour opened itself, so leaving the tour can close it again.
  const openedSurfaceRef = useRef<TourSurface | null>(null);

  const tourContext: TourContext = {
    hasBibleTranslations: state.downloadedTranslations.length > 0,
    hasMultipleBibleTranslations: state.downloadedTranslations.length >= 2,
  };

  // Tour steps resolved once when the tour starts, not on every render.
  const [activeSteps, setActiveSteps] = useState<TourStep[] | null>(null);
  useEffect(() => {
    // Sets tour steps when a tour begins.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveSteps(state.tourMode ? tourStepsFor(state.tourMode, tourContext) : null);
    // tourContext intentionally excluded — steps are fixed once the tour starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.tourMode]);

  // Auto-starts the tour the first time a mode is entered; the Sermons tab has no tour.
  useEffect(() => {
    if (!prefsLoaded || state.tourMode || state.sidebarTab === "sermons") return;
    if (state.tourSeen[state.sidebarTab] || startedModesRef.current.has(state.sidebarTab)) return;
    startedModesRef.current.add(state.sidebarTab);
    patch({ tourMode: state.sidebarTab, tourStep: 0 });
  }, [prefsLoaded, state.sidebarTab, state.tourSeen, state.tourMode, patch]);

  // Which dialog/surface is currently on screen.
  const currentSurface: TourSurface =
    state.lineupModalOpen && !state.editingLineupId ? "lineupModal"
      : state.bibleTranslationsPanelOpen ? "bibleTranslations"
        : state.songEditorOpen ? "songEditor"
          : "page";

  const steps = activeSteps;
  const step = steps ? steps[state.tourStep] : null;

  // Jumps to the next step matching the currently visible surface.
  useEffect(() => {
    if (!steps || !step || stepSurface(step) === currentSurface) return;
    const nextHere = steps.findIndex(
      (candidate, index) => index > state.tourStep && stepSurface(candidate) === currentSurface
    );
    // No matching later step: stay on the current step, hidden.
    if (nextHere === -1) return;
    patch({ tourStep: nextHere });
  }, [steps, step, currentSurface, state.tourStep, patch]);

  const isLastStep = steps ? state.tourStep === steps.length - 1 : false;

  // Open/close patches for each surface, keyed by tour surface.
  const surfacePatch: Record<TourSurface, { open: Partial<typeof state>; close: Partial<typeof state> }> = {
    page: { open: {}, close: {} },
    lineupModal: {
      open: { lineupModalOpen: true, editingLineupId: null },
      close: { lineupModalOpen: false, editingLineupId: null },
    },
    bibleTranslations: {
      open: { bibleTranslationsPanelOpen: true },
      close: { bibleTranslationsPanelOpen: false },
    },
    songEditor: {
      open: { songEditorOpen: true, songEditorMode: "create", songEditorTab: "lyrics" },
      close: { songEditorOpen: false },
    },
  };

  // Ends the tour, marks the mode as seen and closes the dialog the tour opened, unless it holds unsaved work.
  const finish = () => {
    const finishedMode = state.tourMode;
    if (!finishedMode) return;
    const opened = openedSurfaceRef.current;
    openedSurfaceRef.current = null;
    const closeOpened = opened !== null && opened === currentSurface && !(opened === "songEditor" && songEditorHasUnsavedChanges());
    patch((previousState) => ({
      ...(closeOpened ? surfacePatch[opened].close : {}),
      tourMode: null, tourStep: 0,
      tourSeen: { ...previousState.tourSeen, [finishedMode]: true },
    }));
  };

  // Escape leaves the tour before it does anything else, except ending a show.
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });
  const escapeEndsTour = !!state.tourMode && !state.presenting && state.presentCountdown === null && !state.confirmDialog;
  useEffect(() => {
    if (!escapeEndsTour) return;
    const onKey = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key !== "Escape") return;
      keyboardEvent.stopPropagation();
      finishRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [escapeEndsTour]);

  const next = () => {
    if (!steps || !step) return;
    if (isLastStep) { finish(); return; }
    const fromSurface = stepSurface(step);
    const toSurface = stepSurface(steps[state.tourStep + 1]);
    if (fromSurface !== toSurface) openedSurfaceRef.current = toSurface === "page" ? null : toSurface;
    patch((previousState) => ({
      ...(fromSurface === toSurface ? {} : { ...surfacePatch[fromSurface].close, ...surfacePatch[toSurface].open }),
      tourStep: previousState.tourStep + 1,
    }));
  };

  return { steps, step, currentSurface, isLastStep, finish, next };
}
