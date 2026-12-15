"use client";

import { useState } from "react";
import { cx } from "../../cx";
import { InteractiveButton, InteractiveInput } from "../../ui/Interactive";
import { ResizeHandle } from "../ResizeHandle";
import { LineupStatusButtons } from "./LineupStatusButtons";
import { ToolbarDropdown } from "../../ui/ToolbarDropdown";
import { BibleTabIcon, EditIcon, ScreenBlankIcon, SermonsTabIcon } from "../../ui/icons";
import { LINEUP_ITEM_TYPES } from "../../song/lineupItems";
import { isSermonSongId } from "../../sermons/sermons";
import { LiveBadge } from "../../ui/LiveBadge";
import { previewPatch, sameTarget } from "../../song/liveView";
import type { Lineup, LineupItemType } from "../../data";
import type { UseLumen } from "../../useLumen";

const LINEUP_ITEM_ICONS: Record<LineupItemType, (props: { className?: string }) => React.ReactNode> = {
  standby: ScreenBlankIcon,
  scripture: BibleTabIcon,
};

// Editable view of a lineup's entries (drag-and-drop, remove, add); a song may appear more than once.
export function LineupDetail({
  lumen, lineup, onBack,
}: {
  lumen: UseLumen;
  lineup: Lineup;
  onBack: () => void;
}) {
  const {
    state, patch, allSongs, sermonSongs, findSong, lineupScope, reorderLineupSongs, addSongToLineup, addLineupItem, updateLineupItem, removeSongFromLineup,
    renameLineup, deleteLineup, askConfirm, adjustLayoutSize, bible, isPresenting, liveTarget,
  } = lumen;
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(lineup.name);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [draggedLibrarySongId, setDraggedLibrarySongId] = useState<string | null>(null);
  const [draggedSongIndex, setDraggedSongIndex] = useState<number | null>(null);
  const [renamingEntryId, setRenamingEntryId] = useState<string | null>(null);
  const [entryNameDraft, setEntryNameDraft] = useState("");

  // Saves a standby item's new name; an empty name falls back to "Standby".
  const commitEntryRename = (entryId: string) => {
    const entry = lineup.entries.find((candidate) => candidate.id === entryId);
    if (entry?.item?.type === "standby") {
      const name = entryNameDraft.trim().slice(0, 60);
      if (name !== (entry.item.name ?? "")) updateLineupItem(lineup.id, entryId, { ...entry.item, name: name || undefined });
    }
    setRenamingEntryId(null);
  };

  // Keeps each entry's index in lineup.entries so reorder/insert positions stay correct if a song is missing.
  const lineupSongs = lineup.entries.flatMap((entry, entryIndex) => {
    const entrySong = findSong(entry.songId);
    return entrySong ? [{ entry, entryIndex, song: entrySong }] : [];
  });
  // Counts only what the list shows, so an entry whose song was deleted isn't counted.
  const itemCount = lineupSongs.filter(({ entry }) => entry.item).length;
  const sermonCount = lineupSongs.filter(({ entry }) => isSermonSongId(entry.songId)).length;
  const songCount = lineupSongs.length - itemCount - sermonCount;
  const entryCount = lineupSongs.length;
  const countLabel = [
    // "0 songs" only shows when the lineup is empty.
    ...(songCount > 0 || entryCount === 0 ? [songCount === 1 ? "1 song" : songCount + " songs"] : []),
    ...(sermonCount > 0 ? [sermonCount === 1 ? "1 sermon" : sermonCount + " sermons"] : []),
    ...(itemCount > 0 ? [itemCount === 1 ? "1 item" : itemCount + " items"] : []),
  ].join(" · ");

  const addItem = (type: LineupItemType) => {
    if (type === "standby") addLineupItem(lineup.id, { type: "standby" });
    else patch({ lineupItemDialog: { lineupId: lineup.id, entryId: null } });
  };

  const library = [...allSongs, ...sermonSongs];
  const filteredLibrary = libraryQuery.trim()
    ? library.filter((songEntry) => (songEntry.title + " " + songEntry.artist).toLowerCase().includes(libraryQuery.trim().toLowerCase()))
    : library;

  const commitRename = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== lineup.name) renameLineup(lineup.id, trimmed);
    setRenaming(false);
  };

  return (
    // Header, song list, and library each scroll independently.
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-none flex items-center gap-2 p-[14px_10px_12px]">
        <button onClick={onBack} className="border-none cursor-pointer text-[16px] text-muted p-0.5 leading-none" title="Back to lineups">
          ←
        </button>
        <div className="flex-1 min-w-0">
          {renaming ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(changeEvent) => setNameDraft(changeEvent.target.value)}
              onBlur={commitRename}
              onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") commitRename(); if (keyEvent.key === "Escape") { keyEvent.stopPropagation(); setNameDraft(lineup.name); setRenaming(false); } }}
              className="w-full h-6.5 px-1.5 rounded-1.5 border border-accent bg-panel2 text-[15px] font-semibold text-text outline-none"
            />
          ) : (
            <button
              onClick={() => { setNameDraft(lineup.name); setRenaming(true); }}
              className="flex items-center gap-1.5 border-none bg-transparent cursor-pointer p-0 text-left"
              title="Rename lineup"
            >
              <span className="text-[15px] font-semibold tracking-[-0.01em] truncate">{lineup.name}</span>
              <span className="text-faint text-[11px]">✎</span>
            </button>
          )}
          <div className="text-[11.5px] text-faint mt-0.5">
            {countLabel}
            {entryCount > 1 && " · drag ⠿ to reorder"}
          </div>
        </div>
        <LineupStatusButtons
          onExport={() => patch({ lineupExportId: lineup.id })}
          onDelete={() => askConfirm({ title: "Delete lineup?", body: lineup.name, danger: true, onConfirm: () => { deleteLineup(lineup.id); onBack(); } })}
        />
      </div>

      <div className="flex-none px-3 pb-2.5">
        <ToolbarDropdown label="+ Add item" title="Add a standby screen or scripture" panelClassName="w-56">
          {(close) => LINEUP_ITEM_TYPES.map(({ type, label, description }) => {
            const Icon = LINEUP_ITEM_ICONS[type];
            return (
              <button
                key={type}
                onClick={() => { addItem(type); close(); }}
                className="flex items-start gap-2.5 w-full p-[7px_9px] rounded-2 border-none bg-transparent cursor-pointer text-left hover:bg-panel2"
              >
                <Icon className="w-4 h-4 flex-none mt-0.5 text-muted" />
                <span className="flex-1 min-w-0">
                  <span className="block text-[12.5px] text-text">{label}</span>
                  <span className="block text-[11px] text-faint mt-0.5">{description}</span>
                </span>
              </button>
            );
          })}
        </ToolbarDropdown>
      </div>

      {/* Dropping anywhere in the list, including the empty state, appends the song. */}
      <div
        onDragOver={(dragEvent) => { if (draggedLibrarySongId) dragEvent.preventDefault(); }}
        onDrop={() => {
          if (draggedLibrarySongId) addSongToLineup(lineup.id, draggedLibrarySongId);
          setDraggedLibrarySongId(null);
        }}
        className="flex-1 min-h-0 overflow-y-auto p-[0_10px_8px]"
      >
      {lineupSongs.length === 0 ? (
        <div
          className={cx(
            "flex flex-col items-center gap-2 text-center p-[24px_18px] text-muted rounded-xl border border-dashed",
            draggedLibrarySongId ? "border-accent bg-accent-soft" : "border-transparent"
          )}
        >
          <div className="text-[13px] font-semibold text-text">Nothing in this lineup yet</div>
          <div className="text-[12px] leading-normal">Drag songs or sermons in from the list below, or use + Add item.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {lineupSongs.map(({ entry, entryIndex, song: lineupSong }) => {
            const target = { kind: "song" as const, songId: lineupSong.id, lineupId: lineup.id, entryId: entry.id };
            const on = !bible && lineupScope?.lineupId === lineup.id && lineupScope.entryId === entry.id;
            const live = isPresenting && sameTarget(liveTarget, target);
            const isDragging = draggedSongIndex === entryIndex;
            const ItemIcon = entry.item
              ? LINEUP_ITEM_ICONS[entry.item.type] ?? ScreenBlankIcon
              : isSermonSongId(entry.songId) ? SermonsTabIcon : null;
            const itemTypeLabel = entry.item ? LINEUP_ITEM_TYPES.find((option) => option.type === entry.item?.type)?.label ?? "Standby" : "";
            const isEditableItem = entry.item?.type === "scripture";
            const isStandby = entry.item?.type === "standby";
            const isRenaming = renamingEntryId === entry.id;
            return (
              <div
                key={entry.id}
                draggable={!isRenaming}
                onDragStart={() => setDraggedSongIndex(entryIndex)}
                onDragOver={(dragEvent) => dragEvent.preventDefault()}
                onDrop={(dropEvent) => {
                  dropEvent.stopPropagation();
                  if (draggedSongIndex !== null) {
                    reorderLineupSongs(lineup.id, draggedSongIndex, entryIndex);
                  } else if (draggedLibrarySongId) {
                    addSongToLineup(lineup.id, draggedLibrarySongId, entryIndex);
                  }
                  setDraggedSongIndex(null);
                  setDraggedLibrarySongId(null);
                }}
                onDragEnd={() => setDraggedSongIndex(null)}
                // A click previews the entry; putting it on screen makes this lineup the running set.
                onClick={() => patch((previousState) => previewPatch(previousState, "lineups", target))}
                title={[lineupSong.title, lineupSong.artist, lineupSong.key && "Key " + lineupSong.key, lineupSong.bpm].filter(Boolean).join(" · ")}
                className={cx(
                  "flex items-center gap-2 p-[8px_10px] rounded-xl cursor-pointer border select-none",
                  on ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]" : "border-border bg-panel2 shadow-none",
                  isDragging && "opacity-40"
                )}
              >
                <span className="flex-none cursor-grab active:cursor-grabbing text-faint text-[13px] leading-none">⠿</span>
                {ItemIcon && <ItemIcon className="w-4 h-4 flex-none text-accent" />}
                <div className="flex-1 min-w-0 flex items-baseline gap-2">
                  {isRenaming ? (
                    <input
                      autoFocus
                      value={entryNameDraft}
                      maxLength={60}
                      placeholder="Standby"
                      aria-label="Standby name"
                      onClick={(clickEvent) => clickEvent.stopPropagation()}
                      onChange={(changeEvent) => setEntryNameDraft(changeEvent.target.value)}
                      onBlur={() => commitEntryRename(entry.id)}
                      onKeyDown={(keyEvent) => {
                        keyEvent.stopPropagation();
                        if (keyEvent.key === "Enter") commitEntryRename(entry.id);
                        if (keyEvent.key === "Escape") setRenamingEntryId(null);
                      }}
                      className="flex-1 min-w-0 h-6 px-1.5 rounded-1.5 border border-accent bg-panel2 text-[13px] font-semibold text-text outline-none"
                    />
                  ) : (
                    <span className="flex-none max-w-[70%] text-[13.5px] font-semibold tracking-[-0.01em] truncate">
                      {lineupSong.title}
                    </span>
                  )}
                  <span className="min-w-0 text-[12px] text-muted truncate">
                    {entry.item ? itemTypeLabel : lineupSong.artist}
                  </span>
                </div>
                {live && <LiveBadge />}
                {isStandby && !isRenaming && (
                  <button
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      setEntryNameDraft(entry.item?.type === "standby" ? entry.item.name ?? "" : "");
                      setRenamingEntryId(entry.id);
                    }}
                    title="Rename standby"
                    aria-label="Rename standby"
                    className="flex-none w-5 h-5 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-faint transition-colors hover:text-text"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                  </button>
                )}
                {isEditableItem && (
                  <button
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      patch({ lineupItemDialog: { lineupId: lineup.id, entryId: entry.id } });
                    }}
                    title={"Edit " + itemTypeLabel.toLowerCase()}
                    aria-label={"Edit " + itemTypeLabel.toLowerCase()}
                    className="flex-none w-5 h-5 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-faint transition-colors hover:text-text"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={(clickEvent) => { clickEvent.stopPropagation(); removeSongFromLineup(lineup.id, entry.id); }}
                  className="flex-none border-none bg-transparent cursor-pointer text-[12px] leading-none p-0.5 text-faint hover:text-danger"
                  title="Remove from lineup"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {libraryOpen ? (
        <ResizeHandle
          axis="vertical"
          onResizeDelta={(deltaPixels) => adjustLayoutSize("lineupLibraryHeight", -deltaPixels)}
        />
      ) : (
        <div className="flex-none h-px bg-border" />
      )}

      <div
        onDragOver={(dragEvent) => dragEvent.preventDefault()}
        onDrop={() => {
          if (draggedLibrarySongId) addSongToLineup(lineup.id, draggedLibrarySongId);
          setDraggedLibrarySongId(null);
        }}
        className="flex-none p-[0_10px_20px] pt-3"
      >
        <div className="flex items-center gap-1">
          <button
            onClick={() => setLibraryOpen((open) => !open)}
            className="flex items-center gap-1.5 flex-1 min-w-0 border-none bg-transparent cursor-pointer p-[6px_2px] text-[11px] font-semibold tracking-[.06em] uppercase text-faint"
          >
            <span className={cx("transition-transform", libraryOpen && "rotate-90")}>▸</span>
            Songs &amp; sermons — drag to add
          </button>
          {/* Creates a new song directly from the lineup library. */}
          <InteractiveButton
            onClick={() => patch({ songEditorOpen: true, songEditorMode: "create", songEditorTab: "templates" })}
            title="Create a new song"
            className="flex-none border-none bg-transparent cursor-pointer p-[6px_2px] text-[11px] font-semibold tracking-[.02em] text-accent hover:text-text"
          >
            + New
          </InteractiveButton>
        </div>
        {libraryOpen && (
          <div className="flex flex-col gap-1.5 mt-1.5">
            <InteractiveInput
              value={libraryQuery}
              onChange={(changeEvent) => setLibraryQuery(changeEvent.target.value)}
              placeholder="Search songs and sermons"
              className="h-7.5 px-2 rounded-2 border border-border bg-panel2 text-[12px] outline-none"
            />
            <div className="flex flex-col gap-1 overflow-y-auto" style={{ height: state.layoutSizes.lineupLibraryHeight }}>
              {filteredLibrary.map((songEntry) => (
                <div
                  key={songEntry.id}
                  draggable
                  onDragStart={() => setDraggedLibrarySongId(songEntry.id)}
                  onDragEnd={() => setDraggedLibrarySongId(null)}
                  className="flex items-center gap-2 p-[7px_8px] rounded-2 border border-border bg-panel2 cursor-grab active:cursor-grabbing"
                >
                  {isSermonSongId(songEntry.id) && <SermonsTabIcon className="w-3.5 h-3.5 flex-none text-accent" />}
                  <span className="flex-1 min-w-0 truncate text-[12.5px]">{songEntry.title}</span>
                  <span className="text-[11px] text-muted truncate">{songEntry.artist}</span>
                  <button
                    onClick={() => addSongToLineup(lineup.id, songEntry.id)}
                    className="w-6 h-6 -my-1 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent text-[20px] leading-none transition-colors hover:text-text"
                    title="Add to lineup"
                  >
                    +
                  </button>
                </div>
              ))}
              {filteredLibrary.length === 0 && (
                <div className="text-[11.5px] text-faint p-[8px_2px]">Nothing matches “{libraryQuery.trim()}”.</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
