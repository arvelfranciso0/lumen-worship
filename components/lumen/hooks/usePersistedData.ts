"use client";

import { migrateStageScreens } from "../stage/stageLayout";
import { cleanBibleDesign } from "../bible/bibleDesign";
import { useEffect, useRef, useState } from "react";
import { getRepository } from "@/lib/repository";
import { normalizeBibleLanguage } from "../../../electron/bibleXml.js";
import { DEFAULT_LAYOUT_SIZES } from "../data";
import { generateVideoPoster } from "../media/backgroundMedia";
import { withNewRemotePermissions } from "../electron-bridges/electronRemote";
import { resolveTourSeenOnHydrate, type LumenState } from "../lumenState";
import { migrateOutputDisplayId } from "../screens/presentPlan";
import { unusedSlideDesignIds } from "../sermons/slideMedia";
import { speedPctToDurationMs } from "./useSlideTransition";
import type { PatchFn } from "./useUndoRedoHistory";

// Loads persisted data on mount and keeps it saved back on every relevant state change.
export function usePersistedData(state: LumenState, patch: PatchFn<LumenState>, markAsHydration: () => void) {
  // Gates WelcomeModal until loadAll() resolves.
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  // The preference save still waiting on its delay, so closing the window can run it at once.
  const pendingPrefsSaveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const saveNow = () => pendingPrefsSaveRef.current?.();
    window.addEventListener("beforeunload", saveNow);
    return () => window.removeEventListener("beforeunload", saveNow);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getRepository().loadAll().then((data) => {
      if (cancelled) return;
      // Reverses to most-recently-added-first order and re-normalizes each entry's language.
      const downloadedTranslations = [...data.downloadedBibleTranslations].reverse().map((entry) => ({
        ...entry,
        language: normalizeBibleLanguage(entry.language, entry.name),
      }));
      // Deletes slide designs left behind by removed slides; undo history doesn't survive a restart, so nothing can bring them back.
      const unusedDesignIds = new Set(unusedSlideDesignIds({
        customBackgrounds: data.customBackgrounds, sermons: data.sermons ?? [], customSongs: data.customSongs,
        songOverrides: data.songOverrides, lineupSongLooks: data.prefs.lineupSongLooks ?? {}, look: data.prefs.look,
      }));
      for (const backgroundId of unusedDesignIds) {
        Promise.resolve(getRepository().deleteBackground(backgroundId)).catch((error) => console.error("Failed to delete unused slide design:", error));
      }
      const customBackgrounds = data.customBackgrounds.filter((background) => !unusedDesignIds.has(background.id));
      // Marks this as hydration, not a user edit, so it isn't captured for undo.
      markAsHydration();
      patch({
        customSongs: [...data.customSongs].reverse(),
        lineups: [...data.lineups].reverse(),
        sermons: data.sermons ?? [],
        customBackgrounds: [...customBackgrounds].reverse(),
        downloadedTranslations,
        songOverrides: data.songOverrides,
        songMetaOverrides: data.songMetaOverrides,
        ...data.prefs,
        ...(data.prefs.stageScreens ? { stageScreens: migrateStageScreens(data.prefs.stageScreens) } : {}),
        ...(data.prefs.bibleDesign ? { bibleDesign: cleanBibleDesign(data.prefs.bibleDesign) } : {}),
        // Fills in layout sizes added after these prefs were saved.
        ...(data.prefs.layoutSizes ? { layoutSizes: { ...DEFAULT_LAYOUT_SIZES, ...data.prefs.layoutSizes } } : {}),
        ...(data.prefs.remotePermissions && !data.prefs.remotePermissionsVersion
          ? { remotePermissions: withNewRemotePermissions(data.prefs.remotePermissions) }
          : {}),
        // Forces outputEnabled off on every launch.
        outputEnabled: false,
        // Reads the older single-monitor setting as a list.
        ...(data.prefs.outputDisplayIds === undefined ? { outputDisplayIds: migrateOutputDisplayId(data.prefs.outputDisplayId) } : {}),
        // Migrates the legacy hasSeenOnboarding flag into per-mode tourSeen, once.
        ...(data.prefs.tourSeen ? {} : { tourSeen: resolveTourSeenOnHydrate(data.prefs.hasSeenOnboarding ?? false) }),
        // Converts a legacy percentage-based transition speed into a duration.
        ...(data.prefs.transitionDurationMs === undefined && data.prefs.transitionSpeedPct !== undefined
          ? { transitionDurationMs: speedPctToDurationMs(data.prefs.transitionSpeedPct) }
          : {}),
        // Lands on the most recently imported translation at Genesis 1.
        ...(downloadedTranslations.length > 0
          ? { trans: downloadedTranslations[0].code, book: "Genesis", chapter: 1, idx: 0 }
          : {}),
      });
      setPrefsLoaded(true);
      customBackgrounds
        .filter((background) => background.mediaType === "video")
        .forEach((background) => {
          generateVideoPoster(background.url).then((posterUrl) => {
            if (cancelled) return;
            patch((previousState) => ({
              customBackgrounds: previousState.customBackgrounds.map((entry) =>
                entry.id === background.id ? { ...entry, posterUrl } : entry
              ),
            }));
          }).catch((error) => {
            // Logs poster generation failures.
            console.error("Failed to generate poster for background " + background.id + ":", error);
          });
        });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [patch, markAsHydration]);

  useEffect(() => {
    // Waits for loadAll() to finish before persisting, so it never clobbers saved prefs with defaults.
    if (!prefsLoaded) return;
    const savePrefs = () => {
      pendingPrefsSaveRef.current = null;
      getRepository().setPrefs({
        favs: state.favs, look: state.look, bibleLookId: state.bibleLookId, bibleDesign: state.bibleDesign, scale: state.scale, theme: state.theme,
        font: state.font, setEntries: state.setEntries, setName: state.setName,
        layoutSizes: state.layoutSizes, layoutVisibility: state.layoutVisibility, lyricStyle: state.lyricStyle,
        // outputEnabled is not persisted; only the chosen monitors are saved.
        bibleHighlights: state.bibleHighlights, outputDisplayIds: state.outputDisplayIds, audienceLayers: state.audienceLayers, audienceName: state.audienceName,
        autoUpdateEnabled: state.autoUpdateEnabled, betaUpdatesEnabled: state.betaUpdatesEnabled, hasSeenOnboarding: state.hasSeenOnboarding,
        remotePermissions: state.remotePermissions, remotePermissionsVersion: 2,
        performanceMode: state.performanceMode, showChords: state.showChords, stageScreens: state.stageScreens, uiScale: state.uiScale, transitionType: state.transitionType,
        transitionDurationMs: state.transitionDurationMs,
        operatorNotes: state.operatorNotes, tourSeen: state.tourSeen,
        deletedLookIds: state.deletedLookIds, backgroundFraming: state.backgroundFraming, backgroundDim: state.backgroundDim,
        lineupSongLooks: state.lineupSongLooks,
      });
    };
    pendingPrefsSaveRef.current = savePrefs;
    const persistTimeout = setTimeout(savePrefs, 400);
    return () => clearTimeout(persistTimeout);
  }, [
    prefsLoaded, patch,
    state.favs, state.look, state.bibleLookId, state.bibleDesign, state.scale, state.theme, state.font, state.setEntries, state.setName,
    state.layoutSizes, state.layoutVisibility, state.lyricStyle, state.bibleHighlights,
    state.outputDisplayIds, state.audienceLayers, state.audienceName, state.autoUpdateEnabled, state.betaUpdatesEnabled, state.hasSeenOnboarding, state.remotePermissions,
    state.performanceMode, state.showChords, state.stageScreens, state.uiScale, state.transitionType, state.transitionDurationMs,
    state.operatorNotes, state.tourSeen, state.deletedLookIds, state.backgroundFraming, state.backgroundDim, state.lineupSongLooks,
  ]);

  return { prefsLoaded };
}
