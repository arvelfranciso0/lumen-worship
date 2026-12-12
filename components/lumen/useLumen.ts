"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  bibleHighlightKey, bookAbbreviation, LOOKS, LYRIC_FONTS, SONGS, type LyricFontId, type Song,
} from "./data";
import { getRepository } from "@/lib/repository";
import { saveReplayedContent } from "@/lib/repository/saveReplayedContent";
import { lineupItemSong } from "./song/lineupItems";
import { BLANK_LOOK } from "./sampleLooks";
import {
  findSetEntryIndex, formatVerseLabel, PAST_START_INDEX, resolveAdjacentSetSong, resolveDeckStep, resolveNextVerse,
  resolvePreviousVerse, type SetSongPosition, type VersePosition,
} from "./song/navigation";
import { getElectronDisplay, type OutputState } from "./electron-bridges/electronDisplay";
import { fitForLines } from "./presentation/stage";
import { chipBase, pill, toolBtn } from "./styles/lumenStyles";
import {
  BLANK_SLIDE, HISTORY_TRACKED_KEYS, INITIAL_STATE, UNDO_STACK_CAP, type ConfirmDialogState, type LineupScope, type LumenState, type Slide,
} from "./lumenState";
import { normalizeSearchText, songSearchTextOf } from "./search/songSearch";
import { useUndoRedoHistory } from "./hooks/useUndoRedoHistory";
import { useStageLayoutHistory } from "./hooks/useStageLayoutHistory";
import { usePresentStageScreens } from "./hooks/usePresentStageScreens";
import { usePersistedData } from "./hooks/usePersistedData";
import { useBibleCache } from "./hooks/useBibleCache";
import { useBiblePassage } from "./hooks/useBiblePassage";
import { useBibleImport } from "./hooks/useBibleImport";
import { useLayoutPanels } from "./hooks/useLayoutPanels";
import { useBackgroundLibrary } from "./hooks/useBackgroundLibrary";
import { useLineupActions } from "./hooks/useLineupActions";
import { useLineupTransfer } from "./hooks/useLineupTransfer";
import { useSongActions } from "./hooks/useSongActions";
import { useSlideEditing } from "./hooks/useSlideEditing";
import { useLiveHighlighting } from "./hooks/useLiveHighlighting";
import { useOutputWindow } from "./hooks/useOutputWindow";
import { usePresentationControl } from "./hooks/usePresentationControl";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useAppUpdater } from "./hooks/useAppUpdater";
import { useGpuCompat } from "./hooks/useGpuCompat";
import { useStageScreens } from "./hooks/useStageScreens";
import { useRemoteControl } from "./hooks/useRemoteControl";

export type { ConfirmDialogState, LineupScope } from "./lumenState";

const shortTransLabel = (code: string) => code.replace(/^(English|Cebuano)/, "") || code;

// Keeps undone and redone song and lineup changes after a restart.
const saveReplay = (stateBefore: LumenState, replayed: Partial<LumenState>) => {
  saveReplayedContent(getRepository(), stateBefore, replayed).catch((error) => console.error("Failed to save undo/redo:", error));
};

export type LumenProps = {
  accent?: string;
  theme?: "dark" | "light";
  lyricFont?: LyricFontId;
};

export function useLumen(props: LumenProps = {}) {
  const [state, setState] = useState(INITIAL_STATE);

  const patch = useCallback((next: Partial<typeof state> | ((previousState: typeof state) => Partial<typeof state>)) => {
    setState((previousState) => ({ ...previousState, ...(typeof next === "function" ? next(previousState) : next) }));
  }, []);

  // ---- Undo/redo (content edits only — see HISTORY_TRACKED_KEYS) ----
  const { undo, redo, canUndo, canRedo, markAsHydration } = useUndoRedoHistory(state, patch, HISTORY_TRACKED_KEYS, UNDO_STACK_CAP, saveReplay);

  const theme = state.theme || props.theme || "dark";
  const accent = props.accent || "#8b5cf6";

  const { prefsLoaded } = usePersistedData(state, patch, markAsHydration);

  const { bibleCache, bibleLoadFailed, cacheTranslation, clearLoadFailed, evictTranslation, refreshBibleCache } = useBibleCache(state.trans);

  const {
    bibleBooks, bibleLanguage, currentTransMeta, currentBook, passage, vnum, vlabel, compareTranslationBCode, compareTextAt,
  } = useBiblePassage(state, patch, bibleCache, bibleLoadFailed);

  const ref = state.book + " " + state.chapter;

  const { bibleImportError, importBibleTranslation, removeBibleTranslation, openBibleDownloadsPage } = useBibleImport(
    patch, state.trans, { cacheTranslation, clearLoadFailed, evictTranslation, refreshBibleCache }
  );

  // Applies songMetaOverrides on top of both custom and built-in songs.
  const allSongs = useMemo(
    () => [...state.customSongs, ...SONGS].map((baseSong) => {
      const metaOverride = state.songMetaOverrides[baseSong.id];
      return metaOverride ? { ...baseSong, ...metaOverride } : baseSong;
    }),
    [state.customSongs, state.songMetaOverrides]
  );

  // Every look, with its saved size and position on the screen.
  const allLooks = useMemo(
    () => [...state.customBackgrounds, ...LOOKS.filter((lookEntry) => !state.deletedLookIds.includes(lookEntry.id)), BLANK_LOOK]
      .map((lookEntry) => {
        const draft = state.backgroundFramingDraft;
        const framing = draft?.lookId === lookEntry.id ? draft.framing : state.backgroundFraming[lookEntry.id];
        const dim = state.backgroundDim[lookEntry.id];
        return framing || dim ? { ...lookEntry, ...(framing ? { framing } : {}), ...(dim ? { dim } : {}) } : lookEntry;
      }),
    [state.customBackgrounds, state.deletedLookIds, state.backgroundFraming, state.backgroundFramingDraft, state.backgroundDim]
  );

  // The lineup entry the live song came from; only set when it was picked from a lineup, never by browsing tabs.
  const lineupScope = useMemo<LineupScope | null>(() => {
    if (state.mode !== "lineups" || !state.liveLineupId) return null;
    const liveLineup = state.lineups.find((lineup) => lineup.id === state.liveLineupId);
    if (!liveLineup) return null;
    const entryIndex = findSetEntryIndex(liveLineup.entries, state.liveEntryId, state.songId);
    return entryIndex === -1 ? null : { lineupId: liveLineup.id, entryId: liveLineup.entries[entryIndex].id };
  }, [state.mode, state.liveLineupId, state.lineups, state.songId, state.liveEntryId]);

  // Lineup items (standby, scripture) presented as read-only songs, keyed by their synthetic songId.
  const itemSongsById = useMemo(() => {
    const itemSongs = new Map<string, Song>();
    for (const lineup of state.lineups) {
      for (const entry of lineup.entries) {
        if (entry.item) itemSongs.set(entry.songId, lineupItemSong({ ...entry, item: entry.item }));
      }
    }
    return itemSongs;
  }, [state.lineups]);

  // Looks up a library song or a lineup item by songId.
  const findSong = useCallback(
    (songId: string) => allSongs.find((candidate) => candidate.id === songId) ?? itemSongsById.get(songId),
    [allSongs, itemSongsById]
  );

  // The current song's own sections, without any lineup-scoped backgrounds; edits are always saved from these.
  const songBaseSections = useMemo(() => {
    const baseSong = findSong(state.songId) || allSongs[0];
    return state.songOverrides[baseSong.id] ?? baseSong.sections;
  }, [state.songId, state.songOverrides, findSong, allSongs]);

  const song = useMemo(() => {
    const baseSong = findSong(state.songId) || allSongs[0];
    const override = state.songOverrides[baseSong.id];
    const baseSections = override ?? baseSong.sections;
    if (!lineupScope) return override ? { ...baseSong, sections: baseSections } : baseSong;
    // Lineup-scoped backgrounds layer on top of, but never overwrite, songOverrides.
    const lineupLookIds = state.lineupSongLooks[lineupScope.lineupId]?.[lineupScope.entryId];
    const sections = baseSections.map((section, sectionIndex) => {
      const lineupLookId = lineupLookIds?.[sectionIndex];
      const lookId = lineupLookId != null ? lineupLookId : (section.lookId ?? allLooks[0]?.id);
      return { ...section, lookId };
    });
    return { ...baseSong, sections };
  }, [state.songId, state.songOverrides, findSong, allSongs, lineupScope, state.lineupSongLooks, allLooks]);
  const look = useMemo(() => allLooks.find((lookEntry) => lookEntry.id === state.look) || allLooks[0] || LOOKS[0], [allLooks, state.look]);

  const {
    createLineup, updateLineup, deleteLineup, reorderLineupSongs, addSongToLineup, addLineupItem, updateLineupItem,
    removeSongFromLineup, renameLineup, addStandbySlide, removeStandbySlide, renameStandbySlide,
  } = useLineupActions(patch);

  const { lineupLibrary, collectForExport, exportLineups, openLineupImport, importLineups } = useLineupTransfer(
    state, patch, allSongs, allLooks, look
  );

  const { adjustLayoutSize, toggleLayoutPanel, resetLayout } = useLayoutPanels(patch);

  const { addBackground, deleteBackground, setBackgroundFraming, previewBackgroundFraming, setBackgroundDim } = useBackgroundLibrary(patch);

  const { addSong, toggleFavorite, deleteSong, setSongMetaOverride, duplicateSongAsReprise } = useSongActions(patch, allSongs, state.songOverrides);

  const {
    saveLyrics, saveEditedLyrics, duplicateSlide, mergeSlideWithNext, splitSlide, reorderSlides, setSlideLook,
    applySlideLookToLabel, applyLookToAllSlides, setSlideNote,
  } = useSlideEditing(song, songBaseSections, patch, lineupScope);

  const askConfirm = useCallback((options: ConfirmDialogState) => {
    patch({ confirmDialog: options });
  }, [patch]);

  const closeConfirm = useCallback(() => {
    patch({ confirmDialog: null });
  }, [patch]);

  const slides = useMemo<Slide[]>(() => {
    if (state.mode === "bible") {
      return passage.map((verseText, verseIndex) => {
        const key = bibleHighlightKey(state.trans, state.book, state.chapter, vnum(verseIndex));
        const verseLabel = String(vlabel(verseIndex));
        // Compact reference caption ("PSA 23:2 KJV").
        const reference = bookAbbreviation(state.book, bibleLanguage) + " " + state.chapter + ":" + verseLabel + " ";
        const compareText = compareTextAt(state.book, state.chapter, verseIndex);
        if (compareText && compareTranslationBCode) {
          return {
            label: "v" + verseLabel, lines: [verseText, compareText],
            // The compared translation has no highlight store; highlights are keyed by the primary reference.
            lineHighlights: [state.bibleHighlights[key] ?? [], []],
            slideNumber: verseIndex + 1,
            caption: reference + shortTransLabel(state.trans) + " - " + shortTransLabel(compareTranslationBCode),
            compare: { verseNumber: verseLabel },
          };
        }
        return {
          label: "v" + verseLabel, lines: [verseText], lineHighlights: [state.bibleHighlights[key] ?? []],
          slideNumber: verseIndex + 1,
          caption: reference + shortTransLabel(state.trans),
        };
      });
    }
    return song.sections.map((section, sectionIndex) => ({
      label: section.label, lines: section.lines, lineHighlights: section.lineHighlights,
      slideNumber: sectionIndex + 1, caption: "", lookId: section.lookId, note: section.note, lineChords: section.lineChords,
    }));
  }, [
    state.mode, passage, vnum, vlabel, state.trans, state.book, state.chapter, state.bibleHighlights,
    song, bibleLanguage, compareTextAt, compareTranslationBCode,
  ]);

  // Effective slide count for a song, override included.
  const sectionCountOf = useCallback((songId: string) => {
    const override = state.songOverrides[songId];
    if (override) return override.length;
    return findSong(songId)?.sections.length ?? 0;
  }, [state.songOverrides, findSong]);

  // Steps one slide/verse in either direction, crossing chapter/book/set boundaries where applicable.
  const go = useCallback((direction: number) => {
    if (direction === 0) return;
    setState((previousState) => {
      const count = previousState.mode === "bible" ? passage.length : song.sections.length;
      const currentIndex = Math.min(Math.max(previousState.idx, PAST_START_INDEX), count);
      const step = resolveDeckStep(currentIndex, count, direction);

      if (step.kind === "hold") return previousState;
      // Does not touch black/blank; those are only toggled by their own button.
      if (step.kind === "index") return { ...previousState, idx: step.idx };

      if (previousState.mode === "bible") {
        const position = direction > 0
          ? resolveNextVerse(bibleBooks, previousState.book, previousState.chapter, currentIndex)
          : resolvePreviousVerse(bibleBooks, previousState.book, previousState.chapter, currentIndex);
        if (position) {
          return { ...previousState, book: position.book, chapter: position.chapter, idx: position.verseIndex };
        }
      } else if (previousState.mode === "lineups") {
        const neighbour = resolveAdjacentSetSong(
          previousState.setEntries, previousState.liveEntryId, previousState.songId, direction, sectionCountOf
        );
        if (neighbour) {
          return {
            ...previousState, songId: neighbour.songId, liveEntryId: neighbour.entryId,
            liveLineupId: previousState.activeLineupId, idx: neighbour.idx,
          };
        }
      }

      // Nothing to cross into: land on the blank end-of-the-line position.
      return { ...previousState, idx: step.overflowIndex };
    });
  }, [passage.length, song.sections.length, bibleBooks, sectionCountOf]);

  const lyricFamily = (LYRIC_FONTS.find((font) => font.id === (state.font || props.lyricFont)) ?? LYRIC_FONTS[0]).className;

  const bible = state.mode === "bible";

  // The deck has a blank overflow position before the first and after the last slide.
  const slideCount = slides.length;
  const idx = Math.min(Math.max(state.idx, PAST_START_INDEX), slideCount);
  const atStartOverflow = idx <= PAST_START_INDEX;
  const atEndOverflow = idx >= slideCount;
  const cur = slides[idx] ?? BLANK_SLIDE;

  // Audience-facing Bible Compare projection: both translations stacked with a shared caption.
  const liveCompare = useMemo(() => {
    if (!cur.compare) return null;
    // Suppress compare when the verse text is blank (undownloaded chapter).
    if (!cur.lines.some((line) => line.trim().length > 0)) return null;
    return { verseNumber: cur.compare.verseNumber, lines: cur.lines, caption: cur.caption };
  }, [cur]);

  // Builds a preview Slide for a verse position outside the current live one.
  const bibleSlideAt = useCallback((position: VersePosition | null): Slide | undefined => {
    if (!position) return undefined;
    const book = bibleBooks.find((entry) => entry.name === position.book);
    const chapter = book?.chapters.find((entry) => entry.number === position.chapter);
    const verse = chapter?.verses[position.verseIndex];
    if (!verse) return undefined;
    const label = formatVerseLabel(verse);
    const key = bibleHighlightKey(state.trans, position.book, position.chapter, verse.number);
    const reference = bookAbbreviation(position.book, bibleLanguage) + " " + position.chapter + ":" + label + " ";
    // Compare applies across boundaries too, so Next up matches what go() will show.
    const compareText = compareTextAt(position.book, position.chapter, position.verseIndex);
    if (compareText && compareTranslationBCode) {
      return {
        label: "v" + label, lines: [verse.text, compareText],
        lineHighlights: [state.bibleHighlights[key] ?? [], []],
        slideNumber: position.verseIndex + 1,
        caption: reference + shortTransLabel(state.trans) + " - " + shortTransLabel(compareTranslationBCode),
        compare: { verseNumber: String(label) },
      };
    }
    return {
      label: "v" + label, lines: [verse.text], lineHighlights: [state.bibleHighlights[key] ?? []],
      slideNumber: position.verseIndex + 1,
      caption: reference + shortTransLabel(state.trans),
    };
  }, [bibleBooks, state.trans, state.bibleHighlights, bibleLanguage, compareTextAt, compareTranslationBCode]);

  // Builds a preview Slide for a neighbouring song in the running set.
  const setSongSlideAt = useCallback((neighbour: SetSongPosition | null): Slide | undefined => {
    if (!neighbour) return undefined;
    const baseSong = findSong(neighbour.songId);
    if (!baseSong) return undefined;
    const sections = state.songOverrides[neighbour.songId] ?? baseSong.sections;
    const section = sections[neighbour.idx];
    if (!section) return undefined;
    // Uses activeLineupId, not lineupScope, since this only previews the running set's neighbour.
    const lineupLookId = state.activeLineupId
      ? state.lineupSongLooks[state.activeLineupId]?.[neighbour.entryId]?.[neighbour.idx]
      : undefined;
    const lookId = lineupLookId != null
      ? lineupLookId
      : section.lookId ?? (state.activeLineupId ? allLooks[0]?.id : undefined);
    return {
      label: section.label, lines: section.lines, lineHighlights: section.lineHighlights,
      slideNumber: neighbour.idx + 1, caption: "", lookId, note: section.note, lineChords: section.lineChords,
    };
  }, [findSong, state.songOverrides, state.activeLineupId, state.lineupSongLooks, allLooks]);

  // Previous/Next up previews mirror whatever go() would actually land on.
  const lineups = state.mode === "lineups";

  const nxt = useMemo(() => {
    if (atEndOverflow) return undefined;
    if (idx + 1 < slideCount) return slides[idx + 1];
    if (bible) return bibleSlideAt(resolveNextVerse(bibleBooks, state.book, state.chapter, idx));
    if (lineups) return setSongSlideAt(resolveAdjacentSetSong(state.setEntries, state.liveEntryId, song.id, 1, sectionCountOf));
    return undefined;
  }, [
    atEndOverflow, idx, slideCount, slides, bible, lineups, bibleBooks, state.book, state.chapter, state.setEntries,
    state.liveEntryId, song.id, sectionCountOf, bibleSlideAt, setSongSlideAt,
  ]);

  const prv = useMemo(() => {
    if (atStartOverflow) return undefined;
    if (idx - 1 >= 0) return slides[idx - 1];
    if (bible) return bibleSlideAt(resolvePreviousVerse(bibleBooks, state.book, state.chapter, idx));
    if (lineups) return setSongSlideAt(resolveAdjacentSetSong(state.setEntries, state.liveEntryId, song.id, -1, sectionCountOf));
    return undefined;
  }, [
    atStartOverflow, idx, slides, bible, lineups, bibleBooks, state.book, state.chapter, state.setEntries,
    state.liveEntryId, song.id, sectionCountOf, bibleSlideAt, setSongSlideAt,
  ]);

  const hidden = state.black || state.blank;

  // Next/Previous stay enabled through the blank overflow position; only disabled once already there.
  const canGoNext = !atEndOverflow;
  const canGoPrev = !atStartOverflow;

  // Labels shown on Previous/Next preview cards when that direction has nothing left.
  const boundaryNextLabel = useMemo(() => {
    if (nxt) return null;
    if (bible) return "End of the Bible";
    return lineups ? "End of set" : "End of song";
  }, [nxt, bible, lineups]);

  const boundaryPrevLabel = useMemo(() => {
    if (prv) return null;
    if (bible) return "Start of the Bible";
    return lineups ? "Start of set" : "Start of song";
  }, [prv, bible, lineups]);

  const { applyLiveHighlight, removeLiveHighlight } = useLiveHighlighting(bible, state, idx, vnum, songBaseSections, patch, saveLyrics);

  // Everything the Songs search box looks at, including edited lyrics.
  const songSearchText = useMemo(() => new Map(allSongs.map((songEntry) => {
    const sections = state.songOverrides[songEntry.id] ?? songEntry.sections;
    return [songEntry.id, songSearchTextOf(songEntry, sections)];
  })), [allSongs, state.songOverrides]);

  // Recomputes only when its own inputs change, not on every patch().
  const list = useMemo(() => {
    const query = normalizeSearchText(state.query);
    let filtered = allSongs.filter((songEntry) => {
      const matchesQuery = !query || (songSearchText.get(songEntry.id) ?? "").includes(query);
      const matchesChip = state.chip === "All" || (state.chip === "Favorites" ? !!state.favs[songEntry.id] : songEntry.cat === state.chip);
      return matchesQuery && matchesChip;
    });
    if (state.sort === "A–Z") filtered = filtered.slice().sort((songA, songB) => songA.title.localeCompare(songB.title));
    if (state.sort === "Key") filtered = filtered.slice().sort((songA, songB) => songA.key.localeCompare(songB.key));
    return filtered;
  }, [allSongs, songSearchText, state.query, state.chip, state.favs, state.sort]);

  // Computed here for the audience output window; other surfaces derive their own via fitForLines.
  const fit = fitForLines(cur.lines);

  // ---- Second-monitor audience output (Electron only) ----

  const { outputStatus, secondaryDisplayAvailable, outputAspectRatio } = useOutputWindow(state, patch);

  // ---- Stage screens (Electron only); Present opens them with the audience output ----

  const { stageState, stageWindows } = useStageScreens({
    state, current: atStartOverflow || atEndOverflow ? undefined : cur, next: nxt, song, bible, reference: ref, findSong,
  });

  const { openStageScreens, closeStageScreens } = usePresentStageScreens({ state, outputStatus, stageWindows });

  const { isPresenting, startPresenting, stopPresenting } = usePresentationControl(
    state, patch, secondaryDisplayAvailable, { onLive: openStageScreens, onStop: closeStageScreens },
  );

  // While a stage screen is open in the Screens tab, undo/redo act on its layout instead.
  const activeStageScreenId = state.screensTabOpen && state.stageScreens.some((screen) => screen.id === state.screensView)
    ? state.screensView : null;
  const stageHistory = useStageLayoutHistory(state.stageScreens, patch, activeStageScreenId);
  const activeHistory = activeStageScreenId ? stageHistory : { undo, redo, canUndo, canRedo };

  useKeyboardShortcuts({ state, go, patch, startPresenting, stopPresenting, undo: activeHistory.undo, redo: activeHistory.redo });

  // Pushes the current live slide to the output window on every change.
  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay || !outputStatus.active) return;
    const effectiveLook = (cur.lookId && allLooks.find((l) => l.id === cur.lookId)) || look;
    const payload: OutputState = {
      lines: hidden ? [] : cur.lines,
      lineHighlights: cur.lineHighlights,
      look: effectiveLook, black: state.black, hidden,
      lyricStyle: state.lyricStyle, fontClassName: lyricFamily,
      scale: state.scale, fit, caption: !hidden ? cur.caption : "",
      slideKey: state.mode + "|" + (bible ? state.book + "|" + state.chapter : song.id) + "|" + idx,
      transitionType: state.transitionType, transitionDurationMs: state.transitionDurationMs, performanceMode: state.performanceMode,
      compare: liveCompare ?? undefined,
      layers: state.audienceLayers,
    };
    electronDisplay.sendState(payload);
  }, [
    state.audienceLayers,
    outputStatus.active, cur, look, allLooks, state.black, hidden, state.lyricStyle, lyricFamily, state.scale, fit,
    state.mode, bible, state.book, state.chapter, song.id, idx, state.transitionType, state.transitionDurationMs, state.performanceMode,
    liveCompare,
  ]);

  // ---- Phone remote (Electron only) ----

  const { remoteStatus } = useRemoteControl({
    state, patch, go, song, slides, idx, nxt, allSongs, findSong, bibleBooks,
  });

  // ---- Header Updates button (Electron only) ----

  const { updateStatus, installUpdate, downloadUpdate } = useAppUpdater(state.autoUpdateEnabled, state.betaUpdatesEnabled, prefsLoaded);

  // ---- Compatibility mode (disables GPU acceleration; Electron only); takes effect after restart ----

  const { gpuAccelerationDisabled, setGpuAccelerationDisabled } = useGpuCompat();

  return {
    state, patch, theme, accent, ref, passage, vnum, vlabel, song, look, allLooks, slides, go, idx, cur, nxt, prv, hidden,
    bible, list, chipBase, pill, toolBtn, lyricFamily, fit,
    lineupScope, saveLyrics, saveEditedLyrics, applyLiveHighlight, removeLiveHighlight, addSong, deleteSong, allSongs, toggleFavorite,
    createLineup, updateLineup, deleteLineup, reorderLineupSongs,
    addSongToLineup, addLineupItem, updateLineupItem, removeSongFromLineup, renameLineup, findSong,
    addStandbySlide, removeStandbySlide, renameStandbySlide,
    lineupLibrary, collectForExport, exportLineups, openLineupImport, importLineups,
    adjustLayoutSize, toggleLayoutPanel, resetLayout, addBackground, deleteBackground, setBackgroundFraming, previewBackgroundFraming, setBackgroundDim,
    bibleBooks, currentBook, currentTransMeta, shortTransLabel, outputStatus, outputAspectRatio, secondaryDisplayAvailable,
    importBibleTranslation, removeBibleTranslation, openBibleDownloadsPage, bibleImportError,
    updateStatus, installUpdate, downloadUpdate, startPresenting, stopPresenting, isPresenting, presentCountdown: state.presentCountdown, prefsLoaded,
    gpuAccelerationDisabled, setGpuAccelerationDisabled, remoteStatus, stageState, stageWindows,
    undo: activeHistory.undo, redo: activeHistory.redo, canUndo: activeHistory.canUndo, canRedo: activeHistory.canRedo,
    setSongMetaOverride, duplicateSongAsReprise,
    askConfirm, closeConfirm,
    duplicateSlide, mergeSlideWithNext, splitSlide, reorderSlides, setSlideLook,
    applySlideLookToLabel, applyLookToAllSlides, setSlideNote,
    liveCompare, boundaryNextLabel, boundaryPrevLabel, canGoNext, canGoPrev,
    atStartOverflow, atEndOverflow, slideCount, compareTranslationBCode,
  };
}

export type UseLumen = ReturnType<typeof useLumen>;
