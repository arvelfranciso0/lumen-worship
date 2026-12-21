"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getRepository } from "@/lib/repository";
import type { BibleBook, Lineup, Section, Song } from "../data";
import {
  getElectronRemote, REMOTE_STATUS_OFF, type RemoteCommand, type RemoteQuery, type RemoteStatus,
} from "../electron-bridges/electronRemote";
import type { LumenState, Slide } from "../lumenState";
import {
  buildRemoteBibleBooks, buildRemoteBibleChapter, buildRemoteItemSlides, buildRemoteLineupList, buildRemoteLiveState, buildRemoteSermonList,
  buildRemoteSongList, buildRemoteTranslationList,
} from "../remote/remoteSnapshot";
import type { PatchFn } from "./useUndoRedoHistory";
import { sendLiveVideoCommand } from "./useLiveVideo";
import { goLivePatch } from "../song/liveView";
import { slideHasVideo } from "../presentation/audienceVideos";
import { isSermonSongId } from "../sermons/sermons";

type RemoteControlInput = {
  state: LumenState;
  patch: PatchFn<LumenState>;
  go: (direction: number) => void;
  song: Song;
  slides: Slide[];
  idx: number;
  nxt: Slide | undefined;
  allSongs: Song[];
  songSearchText: Map<string, string>;
  findSong: (songId: string) => Song | undefined;
  bibleBooks: BibleBook[];
  revealStep: number;
  revealTotal: number;
  // False before Present: phones then show that nothing is on screen.
  presenting: boolean;
};

// Runs phone remote commands and keeps connected phones in sync with what's live; Electron only.
export function useRemoteControl(input: RemoteControlInput) {
  const { state, song, slides, idx, nxt, revealStep, revealTotal, presenting } = input;
  const [remoteStatus, setRemoteStatus] = useState<RemoteStatus>(REMOTE_STATUS_OFF);

  // Latest values for the long-lived command and query listeners.
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });

  useEffect(() => {
    const electronRemote = getElectronRemote();
    if (!electronRemote) return;
    const applyStatus = (status: Partial<RemoteStatus>) => setRemoteStatus(withStatusDefaults(status));
    electronRemote.getStatus().then(applyStatus).catch(() => {});
    return electronRemote.onStatusChanged(applyStatus);
  }, []);

  useEffect(() => {
    const electronRemote = getElectronRemote();
    if (!electronRemote) return;
    const unsubscribeCommands = electronRemote.onCommand((remoteCommand) => runRemoteCommand(remoteCommand, latest.current));
    const unsubscribeQueries = electronRemote.onQuery((query) => {
      Promise.resolve(answerRemoteQuery(query, latest.current))
        .then((result) => electronRemote.sendQueryResult(query.requestId, result))
        .catch(() => electronRemote.sendQueryResult(query.requestId, null));
    });
    return () => {
      unsubscribeCommands();
      unsubscribeQueries();
    };
  }, []);

  const bible = state.mode === "bible";
  const liveLineupName = state.lineups.find((lineup) => lineup.id === state.liveLineupId)?.name ?? state.setName;

  const liveState = useMemo(() => buildRemoteLiveState({
    mode: state.mode,
    title: bible ? state.book + " " + state.chapter : song.title,
    subtitle: bible ? state.trans : state.mode === "lineups" ? liveLineupName : song.artist,
    slides, idx, next: nxt, blank: state.blank, black: state.black,
    songId: song.id, liveLineupId: state.liveLineupId, liveEntryId: state.liveEntryId,
    book: state.book, chapter: state.chapter, translation: state.trans, revealStep, revealTotal,
    hasVideo: !bible && slideHasVideo(slides[idx]),
    presenting,
  }), [
    presenting,
    revealStep, revealTotal,
    state.mode, bible, state.book, state.chapter, state.trans, song.title, song.artist, song.id, liveLineupName,
    slides, idx, nxt, state.blank, state.black, state.liveLineupId, state.liveEntryId,
  ]);

  useEffect(() => {
    const electronRemote = getElectronRemote();
    if (!electronRemote || !remoteStatus.running) return;
    electronRemote.sendState(liveState);
  }, [liveState, remoteStatus.running]);

  return { remoteStatus };
}

// Fills in any fields an older background process doesn't send yet, so the UI never reads undefined.
function withStatusDefaults(status: Partial<RemoteStatus>): RemoteStatus {
  return {
    ...REMOTE_STATUS_OFF,
    ...status,
    pairings: status.pairings ?? [],
    inbox: status.inbox ?? [],
    stageScreens: status.stageScreens ?? [],
    control: { ...REMOTE_STATUS_OFF.control, ...status.control },
  };
}

// A song's slides as the laptop has them, edits included.
function sectionsOf(songId: string, current: RemoteControlInput): Section[] | null {
  const found = current.findSong(songId);
  return found ? current.state.songOverrides[songId] ?? found.sections : null;
}

// The phone's picked start slide when the item has it, else the first.
function startSlide(slideIndex: number | undefined, songId: string, current: RemoteControlInput) {
  const count = sectionsOf(songId, current)?.length ?? 0;
  return slideIndex !== undefined && slideIndex < count ? slideIndex : 0;
}

function runRemoteCommand(remoteCommand: RemoteCommand, current: RemoteControlInput) {
  const { patch, go } = current;
  switch (remoteCommand.command) {
    case "next":
      go(1);
      return;
    case "previous":
      go(-1);
      return;
    case "goToSlide":
      if (remoteCommand.args.index < current.slides.length) patch({ idx: remoteCommand.args.index });
      return;
    case "video":
      sendLiveVideoCommand(remoteCommand.args);
      return;
    case "toggleBlank":
      patch((previousState) => ({ blank: !previousState.blank, black: false }));
      return;
    case "toggleBlack":
      patch((previousState) => ({ black: !previousState.black, blank: false }));
      return;
    case "clearScreen":
      patch({ blank: true, black: false });
      return;
    case "showScreen":
      patch({ blank: false, black: false });
      return;
    case "playSong": {
      const { songId } = remoteCommand.args;
      if (!current.allSongs.some((candidate) => candidate.id === songId)) return;
      patch({ mode: "songs", songId, liveEntryId: null, liveLineupId: null, idx: startSlide(remoteCommand.args.slideIndex, songId, current) });
      return;
    }
    case "playSermon": {
      const { sermonId } = remoteCommand.args;
      // Phones only see the sermon on screen, so only it can be played.
      if (sermonId !== current.song.id || !current.state.sermons.some((candidate) => candidate.id === sermonId)) return;
      const slideIndex = startSlide(remoteCommand.args.slideIndex, sermonId, current);
      patch((previousState) => goLivePatch(previousState, { kind: "song", songId: sermonId }, slideIndex));
      return;
    }
    case "playLineupEntry": {
      const lineup: Lineup | undefined = current.state.lineups.find((candidate) => candidate.id === remoteCommand.args.lineupId);
      const entry = lineup?.entries.find((candidate) => candidate.id === remoteCommand.args.entryId);
      if (!lineup || !entry || !current.findSong(entry.songId) || !phoneMaySee(entry.songId, current)) return;
      patch({
        mode: "lineups", songId: entry.songId, liveEntryId: entry.id, liveLineupId: lineup.id,
        idx: startSlide(remoteCommand.args.slideIndex, entry.songId, current),
        activeLineupId: lineup.id, setEntries: lineup.entries, setName: lineup.name, pausedService: null,
      });
      return;
    }
    case "setTranslation": {
      const { code } = remoteCommand.args;
      if (!current.state.downloadedTranslations.some((entry) => entry.code === code)) return;
      patch({ trans: code });
      return;
    }
    case "playVerse": {
      const { book, chapter, verseIndex, translation } = remoteCommand.args;
      if (translation) {
        void playVerseInTranslation(translation, book, chapter, verseIndex, current);
        return;
      }
      const verses = current.bibleBooks
        .find((candidate) => candidate.name === book)?.chapters
        .find((candidate) => candidate.number === chapter)?.verses;
      if (!verses || verseIndex >= verses.length) return;
      patch({ mode: "bible", book, chapter, idx: verseIndex });
      return;
    }
  }
}

// Phones see no sermon but the one on screen, in lineups too.
function phoneMaySee(songId: string, current: RemoteControlInput): boolean {
  return !isSermonSongId(songId) || songId === current.song.id;
}

// The last other Bible version a phone browsed, read from disk once.
let otherTranslationBooks: { code: string; books: Promise<BibleBook[] | null> } | null = null;

// Books of an installed Bible version: the one on screen when it's loaded, otherwise read from disk.
async function booksOfTranslation(code: string, current: RemoteControlInput): Promise<BibleBook[] | null> {
  if (code === current.state.trans && current.bibleBooks.length > 0) return current.bibleBooks;
  if (!current.state.downloadedTranslations.some((entry) => entry.code === code)) return null;
  if (otherTranslationBooks?.code !== code) {
    const books = getRepository().getBibleTranslationData(code).then((data) => data?.books ?? null).catch(() => null);
    otherTranslationBooks = { code, books };
  }
  return otherTranslationBooks.books;
}

// Switches to a Bible version and one of its verses together, so the book name always matches the version.
async function playVerseInTranslation(translation: string, book: string, chapter: number, verseIndex: number, current: RemoteControlInput) {
  const books = await booksOfTranslation(translation, current);
  const verses = books?.find((candidate) => candidate.name === book)?.chapters.find((candidate) => candidate.number === chapter)?.verses;
  if (!verses || verseIndex >= verses.length) return;
  current.patch({ mode: "bible", trans: translation, book, chapter, idx: verseIndex });
}

// A Bible version other than the one on screen, browsed from a paused phone.
function otherTranslation(code: string | undefined, current: RemoteControlInput) {
  return code && code !== current.state.trans ? code : null;
}

function answerRemoteQuery(query: RemoteQuery, current: RemoteControlInput): unknown {
  switch (query.kind) {
    case "songs":
      return buildRemoteSongList(current.allSongs, current.songSearchText);
    case "sermons":
      return buildRemoteSermonList(current.state.sermons.filter((sermon) => sermon.id === current.song.id));
    case "lineups":
      return buildRemoteLineupList(current.state.lineups, current.findSong, (songId) => phoneMaySee(songId, current));
    case "songSlides": {
      // Library songs only; sermons and lineup items are read through their own tabs.
      const { songId } = query.params;
      if (!current.allSongs.some((candidate) => candidate.id === songId)) return null;
      return buildRemoteItemSlides(sectionsOf(songId, current) ?? []);
    }
    case "lineupEntrySlides": {
      const lineup = current.state.lineups.find((candidate) => candidate.id === query.params.lineupId);
      const entry = lineup?.entries.find((candidate) => candidate.id === query.params.entryId);
      const sections = entry && phoneMaySee(entry.songId, current) ? sectionsOf(entry.songId, current) : null;
      return sections ? buildRemoteItemSlides(sections) : null;
    }
    case "bibleBooks": {
      const browsed = otherTranslation(query.params.translation, current);
      if (browsed) {
        return booksOfTranslation(browsed, current).then((books) => ({
          translation: browsed, loading: false, books: buildRemoteBibleBooks(books ?? []),
        }));
      }
      const installed = current.state.downloadedTranslations.some((entry) => entry.code === current.state.trans);
      // The new translation is still loading right after a switch.
      const loading = installed && current.bibleBooks.length === 0;
      return { translation: current.state.trans, loading, books: buildRemoteBibleBooks(current.bibleBooks) };
    }
    case "bibleTranslations":
      return { current: current.state.trans, translations: buildRemoteTranslationList(current.state.downloadedTranslations) };
    case "bibleChapter": {
      const browsed = otherTranslation(query.params.translation, current);
      if (browsed) {
        return booksOfTranslation(browsed, current)
          .then((books) => buildRemoteBibleChapter(books ?? [], query.params.book, query.params.chapter));
      }
      return buildRemoteBibleChapter(current.bibleBooks, query.params.book, query.params.chapter);
    }
    default:
      return null;
  }
}
