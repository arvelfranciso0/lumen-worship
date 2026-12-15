"use client";

import { useEffect } from "react";
import { cx } from "../cx";
import { DuplicateSongIcon, EditIcon } from "../ui/icons";
import { ToolbarDropdown } from "../ui/ToolbarDropdown";
import { transposeKey } from "../song/transpose";
import { hasChords } from "../song/chords";
import { isLineupItemSongId } from "../song/lineupItems";
import { formatSermonDate, isSermonSongId } from "../sermons/sermons";
import type { UseLumen } from "../useLumen";
import type { MenuEntry } from "../sermonWorkspace/ContextMenu";

const SONG_MENU_ITEM_CLASS =
  "flex items-center gap-2.5 w-full p-[7px_9px] rounded-2 border-none bg-transparent text-left text-[12.5px] text-text cursor-pointer hover:bg-panel2";

const TRANSPOSE_BUTTON_CLASS =
  "w-5 h-5 flex items-center justify-center rounded-1 border border-border bg-panel2 p-0 cursor-pointer text-muted text-[12px] leading-none hover:text-text";

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[12px]">
      <span className="text-faint">{label}</span>
      <span className="min-w-0 text-right text-text">{children}</span>
    </div>
  );
}

// Toolbar "Song details ▾" (or "Passage details ▾") dropdown with the loaded item's details and key transpose.
export function SongDetailsDropdown({ lumen }: { lumen: UseLumen }) {
  const {
    state, patch, bible, song, idx, ref, vlabel, currentTransMeta, shortTransLabel,
    atStartOverflow, atEndOverflow, slideCount, view, isPreview,
  } = lumen;

  // Resets the session-only key transpose whenever the live song changes.
  useEffect(() => { patch({ transposeSemitones: 0 }); }, [song.id, patch]);

  // True when on an actual slide, not a blank boundary position.
  const onDeck = !isPreview && !atStartOverflow && !atEndOverflow;
  const slideCounter = isPreview ? "Not on screen" : slideCount && onDeck ? idx + 1 + " / " + slideCount : "—";
  const passageName = view?.kind === "bible" ? view.book + " " + view.chapter : ref;
  const isLineupItem = isLineupItemSongId(song.id);
  const isSermon = isSermonSongId(song.id);

  return (
    <ToolbarDropdown
      label={bible ? "Passage details" : isLineupItem ? "Item details" : isSermon ? "Sermon details" : "Song details"}
      panelClassName="w-72 p-3.5 gap-2"
    >
      {() => isSermon && !bible ? (
        <>
          <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">{song.title}</div>
          <DetailRow label="Preacher"><span className="block truncate">{song.artist || "—"}</span></DetailRow>
          <DetailRow label="Date">{formatSermonDate(song.when) || "—"}</DetailRow>
          {song.tags[0] && <DetailRow label="Series"><span className="block truncate">{song.tags[0]}</span></DetailRow>}
          <DetailRow label="Slide"><span className="font-mono">{slideCounter}</span></DetailRow>
        </>
      ) : isLineupItem && !bible ? (
        <>
          <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">{song.title}</div>
          <DetailRow label="Type">Lineup item</DetailRow>
          <DetailRow label="Slide"><span className="font-mono">{slideCounter}</span></DetailRow>
          <div className="text-[11.5px] text-faint leading-normal">Edit this item from its ✎ in the lineup.</div>
        </>
      ) : bible ? (
        <>
          <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">{passageName}</div>
          <DetailRow label="Version">{shortTransLabel(state.trans)}</DetailRow>
          <DetailRow label="License">{currentTransMeta?.license || "Not downloaded"}</DetailRow>
          <DetailRow label="Verse"><span className="font-mono">{onDeck ? "v" + vlabel(idx) : "—"}</span></DetailRow>
          <DetailRow label="Slide"><span className="font-mono">{slideCounter}</span></DetailRow>
        </>
      ) : (
        <>
          <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">{song.title}</div>
          <DetailRow label="Artist"><span className="block truncate">{song.artist || "—"}</span></DetailRow>
          <DetailRow label="Key">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <button
                onClick={() => patch((previousState) => ({ transposeSemitones: previousState.transposeSemitones - 1 }))}
                title="Transpose down a semitone"
                className={TRANSPOSE_BUTTON_CLASS}
              >
                −
              </button>
              <span className="w-7 text-center">{transposeKey(song.key, state.transposeSemitones)}</span>
              <button
                onClick={() => patch((previousState) => ({ transposeSemitones: previousState.transposeSemitones + 1 }))}
                title="Transpose up a semitone"
                className={TRANSPOSE_BUTTON_CLASS}
              >
                +
              </button>
            </span>
          </DetailRow>
          <DetailRow label="Chords">
            {hasChords(song.sections.flatMap((section) => section.lineChords ?? [])) ? (
              <button
                onClick={() => patch((previousState) => ({ showChords: !previousState.showChords }))}
                aria-pressed={state.showChords}
                title="Show chords on the slide cards (never on the audience screen)"
                className={cx(
                  "h-5 px-2 rounded-1 border text-[11.5px] cursor-pointer",
                  state.showChords ? "border-accent bg-accent-soft text-accent" : "border-border bg-panel2 text-muted hover:text-text"
                )}
              >
                {state.showChords ? "Shown" : "Hidden"}
              </button>
            ) : (
              <span className="text-faint">None</span>
            )}
          </DetailRow>
          <DetailRow label="Tempo"><span className="font-mono">{song.bpm || "—"}</span></DetailRow>
          {song.ccli && <DetailRow label="CCLI"><span className="font-mono">#{song.ccli}</span></DetailRow>}
          <DetailRow label="Slide"><span className="font-mono">{slideCounter}</span></DetailRow>
        </>
      )}
    </ToolbarDropdown>
  );
}

// Toolbar "Sermon ▾" dropdown: edit or delete the loaded sermon.
function SermonToolbarActions({ lumen }: { lumen: UseLumen }) {
  const { patch, song, deleteSermon, askConfirm } = lumen;
  return (
    <ToolbarDropdown label="Sermon" title={"Actions for " + song.title} panelClassName="w-52">
      {(close) => (
        <>
          <button
            onClick={() => {
              patch((previousState) => ({
                sidebarTab: "sermons", mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false,
                openSermonId: song.id, sermonSlideIndex: lumen.isPreview ? 0 : Math.max(0, previousState.idx),
              }));
              close();
            }}
            className={SONG_MENU_ITEM_CLASS}
          >
            <EditIcon className="w-4 h-4 flex-none text-muted" />Edit sermon
          </button>
          <button
            onClick={() => {
              close();
              askConfirm({
                title: "Delete sermon?", body: song.title + " and any slides imported into it will be deleted.",
                danger: true, onConfirm: () => deleteSermon(song.id),
              });
            }}
            className={cx(SONG_MENU_ITEM_CLASS, "text-danger!")}
          >
            <span className="w-4 flex-none text-center text-[13px] leading-none">✕</span>Delete sermon
          </button>
        </>
      )}
    </ToolbarDropdown>
  );
}

// The Song ▾ commands for any library song, for its right-click menu; Edit and Design open that song in the editor.
export function songMenuEntries(lumen: UseLumen, songId: string): MenuEntry[] {
  const { state, patch, allSongs, duplicateSongAsReprise, toggleFavorite, deleteSong, askConfirm } = lumen;
  const songEntry = allSongs.find((candidate) => candidate.id === songId);
  if (!songEntry) return [];
  // Opens the song in the editor without putting it on screen; the Songs tab holds on to it while the screen moves on.
  const openEditor = (tab: "lyrics" | "design") => patch((previousState) => ({
    views: { ...previousState.views, songs: { kind: "song", songId } }, sidebarTab: "songs",
    songEditorOpen: true, songEditorMode: "edit", songEditorTab: tab,
  }));
  return [
    { label: "Edit song", onSelect: () => openEditor("lyrics") },
    { label: "Design", onSelect: () => openEditor("design") },
    "separator",
    { label: state.favs[songId] ? "Remove from favorites" : "Add to favorites", onSelect: () => toggleFavorite(songId) },
    { label: "Duplicate as reprise", onSelect: () => duplicateSongAsReprise(songId) },
    ...(songId.startsWith("custom-") ? [
      "separator" as const,
      {
        label: "Delete song", danger: true,
        onSelect: () => askConfirm({ title: "Delete song?", body: songEntry.title, danger: true, onConfirm: () => deleteSong(songId) }),
      },
    ] : []),
  ];
}

// Toolbar "Song ▾" dropdown: edit lyrics, favorite, reprise, and delete for the loaded song.
export function SongToolbarActions({ lumen }: { lumen: UseLumen }) {
  const { state, patch, song, duplicateSongAsReprise, toggleFavorite, deleteSong, askConfirm } = lumen;
  const isFavorite = !!state.favs[song.id];
  if (isSermonSongId(song.id)) return <SermonToolbarActions lumen={lumen} />;
  // The tab holds on to the song being edited, so it stays put if the screen moves on.
  const shown = lumen.view ?? lumen.liveTarget;
  const openEditor = (tab: "lyrics" | "design") => patch((previousState) => ({
    views: { ...previousState.views, [previousState.sidebarTab]: shown },
    songEditorOpen: true, songEditorMode: "edit", songEditorTab: tab,
  }));

  return (
    <ToolbarDropdown label="Song" title={"Actions for " + song.title} panelClassName="w-52">
      {(close) => (
        <>
          <button
            onClick={() => { openEditor("lyrics"); close(); }}
            className={SONG_MENU_ITEM_CLASS}
          >
            <EditIcon className="w-4 h-4 flex-none text-muted" />Edit song
          </button>
          <button
            onClick={() => { openEditor("design"); close(); }}
            className={SONG_MENU_ITEM_CLASS}
          >
            <span className="w-4 flex-none text-center text-[13px] leading-none text-muted" aria-hidden="true">Aa</span>Design
          </button>
          <button onClick={() => toggleFavorite(song.id)} className={SONG_MENU_ITEM_CLASS}>
            <span className={cx("w-4 flex-none text-center text-[15px] leading-none", isFavorite ? "text-warn" : "text-muted")}>★</span>
            {isFavorite ? "Remove from favorites" : "Add to favorites"}
          </button>
          <button onClick={() => { duplicateSongAsReprise(song.id); close(); }} className={SONG_MENU_ITEM_CLASS}>
            <DuplicateSongIcon className="w-4 h-4 flex-none text-muted" />Duplicate as reprise
          </button>
          {song.id.startsWith("custom-") && (
            <button
              onClick={() => {
                close();
                askConfirm({ title: "Delete song?", body: song.title, danger: true, onConfirm: () => deleteSong(song.id) });
              }}
              className={cx(SONG_MENU_ITEM_CLASS, "text-danger!")}
            >
              <span className="w-4 flex-none text-center text-[13px] leading-none">✕</span>Delete song
            </button>
          )}
        </>
      )}
    </ToolbarDropdown>
  );
}
