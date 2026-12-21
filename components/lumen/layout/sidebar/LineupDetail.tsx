"use client";

import { useMemo, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { cx } from "../../cx";
import { InteractiveButton, InteractiveInput } from "../../ui/Interactive";
import { ResizeHandle } from "../ResizeHandle";
import { LineupStatusButtons } from "./LineupStatusButtons";
import { ToolbarDropdown } from "../../ui/ToolbarDropdown";
import { BibleTabIcon, EditIcon, ScreenBlankIcon, SermonsTabIcon } from "../../ui/icons";
import { isLineupHeading, LINEUP_ITEM_TYPES } from "../../song/lineupItems";
import { lineupCountLabel } from "../../lineups/lineupCounts";
import { LineupHeadingRow } from "../../lineups/LineupHeadingRow";
import { draftHasChanges, nudgeTarget } from "../../lineups/lineupEdits";
import { lineupEntryMenu, type LineupMenuActions } from "../../lineups/lineupEntryMenu";
import { ContextMenu, menuPositionOf, type MenuPosition } from "../../sermonWorkspace/ContextMenu";
import { PickedBar } from "../../lineups/PickedBar";
import { useEntrySelection } from "../../lineups/useEntrySelection";
import { normalizeSearchText } from "../../search/songSearch";
import { isSermonSongId } from "../../sermons/sermons";
import { LiveBadge } from "../../ui/LiveBadge";
import { previewPatch, sameTarget } from "../../song/liveView";
import type { Lineup, LineupEntry, LineupItemType } from "../../data";
import type { UseLumen } from "../../useLumen";

const LINEUP_ITEM_ICONS: Record<LineupItemType, (props: { className?: string }) => React.ReactNode> = {
  standby: ScreenBlankIcon,
  scripture: BibleTabIcon,
};

// The icon beside a lineup entry: its item type's, a sermon's, or none for a song.
export function lineupEntryIcon(entry: LineupEntry) {
  return entry.item ? LINEUP_ITEM_ICONS[entry.item.type] ?? ScreenBlankIcon : isSermonSongId(entry.songId) ? SermonsTabIcon : null;
}

// Draws a lineup entry's icon, or nothing for a song.
export function LineupEntryIcon({ entry, className }: { entry: LineupEntry; className?: string }) {
  if (entry.item?.type === "scripture") return <BibleTabIcon className={className} />;
  if (entry.item) return <ScreenBlankIcon className={className} />;
  return isSermonSongId(entry.songId) ? <SermonsTabIcon className={className} /> : null;
}

// Editable view of a lineup's entries (drag-and-drop, remove, add); a song may appear more than once.
export function LineupDetail({
  lumen, lineup, onBack, canBuild,
}: {
  lumen: UseLumen;
  lineup: Lineup;
  onBack: () => void;
  // Whether the lineup builder can open here (not on phones).
  canBuild: boolean;
}) {
  const {
    state, patch, allSongs, songSearchText, sermonSongs, findSong, lineupScope, moveLineupEntries, removeLineupEntries, addSongsToLineup, addLineupItem, updateLineupItem,
    removeSongFromLineup, renameLineup, deleteLineup, askConfirm, adjustLayoutSize, bible, isPresenting, liveTarget, renameLineupHeading,
    duplicateLineupEntries, addLineupHeading, goLive, startPresenting,
  } = lumen;
  const [editingHeadingId, setEditingHeadingId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(lineup.name);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState("");
  // The library songs being dragged in: every picked one when a picked one is dragged.
  const [draggedLibrarySongIds, setDraggedLibrarySongIds] = useState<string[] | null>(null);
  // The rows being dragged: every picked row when a picked one is dragged.
  const [draggedEntryIds, setDraggedEntryIds] = useState<string[] | null>(null);
  const [renamingEntryId, setRenamingEntryId] = useState<string | null>(null);
  const [entryNameDraft, setEntryNameDraft] = useState("");

  const startEntryRename = (entry: LineupEntry) => {
    setEntryNameDraft(entry.item?.type === "standby" ? entry.item.name ?? "" : "");
    setRenamingEntryId(entry.id);
  };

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
  const headingRows = lineup.entries.flatMap((entry, entryIndex) => (isLineupHeading(entry) ? [{ entry, entryIndex }] : []));
  const entryCount = lineupSongs.length + headingRows.length;
  const countLabel = lineupCountLabel(lineup.entries, (songId) => !!findSong(songId));
  // The list in lineup order: songs and items, with the section headings between them.
  const listRows = [...lineupSongs, ...headingRows.map((row) => ({ ...row, song: undefined }))].sort((first, second) => first.entryIndex - second.entryIndex);
  const selection = useEntrySelection(listRows.map((row) => row.entry.id));
  const pickedIds = selection.pickedIds;
  const draftOfThis = state.lineupDraft?.lineup.id === lineup.id ? state.lineupDraft : null;
  const unsavedInBuilder = useMemo(() => draftHasChanges(draftOfThis, state.lineups), [draftOfThis, state.lineups]);

  // Drag props shared by every row: a picked row drags all picked rows, and a drop lands before the row it's on.
  const rowDragProps = (entryId: string) => ({
    onDragStart: () => {
      if (selection.isPicked(entryId) && pickedIds.length > 1) setDraggedEntryIds(pickedIds);
      else setDraggedEntryIds([entryId]);
    },
    onDragOver: (dragEvent: DragEvent) => dragEvent.preventDefault(),
    onDrop: (dropEvent: DragEvent) => {
      dropEvent.stopPropagation();
      if (draggedEntryIds) moveLineupEntries(lineup.id, draggedEntryIds, entryId);
      else if (draggedLibrarySongIds) addSongsToLineup(lineup.id, draggedLibrarySongIds, lineup.entries.findIndex((entry) => entry.id === entryId));
      setDraggedEntryIds(null);
      setDraggedLibrarySongIds(null);
    },
    onDragEnd: () => setDraggedEntryIds(null),
  });

  const [menu, setMenu] = useState<{ entryIds: string[]; position: MenuPosition } | null>(null);
  // Right-clicking a picked row is for every picked row; any other row is picked first.
  const openMenu = (entryId: string) => (mouseEvent: MouseEvent) => {
    mouseEvent.preventDefault();
    const entryIds = selection.isPicked(entryId) ? pickedIds : [entryId];
    if (!selection.isPicked(entryId)) selection.selectOnly(entryId);
    setMenu({ entryIds, position: menuPositionOf(mouseEvent) });
  };
  // Changes one entry: a song or sermon in its editor, a reading in its dialog, a name in place.
  const editCommandOf = (entry: LineupEntry): LineupMenuActions["edit"] => {
    if (isLineupHeading(entry)) return { label: "Rename heading", run: () => setEditingHeadingId(entry.id) };
    if (entry.item?.type === "scripture") return { label: "Edit Bible reading", run: () => patch({ lineupItemDialog: { lineupId: lineup.id, entryId: entry.id } }) };
    if (entry.item) return entry.item.type === "standby" ? { label: "Rename standby", run: () => startEntryRename(entry) } : undefined;
    if (isSermonSongId(entry.songId)) {
      // Phones have no sermon editor.
      return canBuild ? {
        label: "Edit sermon",
        run: () => patch({
          sidebarTab: "sermons", mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false, sidebarDrawerOpen: false,
          openSermonId: entry.songId, sermonSlideIndex: 0, sermonRibbonTab: "home",
        }),
      } : undefined;
    }
    return {
      label: "Edit song",
      run: () => patch((previousState) => ({
        views: { ...previousState.views, lineups: { kind: "song", songId: entry.songId, lineupId: lineup.id, entryId: entry.id } },
        songEditorOpen: true, songEditorMode: "edit", songEditorTab: "lyrics", sidebarDrawerOpen: false,
      })),
    };
  };
  const menuEntries = (entryIds: string[]) => {
    const rows = listRows.filter((row) => entryIds.includes(row.entry.id));
    const first = rows[0];
    if (!first) return [];
    const nudge = (direction: 1 | -1) => {
      const beforeEntryId = nudgeTarget(listRows.map((row) => row.entry.id), entryIds, direction);
      return beforeEntryId === undefined ? undefined : () => moveLineupEntries(lineup.id, entryIds, beforeEntryId);
    };
    const target = first.song && { kind: "song" as const, songId: first.song.id, lineupId: lineup.id, entryId: first.entry.id };
    return lineupEntryMenu(rows.map((row) => row.entry), {
      goLive: target && {
        label: isPresenting ? "Go live" : "Present from here",
        disabled: isPresenting && sameTarget(liveTarget, target),
        run: () => { goLive(target, 0); if (!isPresenting) startPresenting(); },
      },
      edit: editCommandOf(first.entry),
      duplicate: () => duplicateLineupEntries(lineup, entryIds, state.lineupSongLooks[lineup.id] ?? {}),
      moveUp: nudge(-1),
      moveDown: nudge(1),
      addHeadingAbove: () => setEditingHeadingId(addLineupHeading(lineup.id, first.entry.id)),
      remove: () => { removeLineupEntries(lineup.id, entryIds); selection.clear(); },
    });
  };

  const addItem = (type: LineupItemType) => {
    if (type === "standby") addLineupItem(lineup.id, { type: "standby" });
    else patch({ lineupItemDialog: { lineupId: lineup.id, entryId: null } });
  };

  const filteredLibrary = useMemo(() => {
    const library = [...allSongs, ...sermonSongs];
    const query = normalizeSearchText(libraryQuery);
    return query
      ? library.filter((songEntry) => (songSearchText.get(songEntry.id) ?? normalizeSearchText(songEntry.title + " " + songEntry.artist)).includes(query))
      : library;
  }, [allSongs, sermonSongs, songSearchText, libraryQuery]);
  const librarySelection = useEntrySelection(filteredLibrary.map((librarySong) => librarySong.id));
  const pickedLibraryIds = librarySelection.pickedIds;
  // A picked song carries every picked one with it.
  const libraryGroupOf = (songId: string) => (librarySelection.isPicked(songId) && pickedLibraryIds.length > 1 ? pickedLibraryIds : [songId]);
  const addPickedLibrary = () => {
    addSongsToLineup(lineup.id, pickedLibraryIds);
    librarySelection.clear();
  };
  const onLibraryKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    const { key, ctrlKey, metaKey } = keyEvent;
    if (key.toLowerCase() === "a" && (ctrlKey || metaKey)) librarySelection.selectAll();
    else if (key === "Escape" && pickedLibraryIds.length > 0) librarySelection.clear();
    else if (key === "Enter" && pickedLibraryIds.length > 0) addPickedLibrary();
    else return;
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
  };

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
              className="w-full h-6.5 px-1.5 border border-accent bg-panel2 text-[15px] font-semibold text-text outline-none"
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
            {entryCount > 1 && " · drag ⠿ to reorder, Shift or Ctrl+click picks several"}
          </div>
        </div>
        <LineupStatusButtons
          onExport={() => patch({ lineupExportId: lineup.id })}
          onDelete={() => askConfirm({ title: "Delete lineup?", body: lineup.name, danger: true, onConfirm: () => { deleteLineup(lineup.id); onBack(); } })}
        />
      </div>

      {canBuild && (
        <div className="flex-none px-3 pb-2">
          <button
            onClick={() => patch({ lineupBuilderId: lineup.id })}
            title="Open this lineup in the builder: your library beside the running order"
            className="w-full h-8 border border-accent bg-accent-soft text-[12.5px] font-semibold text-text cursor-pointer hover:bg-accent hover:text-white"
          >
            Edit in builder{unsavedInBuilder && " · unsaved changes"}
          </button>
        </div>
      )}

      {/* Standby and Bible readings are added in the builder; phones have no builder, so they keep this menu. */}
      {!canBuild && <div className="flex-none px-3 pb-2.5">
        <ToolbarDropdown label="+ Add item" title="Add a standby screen or scripture" panelClassName="w-56">
          {(close) => LINEUP_ITEM_TYPES.map(({ type, label, description }) => {
            const Icon = LINEUP_ITEM_ICONS[type];
            return (
              <button
                key={type}
                onClick={() => { addItem(type); close(); }}
                className="flex items-start gap-2.5 w-full p-[7px_9px] border-none bg-transparent cursor-pointer text-left hover:bg-panel2"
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
      </div>}

      {pickedIds.length > 1 && (
        <PickedBar
          className="mx-2.5 mb-2"
          count={pickedIds.length}
          hint="drag one to move them"
          actionLabel="Remove"
          danger
          onAction={() => { removeLineupEntries(lineup.id, pickedIds); selection.clear(); }}
          onClear={selection.clear}
        />
      )}

      {/* Dropping anywhere in the list, including the empty state, appends what's dragged. */}
      <div
        onDragOver={(dragEvent) => { if (draggedLibrarySongIds || draggedEntryIds) dragEvent.preventDefault(); }}
        onDrop={() => {
          if (draggedEntryIds) moveLineupEntries(lineup.id, draggedEntryIds, null);
          else if (draggedLibrarySongIds) addSongsToLineup(lineup.id, draggedLibrarySongIds);
          setDraggedEntryIds(null);
          setDraggedLibrarySongIds(null);
        }}
        className="flex-1 min-h-0 overflow-y-auto p-[0_10px_8px]"
      >
      {listRows.length === 0 ? (
        <div
          className={cx(
            "flex flex-col items-center gap-2 text-center p-[24px_18px] text-muted border border-dashed",
            draggedLibrarySongIds ? "border-accent bg-accent-soft" : "border-transparent"
          )}
        >
          <div className="text-[13px] font-semibold text-text">Nothing in this lineup yet</div>
          <div className="text-[12px] leading-normal">{canBuild ? "Drag songs or sermons in from the list below, or use Edit in builder for Bible readings and Standby." : "Drag songs or sermons in from the list below, or use + Add item."}</div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {listRows.map(({ entry, song: lineupSong }) => {
            if (!lineupSong) {
              return (
                <LineupHeadingRow
                  key={entry.id}
                  text={entry.heading ?? ""}
                  editing={editingHeadingId === entry.id}
                  selected={(selection.isPicked(entry.id) && pickedIds.length > 1) || !!menu?.entryIds.includes(entry.id)}
                  onSelect={(clickEvent) => selection.click(entry.id, clickEvent)}
                  onContextMenu={openMenu(entry.id)}
                  onEdit={() => setEditingHeadingId(entry.id)}
                  onRename={(text) => renameLineupHeading(lineup.id, entry.id, text)}
                  onDoneEditing={() => setEditingHeadingId(null)}
                  onRemove={() => removeSongFromLineup(lineup.id, entry.id)}
                  className={cx("mt-1.5", draggedEntryIds?.includes(entry.id) && "opacity-40")}
                  dragProps={rowDragProps(entry.id)}
                />
              );
            }
            const target = { kind: "song" as const, songId: lineupSong.id, lineupId: lineup.id, entryId: entry.id };
            const on = !bible && lineupScope?.lineupId === lineup.id && lineupScope.entryId === entry.id;
            const live = isPresenting && sameTarget(liveTarget, target);
            const isDragging = !!draggedEntryIds?.includes(entry.id);
            const picked = (selection.isPicked(entry.id) && pickedIds.length > 1) || !!menu?.entryIds.includes(entry.id);
            const ItemIcon = lineupEntryIcon(entry);
            const itemTypeLabel = entry.item ? LINEUP_ITEM_TYPES.find((option) => option.type === entry.item?.type)?.label ?? "Standby" : "";
            const isEditableItem = entry.item?.type === "scripture";
            const isStandby = entry.item?.type === "standby";
            const isRenaming = renamingEntryId === entry.id;
            return (
              <div
                key={entry.id}
                draggable={!isRenaming}
                {...rowDragProps(entry.id)}
                // A click previews the entry (putting it on screen makes this lineup the running set); Shift or Ctrl+click only picks.
                onClick={(clickEvent) => {
                  if (selection.click(entry.id, clickEvent)) patch((previousState) => previewPatch(previousState, "lineups", target));
                }}
                onContextMenu={isRenaming ? undefined : openMenu(entry.id)}
                onMouseDown={(mouseEvent) => { if (mouseEvent.shiftKey) mouseEvent.preventDefault(); }}
                title={[lineupSong.title, lineupSong.artist, lineupSong.key && "Key " + lineupSong.key, lineupSong.bpm].filter(Boolean).join(" · ")}
                className={cx(
                  "flex items-center gap-2 p-[8px_10px] cursor-pointer border select-none",
                  on ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]"
                    : picked ? "border-accent bg-accent-soft shadow-none" : "border-border bg-panel2 shadow-none",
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
                      className="flex-1 min-w-0 h-6 px-1.5 border border-accent bg-panel2 text-[13px] font-semibold text-text outline-none"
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
                      startEntryRename(entry);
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
          if (draggedLibrarySongIds) addSongsToLineup(lineup.id, draggedLibrarySongIds);
          setDraggedLibrarySongIds(null);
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
              onChange={(changeEvent) => { setLibraryQuery(changeEvent.target.value); librarySelection.clear(); }}
              placeholder="Search songs, lyrics, sermons"
              className="h-7.5 px-2 border border-border bg-panel2 text-[12px] outline-none"
            />
            {pickedLibraryIds.length > 1 && (
              <PickedBar
                count={pickedLibraryIds.length}
                hint="+ or drag one adds them all"
                actionLabel={"Add " + pickedLibraryIds.length}
                onAction={addPickedLibrary}
                onClear={librarySelection.clear}
              />
            )}
            {/* A click picks a song; Shift or Ctrl+click picks several, Ctrl+A all. */}
            <div
              role="listbox"
              aria-label="Songs and sermons"
              aria-multiselectable
              tabIndex={0}
              onKeyDown={onLibraryKey}
              className="flex flex-col gap-1 overflow-y-auto outline-none"
              style={{ height: state.layoutSizes.lineupLibraryHeight }}
            >
              {filteredLibrary.map((songEntry) => (
                <div
                  key={songEntry.id}
                  role="option"
                  aria-selected={librarySelection.isPicked(songEntry.id)}
                  draggable
                  onDragStart={() => setDraggedLibrarySongIds(libraryGroupOf(songEntry.id))}
                  onDragEnd={() => setDraggedLibrarySongIds(null)}
                  onMouseDown={(mouseEvent) => { if (mouseEvent.shiftKey) mouseEvent.preventDefault(); }}
                  onClick={(clickEvent) => librarySelection.click(songEntry.id, clickEvent)}
                  className={cx(
                    "flex items-center gap-2 p-[7px_8px] border cursor-grab active:cursor-grabbing select-none",
                    librarySelection.isPicked(songEntry.id) ? "border-accent bg-accent-soft" : "border-border bg-panel2"
                  )}
                >
                  {isSermonSongId(songEntry.id) && <SermonsTabIcon className="w-3.5 h-3.5 flex-none text-accent" />}
                  <span className="flex-1 min-w-0 truncate text-[12.5px]">{songEntry.title}</span>
                  <span className="text-[11px] text-muted truncate">{songEntry.artist}</span>
                  <button
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      addSongsToLineup(lineup.id, libraryGroupOf(songEntry.id));
                      librarySelection.clear();
                    }}
                    className="w-6 h-6 -my-1 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent text-[20px] leading-none transition-colors hover:text-text"
                    title={librarySelection.isPicked(songEntry.id) && pickedLibraryIds.length > 1 ? "Add the " + pickedLibraryIds.length + " picked" : "Add to lineup"}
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
      {menu && (
        <ContextMenu position={menu.position} entries={menuEntries(menu.entryIds)} label="Lineup item actions" onClose={() => setMenu(null)} />
      )}
    </div>
  );
}
