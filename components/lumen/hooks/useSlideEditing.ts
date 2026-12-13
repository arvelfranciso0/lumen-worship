"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
import type { Section, Song } from "../data";
import type { LineupScope, LumenState } from "../lumenState";
import { carrySectionExtras, matchSectionsByLabel } from "../song/sectionMatching";
import { isLineupItemSongId } from "../song/lineupItems";
import { isSermonSongId } from "../sermons/sermons";
import type { PatchFn } from "./useUndoRedoHistory";

// Slide filmstrip editing for the active song: duplicate/merge/split/reorder slides and their backgrounds.
// Edits are built from songBaseSections, never the lineup-aware song view, so lineup backgrounds stay in the lineup.
export function useSlideEditing(
  song: Song, songBaseSections: Section[], patch: PatchFn<LumenState>, lineupScope: LineupScope | null,
  saveSermonSections: (sermonId: string, sections: Section[]) => void
) {
  const saveLyrics = useCallback((sections: Section[]) => {
    // Lineup items are edited through their own dialog, never as song overrides.
    if (isLineupItemSongId(song.id)) return;
    // Sermons save into the sermon itself.
    if (isSermonSongId(song.id)) { saveSermonSections(song.id, sections); return; }
    getRepository().setSongOverride(song.id, sections);
    patch((previousState) => ({ songOverrides: { ...previousState.songOverrides, [song.id]: sections } }));
  }, [patch, song.id, saveSermonSections]);

  // Keeps the per-slide background arrays of every lineup entry of this song in sync after slide edits.
  const reindexLineupSongLooks = useCallback((songId: string, transform: (lookIds: (string | null)[]) => (string | null)[]) => {
    patch((previousState) => {
      let changed = false;
      const nextLineupSongLooks: typeof previousState.lineupSongLooks = { ...previousState.lineupSongLooks };
      for (const lineup of previousState.lineups) {
        const entryLooks = previousState.lineupSongLooks[lineup.id];
        if (!entryLooks) continue;
        const nextEntryLooks = { ...entryLooks };
        let lineupChanged = false;
        for (const entry of lineup.entries) {
          const lookIds = entryLooks[entry.id];
          if (entry.songId !== songId || !lookIds) continue;
          nextEntryLooks[entry.id] = transform(lookIds);
          lineupChanged = true;
        }
        if (!lineupChanged) continue;
        nextLineupSongLooks[lineup.id] = nextEntryLooks;
        changed = true;
      }
      return changed ? { lineupSongLooks: nextLineupSongLooks } : {};
    });
  }, [patch]);

  const duplicateSlide = useCallback((sectionIndex: number) => {
    const target = songBaseSections[sectionIndex];
    if (!target) return;
    const next = songBaseSections.slice();
    next.splice(sectionIndex + 1, 0, { ...target, lines: [...target.lines] });
    saveLyrics(next);
    reindexLineupSongLooks(song.id, (lookIds) => {
      const nextLookIds = lookIds.slice();
      nextLookIds.splice(sectionIndex + 1, 0, nextLookIds[sectionIndex] ?? null);
      return nextLookIds;
    });
  }, [songBaseSections, song.id, saveLyrics, reindexLineupSongLooks]);

  const mergeSlideWithNext = useCallback((sectionIndex: number) => {
    const current = songBaseSections[sectionIndex];
    const next = songBaseSections[sectionIndex + 1];
    if (!current || !next) return;
    const merged: Section = {
      label: current.label,
      lines: [...current.lines, ...next.lines],
      lineHighlights: (current.lineHighlights || current.lines.map(() => [])).concat(next.lineHighlights || next.lines.map(() => [])),
      ...(current.lineChords || next.lineChords
        ? { lineChords: (current.lineChords || current.lines.map(() => [])).concat(next.lineChords || next.lines.map(() => [])) }
        : {}),
      lookId: current.lookId,
      note: current.note,
    };
    const updated = songBaseSections.slice();
    updated.splice(sectionIndex, 2, merged);
    saveLyrics(updated);
    reindexLineupSongLooks(song.id, (lookIds) => {
      const nextLookIds = lookIds.slice();
      nextLookIds.splice(sectionIndex, 2, nextLookIds[sectionIndex] ?? null);
      return nextLookIds;
    });
  }, [songBaseSections, song.id, saveLyrics, reindexLineupSongLooks]);

  const splitSlide = useCallback((sectionIndex: number, atLineIndex: number) => {
    const target = songBaseSections[sectionIndex];
    if (!target || atLineIndex <= 0 || atLineIndex >= target.lines.length) return;
    const firstHalf: Section = {
      label: target.label, lines: target.lines.slice(0, atLineIndex), lineHighlights: target.lineHighlights?.slice(0, atLineIndex),
      ...(target.lineChords ? { lineChords: target.lineChords.slice(0, atLineIndex) } : {}),
      lookId: target.lookId, note: target.note,
    };
    const secondHalf: Section = {
      label: target.label, lines: target.lines.slice(atLineIndex), lineHighlights: target.lineHighlights?.slice(atLineIndex),
      ...(target.lineChords ? { lineChords: target.lineChords.slice(atLineIndex) } : {}),
      lookId: target.lookId, note: target.note,
    };
    const updated = songBaseSections.slice();
    updated.splice(sectionIndex, 1, firstHalf, secondHalf);
    saveLyrics(updated);
    reindexLineupSongLooks(song.id, (lookIds) => {
      const nextLookIds = lookIds.slice();
      const currentLookId = nextLookIds[sectionIndex] ?? null;
      nextLookIds.splice(sectionIndex, 1, currentLookId, currentLookId);
      return nextLookIds;
    });
  }, [songBaseSections, song.id, saveLyrics, reindexLineupSongLooks]);

  const reorderSlides = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const updated = songBaseSections.slice();
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    saveLyrics(updated);
    reindexLineupSongLooks(song.id, (lookIds) => {
      const nextLookIds = lookIds.slice();
      const [movedLookId] = nextLookIds.splice(fromIndex, 1);
      nextLookIds.splice(toIndex, 0, movedLookId);
      return nextLookIds;
    });
  }, [songBaseSections, song.id, saveLyrics, reindexLineupSongLooks]);

  // Writes a lookId to slides, scoped to the lineup when editing inside one.
  const setSectionLooks = useCallback((sectionIndexes: number[], lookId: string | undefined) => {
    if (lineupScope) {
      const { lineupId, entryId } = lineupScope;
      patch((previousState) => {
        const forLineup = previousState.lineupSongLooks[lineupId] ?? {};
        const currentLookIds: (string | null)[] = forLineup[entryId] ?? songBaseSections.map(() => null);
        const nextLookIds = currentLookIds.slice();
        for (const sectionIndex of sectionIndexes) nextLookIds[sectionIndex] = lookId ?? null;
        return {
          lineupSongLooks: {
            ...previousState.lineupSongLooks,
            [lineupId]: { ...forLineup, [entryId]: nextLookIds },
          },
        };
      });
      return;
    }
    const sectionIndexSet = new Set(sectionIndexes);
    saveLyrics(songBaseSections.map((section, index) => (sectionIndexSet.has(index) ? { ...section, lookId } : section)));
  }, [lineupScope, songBaseSections, patch, saveLyrics]);

  const setSlideLook = useCallback((sectionIndex: number, lookId: string | undefined) => {
    setSectionLooks([sectionIndex], lookId);
  }, [setSectionLooks]);

  // Applies a background to every slide sharing the current slide's label.
  const applySlideLookToLabel = useCallback((sectionIndex: number, lookId: string | undefined) => {
    const label = songBaseSections[sectionIndex]?.label;
    if (label === undefined) return;
    const matchingIndexes = songBaseSections.reduce<number[]>(
      (indexes, section, index) => (section.label === label ? [...indexes, index] : indexes), []
    );
    setSectionLooks(matchingIndexes, lookId);
  }, [songBaseSections, setSectionLooks]);

  // Applies a background to every slide of the current song.
  const applyLookToAllSlides = useCallback((lookId: string | undefined) => {
    setSectionLooks(songBaseSections.map((_section, index) => index), lookId);
  }, [songBaseSections, setSectionLooks]);

  // Saves a slide's note for the stage screens; an empty note removes it.
  const setSlideNote = useCallback((sectionIndex: number, note: string) => {
    const trimmed = note.trim();
    if (trimmed === (songBaseSections[sectionIndex]?.note ?? "")) return;
    saveLyrics(songBaseSections.map((section, index) => (index === sectionIndex ? { ...section, note: trimmed || undefined } : section)));
  }, [songBaseSections, saveLyrics]);

  // Saves lyrics re-parsed from the editor, keeping each matched slide's background, note, and lineup backgrounds.
  const saveEditedLyrics = useCallback((parsedSections: Section[]) => {
    const matches = matchSectionsByLabel(songBaseSections, parsedSections);
    saveLyrics(carrySectionExtras(songBaseSections, parsedSections, matches));
    reindexLineupSongLooks(song.id, (lookIds) => matches.map((previousIndex) => (previousIndex === null ? null : lookIds[previousIndex] ?? null)));
  }, [songBaseSections, song.id, saveLyrics, reindexLineupSongLooks]);

  return {
    saveLyrics, saveEditedLyrics, duplicateSlide, mergeSlideWithNext, splitSlide, reorderSlides,
    setSlideLook, applySlideLookToLabel, applyLookToAllSlides, setSlideNote,
  };
}
