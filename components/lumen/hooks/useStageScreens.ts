"use client";

import { useEffect, useMemo, useState } from "react";
import type { Song } from "../data";
import { getElectronStage, type StageWindowInfo } from "../electron-bridges/electronStage";
import type { LumenState, Slide } from "../lumenState";
import { buildStageState, nextEntryTitle } from "../stage/stageSnapshot";

type StageScreensInput = {
  state: LumenState;
  current: Slide | undefined;
  next: Slide | undefined;
  song: Song;
  bible: boolean;
  reference: string;
  findSong: (songId: string) => Song | undefined;
  // False before Present: no song or verse is named; messages and the countdown still show.
  presenting: boolean;
};

// Keeps stage screens' layouts and live content in sync, on this computer and over Wi-Fi; Electron only.
export function useStageScreens({ state, current, next, song, bible, reference, findSong, presenting }: StageScreensInput) {
  const [stageWindows, setStageWindows] = useState<StageWindowInfo[]>([]);

  useEffect(() => {
    const electronStage = getElectronStage();
    if (!electronStage?.onWindowsChanged) return;
    electronStage.getWindows().then(setStageWindows).catch(() => {});
    return electronStage.onWindowsChanged(setStageWindows);
  }, []);
  const hasScreens = state.stageScreens.length > 0;

  useEffect(() => {
    const electronStage = getElectronStage();
    if (!electronStage) return;
    electronStage.setScreens(state.stageScreens).catch(() => {});
  }, [state.stageScreens]);

  const nextSong = presenting && state.mode === "lineups"
    ? nextEntryTitle(state.setEntries, state.liveEntryId, (songId) => findSong(songId)?.title)
    : "";

  const stageState = useMemo(() => buildStageState({
    current, next,
    semitones: bible ? 0 : state.transposeSemitones,
    songTitle: !presenting ? "" : bible ? reference : song.title,
    songKey: bible || !presenting ? "" : song.key,
    nextSong,
    message: state.stageMessage,
    timer: state.stageTimer,
  }), [current, next, bible, presenting, state.transposeSemitones, reference, song.title, song.key, nextSong, state.stageMessage, state.stageTimer]);

  useEffect(() => {
    const electronStage = getElectronStage();
    if (!electronStage || !hasScreens) return;
    electronStage.sendState(stageState);
  }, [stageState, hasScreens]);

  return { stageState, stageWindows };
}
