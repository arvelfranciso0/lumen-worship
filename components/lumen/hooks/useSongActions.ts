"use client";

import { useCallback } from "react";
import { getRepository } from "@/lib/repository";
import { SONGS, type Song, type SongStyle } from "../data";
import type { LumenState } from "../lumenState";
import type { PatchFn } from "./useUndoRedoHistory";
import type { ParsedSong } from "../song/songImport";
import { PAST_START_INDEX } from "../song/navigation";

// A copy of a keyed record without one of its keys.
function withoutKey<TValue>(record: Record<string, TValue>, removedKey: string): Record<string, TValue> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== removedKey));
}

// Add/favorite/delete a song and manage per-song metadata overrides.
export function useSongActions(
  patch: PatchFn<LumenState>, allSongs: Song[], songOverrides: LumenState["songOverrides"], songMetaOverrides: LumenState["songMetaOverrides"],
) {
  // Saves a new song, with its own design if given, and previews it on the Songs tab unless open is false; the screen never changes.
  const addSong = useCallback((parsed: ParsedSong, options: { open?: boolean; style?: SongStyle | null } = {}) => {
    const newSongId = "custom-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const newSong: Song = { ...parsed, id: newSongId, fav: false, when: "Just added" };
    getRepository().upsertSong(newSong);
    const styleOverride = options.style ? { [newSongId]: { style: options.style } } : {};
    if (options.style) getRepository().setSongMetaOverride(newSongId, { style: options.style });
    if (options.open === false) {
      patch((previousState) => ({
        customSongs: [newSong, ...previousState.customSongs],
        songMetaOverrides: { ...previousState.songMetaOverrides, ...styleOverride },
      }));
      return newSongId;
    }
    patch((previousState) => ({
      customSongs: [newSong, ...previousState.customSongs],
      songMetaOverrides: { ...previousState.songMetaOverrides, ...styleOverride },
      views: { ...previousState.views, songs: { kind: "song", songId: newSongId } },
      sidebarTab: "songs", mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, uploadOpen: false,
    }));
    return newSongId;
  }, [patch]);

  const toggleFavorite = useCallback((songId: string) => {
    patch((previousState) => ({ favs: { ...previousState.favs, [songId]: !previousState.favs[songId] } }));
  }, [patch]);

  // Only ever called on a custom song.
  const deleteSong = useCallback((songId: string) => {
    getRepository().deleteSong(songId);
    getRepository().deleteSongOverride(songId);
    getRepository().deleteSongMetaOverride(songId);
    patch((previousState) => ({
      customSongs: previousState.customSongs.filter((customSong) => customSong.id !== songId),
      // Its edits, design and favorite go with it; undo brings them back with the song.
      songOverrides: withoutKey(previousState.songOverrides, songId),
      songMetaOverrides: withoutKey(previousState.songMetaOverrides, songId),
      favs: withoutKey(previousState.favs, songId),
      // If the deleted song was active, loads the first built-in song with none of its slides showing.
      ...(previousState.songId === songId
        ? { songId: SONGS[0].id, idx: PAST_START_INDEX, mode: "songs" as const, liveEntryId: null, liveLineupId: null }
        : {}),
    }));
  }, [patch]);

  // Shallow-patch overlay on top of any song, custom or built-in.
  const setSongMetaOverride = useCallback((songId: string, metaPatch: Partial<Song>) => {
    getRepository().setSongMetaOverride(songId, { ...songMetaOverrides[songId], ...metaPatch });
    patch((previousState) => ({
      songMetaOverrides: {
        ...previousState.songMetaOverrides,
        [songId]: { ...previousState.songMetaOverrides[songId], ...metaPatch },
      },
    }));
  }, [patch, songMetaOverrides]);

  // Duplicates a song as a new custom "(Reprise)" song.
  const duplicateSongAsReprise = useCallback((songId: string) => {
    const baseSong = allSongs.find((candidate) => candidate.id === songId);
    if (!baseSong) return;
    const sections = songOverrides[songId] ?? baseSong.sections;
    const newSongId = "custom-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const newSong: Song = { ...baseSong, id: newSongId, title: baseSong.title + " (Reprise)", fav: false, when: "Just added", sections };
    getRepository().upsertSong(newSong);
    patch((previousState) => ({ customSongs: [newSong, ...previousState.customSongs] }));
  }, [allSongs, songOverrides, patch]);

  return { addSong, toggleFavorite, deleteSong, setSongMetaOverride, duplicateSongAsReprise };
}
