"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fontClassOf, isCustomBackground, LOOKS, SONGS, type Sermon, type Song,
  type Section, type SongStyle,
} from "./data";
import { SYSTEM_SONG_STYLE } from "./song/songStyle";
import { bibleVerseSlide } from "./bible/bibleDesign";
import { getRepository } from "@/lib/repository";
import { saveReplayedContent } from "@/lib/repository/saveReplayedContent";
import { lineupItemSong } from "./song/lineupItems";
import { isSermonSongId, sermonAsSong, slideFitsByLookId } from "./sermons/sermons";
import { BACKGROUND_STYLE_LOOKS, isBackgroundStyleId } from "./sermons/themeColors";
import { isOwnTintLookId, MOTION_LOOKS } from "./media/motionBackgrounds";
import { revealStepCount } from "./sermons/slideAnimation";
import { audienceChoicesOf, audienceDisplayIdsOf } from "./screens/presentPlan";
import { lookIdsOf, slideDesignsToDelete } from "./sermons/slideMedia";
import { slideImageUrls, usedImageUrls } from "./presentation/slideImages";
import { BLANK_LOOK, WHITE_LOOK } from "./sampleLooks";
import { boxesOnDefaultBackground, onDefaultBackground } from "./sermons/slideDesign";
import { clipboardPageIds } from "./sermons/sermonClipboard";
import {
  findSetEntryIndex, formatVerseLabel, liveSlideKey, PAST_START_INDEX, resolveAdjacentSetSong, resolveDeckStep, resolveNextVerse,
  resolvePreviousVerse, type SetSongPosition, type VersePosition,
} from "./song/navigation";
import { getElectronDisplay, type OutputState } from "./electron-bridges/electronDisplay";
import { fitForLines } from "./presentation/stage";
import { chipBase, pill, toolBtn } from "./styles/lumenStyles";
import {
  BLANK_SLIDE, HISTORY_TRACKED_KEYS, INITIAL_STATE, revealKeyOf, UNDO_STACK_CAP, type ConfirmDialogState, type LineupScope, type LumenState,
  type SidebarTab, type Slide, type ViewTarget,
} from "./lumenState";
import { endSermonPatch, goLivePatch, liveTargetOf, sameTarget, sermonOnScreen, servicePlaceOf } from "./song/liveView";
import { normalizeSearchText, songSearchTextOf } from "./search/songSearch";
import { useUndoRedoHistory } from "./hooks/useUndoRedoHistory";
import { useStageLayoutHistory } from "./hooks/useStageLayoutHistory";
import { usePresentStageScreens } from "./hooks/usePresentStageScreens";
import { usePersistedData } from "./hooks/usePersistedData";
import { useBibleCache } from "./hooks/useBibleCache";
import { DEFAULT_TRANSITION } from "./hooks/useSlideTransition";
import { useBiblePassage } from "./hooks/useBiblePassage";
import { useBibleImport } from "./hooks/useBibleImport";
import { useLayoutPanels } from "./hooks/useLayoutPanels";
import { useBackgroundLibrary } from "./hooks/useBackgroundLibrary";
import { useLineupActions } from "./hooks/useLineupActions";
import { draftHasChanges } from "./lineups/lineupEdits";
import { useLineupTransfer } from "./hooks/useLineupTransfer";
import { useSongActions } from "./hooks/useSongActions";
import { useSermonActions } from "./hooks/useSermonActions";
import { useSermonTransfer } from "./hooks/useSermonTransfer";
import { useSongTemplates } from "./hooks/useSongTemplates";
import { useSermonTemplates } from "./hooks/useSermonTemplates";
import { useSlideEditing } from "./hooks/useSlideEditing";
import { useLiveHighlighting } from "./hooks/useLiveHighlighting";
import { useOutputWindow } from "./hooks/useOutputWindow";
import { usePresentationControl } from "./hooks/usePresentationControl";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useAppUpdater } from "./hooks/useAppUpdater";
import { useUpdateRestart } from "./hooks/useUpdateRestart";
import { useGpuCompat } from "./hooks/useGpuCompat";
import { useStageScreens } from "./hooks/useStageScreens";
import { isOverlay, slideSettingsOf } from "./stage/stageLayout";
import { slideBackgroundOf } from "./presentation/slideBackground";
import { useRemoteControl } from "./hooks/useRemoteControl";

export type { ConfirmDialogState, LineupScope } from "./lumenState";

const shortTransLabel = (code: string) => code.replace(/^(English|Cebuano)/, "") || code;

const slidesOfSong = (songEntry: Song): Slide[] => songEntry.sections.map((section, sectionIndex) => ({
  label: section.label, lines: section.lines, lineHighlights: section.lineHighlights,
  slideNumber: sectionIndex + 1, caption: section.caption ?? "", lookId: section.lookId, note: section.note, lineChords: section.lineChords,
  videoPlayback: section.videoPlayback, textBoxes: section.textBoxes, animations: section.animations, transition: section.transition, backgroundDim: section.backgroundDim,
}));

// Keeps undone and redone song and lineup changes after a restart.
const saveReplay = (stateBefore: LumenState, replayed: Partial<LumenState>) => {
  saveReplayedContent(getRepository(), stateBefore, replayed).catch((error) => console.error("Failed to save undo/redo:", error));
};

export type LumenProps = {
  accent?: string;
  theme?: "dark" | "light";
};

export function useLumen(props: LumenProps = {}) {
  const [state, setState] = useState(INITIAL_STATE);

  const patch = useCallback((next: Partial<typeof state> | ((previousState: typeof state) => Partial<typeof state>)) => {
    setState((previousState) => ({ ...previousState, ...(typeof next === "function" ? next(previousState) : next) }));
  }, []);

  // ---- Undo/redo (content edits only — see HISTORY_TRACKED_KEYS) ----
  const { undo, redo, canUndo, canRedo, markAsHydration, snapshots: undoSnapshots } = useUndoRedoHistory(state, patch, HISTORY_TRACKED_KEYS, UNDO_STACK_CAP, saveReplay);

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

  // Every look, with its saved size and position on the screen; imported slide designs go last so they're never a default.
  const allLooks = useMemo(
    () => {
      const slideFits = slideFitsByLookId(state.sermons);
      return [
        ...state.customBackgrounds.filter((background) => !background.forSlide),
        ...[...LOOKS, ...MOTION_LOOKS].filter((lookEntry) => !state.deletedLookIds.includes(lookEntry.id)), BLANK_LOOK, WHITE_LOOK, ...BACKGROUND_STYLE_LOOKS,
        ...state.customBackgrounds.filter((background) => background.forSlide)
          .map((background) => ({ ...background, slideFit: slideFits.get(background.id) ?? "fit" as const })),
      ]
        .map((lookEntry) => {
          const draft = state.backgroundFramingDraft;
          const framing = draft?.lookId === lookEntry.id ? draft.framing : state.backgroundFraming[lookEntry.id];
          const dim = state.backgroundDim[lookEntry.id];
          return framing || dim ? { ...lookEntry, ...(framing ? { framing } : {}), ...(dim ? { dim } : {}) } : lookEntry;
        });
    },
    [state.customBackgrounds, state.deletedLookIds, state.backgroundFraming, state.backgroundFramingDraft, state.backgroundDim, state.sermons]
  );

  // A sermon slide without its own background is black in dark mode and white in light mode; new text contrasts with it.
  const sermonDefaultLook = useMemo(
    () => allLooks.find((lookEntry) => lookEntry.id === (theme === "light" ? WHITE_LOOK.id : BLANK_LOOK.id)) ?? BLANK_LOOK,
    [allLooks, theme]
  );
  const sermonTextColor = theme === "light" ? "#1a1a1a" : "#ffffff";

  // The lineup entry a song came from, if it's still in that lineup.
  const lineupScopeOf = useCallback((lineupId: string | null | undefined, entryId: string | null | undefined, songId: string): LineupScope | null => {
    if (!lineupId) return null;
    const lineup = state.lineups.find((candidate) => candidate.id === lineupId);
    if (!lineup) return null;
    const entryIndex = findSetEntryIndex(lineup.entries, entryId ?? null, songId);
    return entryIndex === -1 ? null : { lineupId: lineup.id, entryId: lineup.entries[entryIndex].id };
  }, [state.lineups]);

  // The lineup entry the live song came from; only set when it was picked from a lineup, never by browsing tabs.
  const lineupScope = useMemo(
    () => (state.mode === "lineups" ? lineupScopeOf(state.liveLineupId, state.liveEntryId, state.songId) : null),
    [state.mode, state.liveLineupId, state.liveEntryId, state.songId, lineupScopeOf]
  );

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

  // Sermons presented as read-only songs, in library order.
  const sermonSongs = useMemo(() => state.sermons.map(sermonAsSong), [state.sermons]);

  // Looks up a library song, a sermon, or a lineup item by songId.
  const findSong = useCallback(
    (songId: string) => isSermonSongId(songId)
      ? sermonSongs.find((candidate) => candidate.id === songId)
      : allSongs.find((candidate) => candidate.id === songId) ?? itemSongsById.get(songId),
    [allSongs, sermonSongs, itemSongsById]
  );

  // A song's own sections, without any lineup-scoped backgrounds; edits are always saved from these.
  const baseSectionsOf = useCallback(
    (baseSong: Song): Section[] => state.songOverrides[baseSong.id] ?? baseSong.sections,
    [state.songOverrides]
  );

  // A song as the screen draws it: default backgrounds filled in, lineup-scoped backgrounds on top.
  const presentSong = useCallback((baseSong: Song, scope: LineupScope | null): Song => {
    const override = state.songOverrides[baseSong.id];
    const ownSections = override ?? baseSong.sections;
    const isSermon = isSermonSongId(baseSong.id);
    const baseSections = isSermon
      ? ownSections.map((section) => (section.lookId ? section : { ...onDefaultBackground(section, sermonTextColor), lookId: sermonDefaultLook.id }))
      : baseSong.style ? ownSections : ownSections.map((section) => boxesOnDefaultBackground(section, sermonTextColor));
    if (!scope) return override || baseSections !== ownSections ? { ...baseSong, sections: baseSections } : baseSong;
    // Lineup-scoped backgrounds layer on top of, but never overwrite, songOverrides.
    const lineupLookIds = state.lineupSongLooks[scope.lineupId]?.[scope.entryId];
    const sections = baseSections.map((section, sectionIndex) => {
      const lineupLookId = lineupLookIds?.[sectionIndex];
      if (lineupLookId != null) return { ...(isSermon ? ownSections[sectionIndex] : section), lookId: lineupLookId };
      return { ...section, lookId: section.lookId ?? baseSong.style?.lookId ?? sermonDefaultLook.id };
    });
    return { ...baseSong, sections };
  }, [state.songOverrides, state.lineupSongLooks, sermonDefaultLook, sermonTextColor]);

  const liveBaseSong = findSong(state.songId) || allSongs[0];
  const songBaseSections = useMemo(() => baseSectionsOf(liveBaseSong), [baseSectionsOf, liveBaseSong]);
  const song = useMemo(() => presentSong(liveBaseSong, lineupScope), [presentSong, liveBaseSong, lineupScope]);
  const defaultLook = sermonDefaultLook;

  // The live song's own design, else Lumen's design on black (white in the light theme), its words colored to suit each
  // slide's background (`lyricStyleOn`); Bible verses use the latter unless a Bible background is picked.
  const defaultSongStyle = useMemo<SongStyle>(() => ({ ...SYSTEM_SONG_STYLE, lookId: sermonDefaultLook.id }), [sermonDefaultLook.id]);
  // Bible verses show the background picked for them, else the default, in the Bible design's font, style and size.
  const pickedBibleLook = state.bibleLookId ? allLooks.find((lookEntry) => lookEntry.id === state.bibleLookId) : undefined;
  const { font: bibleFont, lyricStyle: bibleLyricStyle, scale: bibleScale } = state.bibleDesign;
  const bibleSongStyle = useMemo<SongStyle>(
    () => ({ font: bibleFont, lyricStyle: bibleLyricStyle, scale: bibleScale, lookId: pickedBibleLook?.id ?? sermonDefaultLook.id }),
    [bibleFont, bibleLyricStyle, bibleScale, pickedBibleLook, sermonDefaultLook.id]
  );
  // The design and background a song or the Bible is drawn with.
  const designOf = useCallback((songEntry: Song, isBible: boolean) => {
    const ownStyle = !isBible && songEntry.style ? songEntry.style : null;
    const bibleLook = isBible ? pickedBibleLook : undefined;
    const style = ownStyle ?? (isBible ? bibleSongStyle : defaultSongStyle);
    const designLook = (ownStyle && allLooks.find((lookEntry) => lookEntry.id === ownStyle.lookId)) || bibleLook || defaultLook;
    return { ownStyle, style, look: designLook };
  }, [pickedBibleLook, bibleSongStyle, defaultSongStyle, allLooks, defaultLook]);
  const liveDesign = useMemo(() => designOf(song, state.mode === "bible"), [designOf, song, state.mode]);
  const ownSongStyle = liveDesign.ownStyle;
  const songStyle = liveDesign.style;
  const look = liveDesign.look;

  // The looks offered in the Media library and search: everything except imported slide designs, Design's background
  // styles and moving backgrounds in other colors than their own.
  const pickableLooks = useMemo(
    () => allLooks.filter((lookEntry) => !(isCustomBackground(lookEntry) && lookEntry.forSlide) && !isBackgroundStyleId(lookEntry.id) && isOwnTintLookId(lookEntry.id)),
    [allLooks]
  );

  const {
    createLineup, startNewLineup: startNewLineupNow, deleteLineup, reorderLineupSongs, moveLineupEntries, removeLineupEntries, saveLineupDraft, duplicateLineupEntries, addLineupHeading, addMadeToLineup, addSongToLineup, addSongsToLineup, addLineupItem,
    renameLineupHeading, updateLineupItem, removeSongFromLineup, renameLineup, addStandbySlide, removeStandbySlide, renameStandbySlide,
  } = useLineupActions(patch);

  const { lineupLibrary, collectForExport, exportLineups, openLineupImport, importLineups } = useLineupTransfer(
    state, patch, allSongs, allLooks, defaultLook
  );

  const { adjustLayoutSize, toggleLayoutPanel, resetLayout } = useLayoutPanels(patch);

  const { addBackground, addSlideDesign, deleteBackground, setBackgroundFraming, previewBackgroundFraming } = useBackgroundLibrary(patch);

  const { addSong, toggleFavorite, deleteSong, setSongMetaOverride, duplicateSongAsReprise } = useSongActions(patch, allSongs, state.songOverrides, state.songMetaOverrides);

  // Changes the background on screen: in the live song's own design if it has one, otherwise the one picked in Media.
  const deleteUnusedSlidePages = useCallback((candidateIds: string[], sermonsAfter: Sermon[]) => {
    // Pages and pictures an undo or redo could bring back stay; the startup sweep removes them later.
    const undoable = [state.sermons, ...undoSnapshots.flatMap((snapshot) => (snapshot.sermons ? [snapshot.sermons] : []))];
    const heldIds = new Set([...clipboardPageIds(), ...undoable.flatMap((sermons) => sermons.flatMap((sermon) => lookIdsOf(sermon.sections)))]);
    const pageIds = slideDesignsToDelete(candidateIds.filter((candidateId) => !heldIds.has(candidateId)), {
      customBackgrounds: state.customBackgrounds, sermons: sermonsAfter, customSongs: state.customSongs,
      songOverrides: state.songOverrides, lineupSongLooks: state.lineupSongLooks, look: state.look, sermonTemplates: state.userSermonTemplates,
    });
    pageIds.forEach(deleteBackground);
  }, [state.customBackgrounds, state.sermons, undoSnapshots, state.customSongs, state.songOverrides, state.lineupSongLooks, state.look, state.userSermonTemplates, deleteBackground]);
  const { saveSermon, saveSermonSections, renameSermon, deleteSermon } = useSermonActions(patch, state.sermons, deleteUnusedSlidePages);
  const { exportSermon, readSermonFile, importSermon } = useSermonTransfer(state, patch, saveSermon);
  const songTemplates = useSongTemplates(state, patch);
  const sermonTemplates = useSermonTemplates(state, patch);

  // Highlighting marks the live slide, so it saves into the live song.
  const { saveLyrics: saveLiveLyrics } = useSlideEditing(song, songBaseSections, patch, lineupScope, saveSermonSections);

  const askConfirm = useCallback((options: ConfirmDialogState) => {
    patch({ confirmDialog: options });
  }, [patch]);

  const closeConfirm = useCallback(() => {
    patch({ confirmDialog: null });
  }, [patch]);

  // A new lineup opens in the builder, so unsaved builder changes to another lineup are saved first, if the operator agrees.
  const startNewLineup = useCallback(() => {
    const pending = state.lineupDraft;
    if (!pending || !draftHasChanges(pending, state.lineups)) {
      startNewLineupNow();
      return;
    }
    const savedName = state.lineups.find((lineup) => lineup.id === pending.lineup.id)?.name ?? "this lineup";
    askConfirm({
      title: "Save your changes to " + savedName + "?",
      body: "The lineup builder has changes that aren't saved. Save them before starting a new lineup, or cancel to go back to them.",
      confirmLabel: "Save and continue",
      onConfirm: () => { saveLineupDraft(pending.lineup.id); startNewLineupNow(); },
    });
  }, [state.lineupDraft, state.lineups, startNewLineupNow, askConfirm, saveLineupDraft]);

  const slides = useMemo<Slide[]>(() => {
    if (state.mode === "bible") {
      return passage.map((verseText, verseIndex) => bibleVerseSlide({
        design: state.bibleDesign, book: state.book, chapter: state.chapter, verseIndex, verseLabel: String(vlabel(verseIndex)),
        text: verseText, compareText: compareTextAt(state.book, state.chapter, verseIndex),
        language: bibleLanguage, translationLabel: shortTransLabel(state.trans),
        compareLabel: compareTranslationBCode ? shortTransLabel(compareTranslationBCode) : undefined,
      }));
    }
    return slidesOfSong(song);
  }, [
    state.mode, passage, vlabel, state.trans, state.book, state.chapter, state.bibleDesign,
    song, bibleLanguage, compareTextAt, compareTranslationBCode,
  ]);

  // Effective slide count for a song, override included.
  const sectionCountOf = useCallback((songId: string) => {
    const found = findSong(songId);
    // A deleted song has no slides, even when its old edits are still stored.
    if (!found) return 0;
    return state.songOverrides[songId]?.length ?? found.sections.length;
  }, [state.songOverrides, findSong]);

  // Steps one slide/verse in either direction, crossing chapter/book/set boundaries where applicable.
  const go = useCallback((direction: number) => {
    if (direction === 0) return;
    setState((previousState) => {
      const count = previousState.mode === "bible" ? passage.length : song.sections.length;
      const currentIndex = Math.min(Math.max(previousState.idx, PAST_START_INDEX), count);

      // A designed slide with reveal steps uses up Next/Previous presses before the slide changes.
      if (previousState.mode !== "bible") {
        const revealTotal = revealStepCount(song.sections[currentIndex]);
        const key = revealKeyOf(previousState.songId, currentIndex);
        const revealed = previousState.reveal.key === key ? Math.min(previousState.reveal.step, revealTotal) : 0;
        const nextReveal = revealed + Math.sign(direction);
        if (revealTotal > 0 && nextReveal >= 0 && nextReveal <= revealTotal) {
          return { ...previousState, reveal: { key, step: nextReveal } };
        }
      }

      const moved = stepDeck(previousState, currentIndex, count);
      // Going back lands on a slide fully revealed.
      if (direction < 0 && moved !== previousState && moved.mode !== "bible") {
        return { ...moved, reveal: { key: revealKeyOf(moved.songId, moved.idx), step: Number.MAX_SAFE_INTEGER } };
      }
      return moved;
    });

    function stepDeck(previousState: LumenState, currentIndex: number, count: number): LumenState {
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
    }
  }, [passage.length, song.sections, bibleBooks, sectionCountOf]);

  const lyricFamily = fontClassOf(songStyle.font);
  const defaultLyricFamily = fontClassOf(defaultSongStyle.font);
  const lyricStyle = songStyle.lyricStyle;
  const lyricScale = songStyle.scale;

  const bible = state.mode === "bible";

  // The deck has a blank overflow position before the first and after the last slide.
  const slideCount = slides.length;
  const idx = Math.min(Math.max(state.idx, PAST_START_INDEX), slideCount);
  const atStartOverflow = idx <= PAST_START_INDEX;
  const atEndOverflow = idx >= slideCount;
  const cur = slides[idx] ?? BLANK_SLIDE;
  const revealTotal = bible ? 0 : revealStepCount(cur);
  const revealStep = state.reveal.key === revealKeyOf(state.songId, idx) ? Math.min(state.reveal.step, revealTotal) : 0;
  // How the live slide comes onto the screen: its own transition, or the one chosen for every slide.
  const liveTransition = useMemo(
    () => cur.transition ?? DEFAULT_TRANSITION,
    [cur.transition]
  );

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
    // Compare applies across boundaries too, so Next up matches what go() will show.
    return bibleVerseSlide({
      design: state.bibleDesign, book: position.book, chapter: position.chapter, verseIndex: position.verseIndex,
      verseLabel: String(formatVerseLabel(verse)), text: verse.text, compareText: compareTextAt(position.book, position.chapter, position.verseIndex),
      language: bibleLanguage, translationLabel: shortTransLabel(state.trans),
      compareLabel: compareTranslationBCode ? shortTransLabel(compareTranslationBCode) : undefined,
    });
  }, [bibleBooks, state.trans, state.bibleDesign, bibleLanguage, compareTextAt, compareTranslationBCode]);

  // Builds a preview Slide for a neighbouring song in the running set.
  const setSongSlideAt = useCallback((neighbour: SetSongPosition | null): Slide | undefined => {
    if (!neighbour) return undefined;
    const baseSong = findSong(neighbour.songId);
    if (!baseSong) return undefined;
    const sections = state.songOverrides[neighbour.songId] ?? baseSong.sections;
    const ownSection = sections[neighbour.idx];
    if (!ownSection) return undefined;
    // Uses activeLineupId, not lineupScope, since this only previews the running set's neighbour.
    const lineupLookId = state.activeLineupId
      ? state.lineupSongLooks[state.activeLineupId]?.[neighbour.entryId]?.[neighbour.idx]
      : undefined;
    const onSermonDefault = lineupLookId == null && !ownSection.lookId && isSermonSongId(neighbour.songId);
    const onSongDefault = lineupLookId == null && !baseSong.style && !onSermonDefault;
    const section = onSermonDefault
      ? onDefaultBackground(ownSection, sermonTextColor)
      : onSongDefault ? boxesOnDefaultBackground(ownSection, sermonTextColor) : ownSection;
    const lookId = lineupLookId ?? section.lookId ?? baseSong.style?.lookId ?? sermonDefaultLook.id;
    return {
      label: section.label, lines: section.lines, lineHighlights: section.lineHighlights,
      slideNumber: neighbour.idx + 1, caption: section.caption ?? "", lookId, note: section.note, lineChords: section.lineChords,
      videoPlayback: section.videoPlayback, textBoxes: section.textBoxes, animations: section.animations, transition: section.transition, backgroundDim: section.backgroundDim,
    };
  }, [findSong, state.songOverrides, state.activeLineupId, state.lineupSongLooks, sermonDefaultLook, sermonTextColor]);

  // ---- What the slides grid shows: the browsed tab's preview, or what's live ----

  const liveTarget = useMemo(
    () => liveTargetOf({
      mode: state.mode, songId: state.songId, book: state.book, chapter: state.chapter, liveLineupId: state.liveLineupId, liveEntryId: state.liveEntryId,
    }),
    [state.mode, state.songId, state.book, state.chapter, state.liveLineupId, state.liveEntryId]
  );
  // The chapter the Bible tab is on: its preview, else the last one shown.
  const browsedBible = useMemo<ViewTarget & { kind: "bible" }>(() => {
    const stored = state.views.bible;
    if (stored?.kind === "bible" && bibleBooks.some((book) => book.name === stored.book)) return stored;
    return { kind: "bible", book: state.book, chapter: state.chapter };
  }, [state.views.bible, bibleBooks, state.book, state.chapter]);
  // Before Present nothing is on screen, so the grid only selects slides, starting at the last one shown.
  const presentingNow = state.presenting || state.outputEnabled;
  const view = useMemo<ViewTarget | null>(() => {
    const stored = state.sidebarTab === "bible" ? browsedBible : state.views[state.sidebarTab];
    if (presentingNow && (!stored || sameTarget(stored, liveTarget))) return null;
    const target = stored ?? liveTarget;
    const exists = target.kind === "bible" ? bibleBooks.some((book) => book.name === target.book) : !!findSong(target.songId);
    if (!exists) return null;
    if (target.slideIndex == null && sameTarget(target, liveTarget)) return { ...target, slideIndex: Math.max(0, state.idx) };
    return target;
  }, [presentingNow, state.sidebarTab, state.views, browsedBible, liveTarget, bibleBooks, findSong, state.idx]);

  const viewScope = useMemo(
    () => (view?.kind === "song" ? lineupScopeOf(view.lineupId, view.entryId, view.songId) : lineupScope),
    [view, lineupScopeOf, lineupScope]
  );
  const viewBaseSong = (view?.kind === "song" && findSong(view.songId)) || liveBaseSong;
  const viewSongBaseSections = useMemo(
    () => (view?.kind === "song" ? baseSectionsOf(viewBaseSong) : songBaseSections),
    [view, baseSectionsOf, viewBaseSong, songBaseSections]
  );
  const viewSong = useMemo(
    () => (view?.kind === "song" ? presentSong(viewBaseSong, viewScope) : song),
    [view, presentSong, viewBaseSong, viewScope, song]
  );
  const viewBible = view ? view.kind === "bible" : bible;
  const viewSlides = useMemo<Slide[]>(() => {
    if (!view) return slides;
    if (view.kind === "song") return slidesOfSong(viewSong);
    const chapter = bibleBooks.find((book) => book.name === view.book)?.chapters.find((entry) => entry.number === view.chapter);
    return (chapter?.verses ?? []).flatMap((_verse, verseIndex) => bibleSlideAt({ book: view.book, chapter: view.chapter, verseIndex }) ?? []);
  }, [view, slides, viewSong, bibleBooks, bibleSlideAt]);
  const viewDesign = useMemo(() => (view ? designOf(viewSong, viewBible) : liveDesign), [view, designOf, viewSong, viewBible, liveDesign]);
  const isPreview = view !== null;

  // Slide edits from the grid and the song editor change the song being looked at.
  const {
    saveLyrics, saveEditedLyrics, saveEditedSlides, duplicateSlide, mergeSlideWithNext, splitSlide, reorderSlides, setSlideLooks, setSlideNote,
  } = useSlideEditing(viewSong, viewSongBaseSections, patch, viewScope, saveSermonSections);

  // Puts an item on screen at one of its slides.
  const goLive = useCallback((target: ViewTarget, slideIndex: number) => {
    patch((previousState) => goLivePatch(previousState, target, slideIndex));
  }, [patch]);
  // Puts a slide of what the grid shows on screen.
  const goLiveFromView = useCallback((slideIndex: number) => {
    if (view) goLive(view, slideIndex);
    else patch({ idx: slideIndex });
  }, [view, goLive, patch]);
  // Selects a slide of the preview, where Go live starts; the screen doesn't change.
  const pickViewSlide = useCallback((slideIndex: number) => {
    if (!view) return;
    patch((previousState) => ({ views: { ...previousState.views, [previousState.sidebarTab]: { ...view, slideIndex } } }));
  }, [view, patch]);
  // Before Present, Next and Previous move the grid's selection instead of the hidden live slide.
  const stepSelection = useCallback((direction: number) => {
    if (!view || viewSlides.length === 0) return;
    pickViewSlide(Math.min(Math.max((view.slideIndex ?? 0) + Math.sign(direction), 0), viewSlides.length - 1));
  }, [view, viewSlides.length, pickViewSlide]);
  // Shows what's live in the slides grid, on the tab it belongs to.
  const showLive = useCallback(() => {
    patch((previousState) => {
      const liveTab: SidebarTab = previousState.mode === "bible" ? "bible" : previousState.mode === "lineups" ? "lineups" : "songs";
      const views = { ...previousState.views };
      delete views[liveTab];
      return {
        views, sidebarTab: liveTab, mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false,
        ...(liveTab === "lineups" && previousState.liveLineupId ? { viewingLineupId: previousState.liveLineupId } : {}),
      };
    });
  }, [patch]);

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

  // The Logo button's background, while it's up and still exists.
  const logoLook = state.logo && state.logoLookId ? allLooks.find((lookOption) => lookOption.id === state.logoLookId) : undefined;
  const hidden = state.black || state.blank || !!logoLook;
  // What the audience screens show behind the words: the logo, or the slide's background unless Clear background is on.
  const audienceLook = useMemo(() => logoLook ?? slideBackgroundOf(cur, allLooks, look), [logoLook, cur, allLooks, look]);
  const audienceLayers = useMemo(() => ({
    ...state.audienceLayers,
    background: !!logoLook || (state.audienceLayers.background && !state.clearBackground),
  }), [state.audienceLayers, state.clearBackground, logoLook]);

  // Next/Previous stay enabled through the blank overflow position; only disabled once already there.
  const canGoNext = !atEndOverflow;
  const canGoPrev = !atStartOverflow;

  // Labels shown on Previous/Next preview cards when that direction has nothing left.
  const boundaryNextLabel = useMemo(() => {
    if (nxt) return null;
    if (bible) return "End of the Bible";
    if (lineups) return "End of set";
    return isSermonSongId(song.id) ? "End of sermon" : "End of song";
  }, [nxt, bible, lineups, song.id]);

  const boundaryPrevLabel = useMemo(() => {
    if (prv) return null;
    if (bible) return "Start of the Bible";
    if (lineups) return "Start of set";
    return isSermonSongId(song.id) ? "Start of sermon" : "Start of song";
  }, [prv, bible, lineups, song.id]);

  const { applyLiveHighlight, removeLiveHighlight } = useLiveHighlighting(idx, songBaseSections, saveLiveLyrics);

  // Everything song searches look at (the Songs tab and the lineup libraries), including edited lyrics.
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
  const fit = fitForLines(cur.lines, lyricScale, cur.textLayout);

  // ---- Second-monitor audience output (Electron only) ----

  const { outputStatus, secondaryDisplayAvailable, outputAspectRatio } = useOutputWindow(state, patch);

  // ---- Stage screens (Electron only); Present opens them with the audience output ----

  // Before Present the stage screens show nothing on screen, like the audience output.
  const { stageState, stageWindows } = useStageScreens({
    state, current: !presentingNow || atStartOverflow || atEndOverflow ? undefined : cur, next: presentingNow ? nxt : undefined,
    song, bible, reference: ref, findSong, presenting: presentingNow, wordsHidden: hidden,
  });

  const { openStageScreens, closeStageScreens } = usePresentStageScreens({ state, outputStatus, stageWindows });

  const audienceReady = audienceDisplayIdsOf(state.outputDisplayIds, outputStatus).length > 0;
  // Explains why Present didn't start and offers to pick the audience monitor.
  const askToChooseAudience = useCallback(() => {
    const anyChosen = audienceChoicesOf(state.outputDisplayIds, outputStatus.displays).length > 0;
    askConfirm({
      title: "Choose a screen first",
      body: anyChosen
        ? "The monitor chosen for the audience isn't plugged in. Plug it in or pick another one, then press Present again."
        : "No monitor is set to show the slides. Pick one, then press Present again.",
      confirmLabel: "Choose a screen",
      onConfirm: () => patch({ screensTabOpen: true, phonesTabOpen: false, mediaTabOpen: false, screensView: "audience" }),
    });
  }, [state.outputDisplayIds, outputStatus.displays, askConfirm, patch]);
  const { isPresenting, startPresenting, stopPresenting } = usePresentationControl(
    state, patch, secondaryDisplayAvailable,
    { onLive: openStageScreens, onStop: closeStageScreens, audienceReady, onNoAudience: askToChooseAudience },
  );

  // While a stage screen is open in the Screens tab, undo/redo act on its layout instead.
  const activeStageScreenId = state.screensTabOpen && state.stageScreens.some((screen) => screen.id === state.screensView)
    ? state.screensView : null;
  const stageHistory = useStageLayoutHistory(state.stageScreens, patch, activeStageScreenId);
  const activeHistory = activeStageScreenId ? stageHistory : { undo, redo, canUndo, canRedo };

  // Present from the live column or F5: starts the show at the slide selected in the grid.
  const presentSelection = useCallback(() => {
    if (isPresenting) return;
    if (view) goLive(view, view.slideIndex ?? 0);
    startPresenting();
  }, [isPresenting, view, goLive, startPresenting]);
  const navigate = isPresenting ? go : stepSelection;
  const goLivePreview = useMemo(
    () => (view && isPresenting ? () => goLiveFromView(view.slideIndex ?? 0) : null),
    [view, isPresenting, goLiveFromView]
  );
  useKeyboardShortcuts({
    state, go: navigate, patch, startPresenting: presentSelection, stopPresenting, undo: activeHistory.undo, redo: activeHistory.redo, goLivePreview,
  });

  // Ending a sermon during a lineup goes back to the lineup and keeps the show running; Stop still ends everything.
  const canEndSermon = isPresenting && sermonOnScreen(state) && servicePlaceOf(state) !== null;
  const endSermon = useCallback(() => {
    patch((previousState) => endSermonPatch(previousState, sectionCountOf));
  }, [patch, sectionCountOf]);

  // Pushes the current live slide to the output window, and to livestream sources in OBS, on every change.
  const hasSlideSource = state.stageScreens.some((screen) => isOverlay(screen) && slideSettingsOf(screen).content !== "none");
  useEffect(() => {
    const electronDisplay = getElectronDisplay();
    if (!electronDisplay || (!outputStatus.active && !hasSlideSource)) return;
    const payload: OutputState = {
      lines: hidden ? [] : cur.lines,
      lineHighlights: cur.lineHighlights,
      look: audienceLook, black: state.black, hidden,
      lyricStyle, fontClassName: lyricFamily,
      scale: lyricScale, fit, caption: !hidden ? cur.caption : "",
      slideKey: liveSlideKey(state.mode, song.id, state.book, state.chapter, idx),
      transitionType: liveTransition.type, transitionDurationMs: liveTransition.durationMs, performanceMode: state.performanceMode,
      compare: liveCompare ?? undefined,
      layers: audienceLayers,
      videoPlayback: logoLook ? undefined : cur.videoPlayback,
      textBoxes: hidden ? undefined : cur.textBoxes,
      animations: cur.animations,
      revealStep,
      imageUrls: hidden ? undefined : usedImageUrls(cur.textBoxes, slideImageUrls(allLooks)),
      textLayout: cur.textLayout,
    };
    electronDisplay.sendState(payload);
  }, [
    audienceLayers, audienceLook, logoLook,
    outputStatus.active, hasSlideSource, cur, allLooks, state.black, hidden, lyricStyle, lyricFamily, lyricScale, fit,
    state.mode, bible, state.book, state.chapter, song.id, idx, liveTransition, state.performanceMode,
    liveCompare, revealStep,
  ]);

  // ---- Phone remote (Electron only) ----

  const { remoteStatus } = useRemoteControl({
    state, patch, go, song, slides, idx, nxt, allSongs, songSearchText, findSong, bibleBooks, revealStep, revealTotal, presenting: isPresenting,
  });

  // ---- Header Updates button (Electron only) ----

  const { updateStatus, installUpdate: restartForUpdate, downloadUpdate } = useAppUpdater(state.autoUpdateEnabled, state.betaUpdatesEnabled, prefsLoaded);
  const { installUpdate } = useUpdateRestart({
    updateStatus, restartForUpdate, isPresenting, touring: !!state.tourMode, askConfirm,
  });

  // ---- Compatibility mode (disables GPU acceleration; Electron only); takes effect after restart ----

  const { gpuAccelerationDisabled, setGpuAccelerationDisabled } = useGpuCompat();

  return {
    state, patch, theme, accent, ref, passage, vnum, vlabel, look, allLooks, pickableLooks, go: navigate, idx, cur, nxt, prv, hidden,
    audienceLook, audienceLayers, logoShowing: !!logoLook,
    presentSelection,
    list, songSearchText, chipBase, pill, toolBtn, lyricFamily, fit,
    lyricStyle, lyricScale, songStyle, ownSongStyle, defaultSongStyle, defaultLook, defaultLyricFamily,
    // What the slides grid shows (a preview, or what's live); `live` is always what's on screen.
    song: viewSong, slides: viewSlides, bible: viewBible, lineupScope: viewScope, songBaseSections: viewSongBaseSections,
    viewLook: viewDesign.look, viewLyricStyle: viewDesign.style.lyricStyle, viewLyricScale: viewDesign.style.scale,
    viewLyricFamily: fontClassOf(viewDesign.style.font), view, isPreview, browsedBible, goLive, goLiveFromView, pickViewSlide, showLive, liveTarget,
    live: { song, slides, bible, lineupScope },
    saveLyrics, saveEditedLyrics, saveEditedSlides, applyLiveHighlight, removeLiveHighlight, addSong, deleteSong, allSongs, toggleFavorite,
    createLineup, startNewLineup, deleteLineup, reorderLineupSongs, moveLineupEntries, removeLineupEntries, saveLineupDraft,
    duplicateLineupEntries, addLineupHeading, addMadeToLineup,
    addSongToLineup, addSongsToLineup, addLineupItem, renameLineupHeading, updateLineupItem, removeSongFromLineup, renameLineup, findSong,
    addStandbySlide, removeStandbySlide, renameStandbySlide,
    lineupLibrary, collectForExport, exportLineups, openLineupImport, importLineups,
    adjustLayoutSize, toggleLayoutPanel, resetLayout, addBackground, addSlideDesign, deleteBackground, setBackgroundFraming, previewBackgroundFraming,
    bibleBooks, currentBook, currentTransMeta, shortTransLabel, outputStatus, outputAspectRatio, secondaryDisplayAvailable,
    importBibleTranslation, removeBibleTranslation, openBibleDownloadsPage, bibleImportError,
    updateStatus, installUpdate, downloadUpdate, startPresenting, stopPresenting, isPresenting, canEndSermon, endSermon, prefsLoaded,
    gpuAccelerationDisabled, setGpuAccelerationDisabled, remoteStatus, stageState, stageWindows,
    undo: activeHistory.undo, redo: activeHistory.redo, canUndo: activeHistory.canUndo, canRedo: activeHistory.canRedo,
    setSongMetaOverride, duplicateSongAsReprise,
    sermonSongs, sermonDefaultLook, sermonTextColor, saveSermon, renameSermon, deleteSermon, exportSermon, readSermonFile, importSermon,
    ...songTemplates,
    ...sermonTemplates,
    askConfirm, closeConfirm,
    duplicateSlide, mergeSlideWithNext, splitSlide, reorderSlides, setSlideLooks, setSlideNote,
    liveCompare, boundaryNextLabel, boundaryPrevLabel, canGoNext, canGoPrev,
    atStartOverflow, atEndOverflow, slideCount, compareTranslationBCode, revealStep, revealTotal, liveTransition,
  };
}

export type UseLumen = ReturnType<typeof useLumen>;
