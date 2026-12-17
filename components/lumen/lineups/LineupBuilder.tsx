"use client";

import { useEffect, useRef, useState, type DragEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent } from "react";
import { cx } from "../cx";
import type { Lineup, LineupEntry, Song } from "../data";
import { LineupEntryIcon } from "../layout/sidebar/LineupDetail";
import { LineupStatusButtons } from "../layout/sidebar/LineupStatusButtons";
import { sameTarget } from "../song/liveView";
import { isLineupHeading, LINEUP_ITEM_TYPES, lineupItemSong } from "../song/lineupItems";
import { LiveBadge } from "../ui/LiveBadge";
import type { UseLumen } from "../useLumen";
import { EditorSaveButton, EditorSecondaryButton } from "../workspace/EditorActions";
import { useRegisterUndoTarget } from "../workspace/undoTarget";
import { lineupCountLabel } from "./lineupCounts";
import { copiedEntries, headingEntry, insertEntries, moveEntries, removeEntries, renameHeading, withDate } from "./lineupEdits";
import { LineupHeadingRow } from "./LineupHeadingRow";
import { LineupLibraryPane, type LineupAdder } from "./LineupLibraryPane";
import { useEntrySelection } from "./useEntrySelection";
import { useLineupDraft } from "./useLineupDraft";
import { overlayIsOpen } from "../ui/overlayOpen";

type RowDragProps = Pick<HTMLAttributes<HTMLDivElement>, "onDragStart" | "onDragOver" | "onDrop" | "onDragEnd">;
type Dragged = { kind: "entries"; entryIds: string[] } | { kind: "library"; add: LineupAdder } | null;
// Where a drop lands: before this entry, or at the end.
type DropPoint = { beforeEntryId: string | null } | null;
// A copy just made into an empty lineup, which Undo takes out again while nothing else has changed.
type CopyMade = { sourceName: string; entries: LineupEntry[] | null };

// One row of the running order: its entry, where it sits in lineup.entries, and its song (none for a heading).
type OrderRow = { entry: LineupEntry; entryIndex: number; song: Song | undefined };

const COPY_CHOICES = 6;

// Building a lineup on desktop and tablet: the library on the left, the running order on the right.
// Edits go into a draft (state.lineupDraft) that only Save writes; Discard drops it.
export function LineupBuilder({ lumen, lineup: savedLineup }: { lumen: UseLumen; lineup: Lineup }) {
  const { state, patch, findSong, deleteLineup, askConfirm, isPresenting, liveTarget } = lumen;
  const draft = useLineupDraft(lumen, savedLineup);
  const lineup = draft.lineup;
  const [editingHeadingId, setEditingHeadingId] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Dragged>(null);
  const [dropPoint, setDropPoint] = useState<DropPoint>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [copyMade, setCopyMade] = useState<CopyMade | null>(null);
  const orderListRef = useRef<HTMLDivElement>(null);
  useRegisterUndoTarget({ undo: draft.undo, redo: draft.redo, canUndo: draft.canUndo, canRedo: draft.canRedo });
  // Ctrl+S saves wherever the focus is while the builder is open; a field being typed in commits first.
  const { saveLineupDraft } = lumen;
  const savedId = savedLineup.id;
  useEffect(() => {
    const onKey = (keyEvent: globalThis.KeyboardEvent) => {
      if (!(keyEvent.ctrlKey || keyEvent.metaKey) || keyEvent.altKey || keyEvent.key.toLowerCase() !== "s") return;
      keyEvent.preventDefault();
      if (overlayIsOpen()) return;
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      saveLineupDraft(savedId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveLineupDraft, savedId]);

  // The draft's own items (Bible readings, Standby) aren't saved yet, so they're built from the entry.
  const songOf = (entry: LineupEntry) => (entry.item ? lineupItemSong({ ...entry, item: entry.item }) : findSong(entry.songId));
  // Entries whose song was deleted aren't shown.
  const rows: OrderRow[] = lineup.entries.flatMap((entry, entryIndex): OrderRow[] => {
    if (isLineupHeading(entry)) return [{ entry, entryIndex, song: undefined }];
    const song = songOf(entry);
    return song ? [{ entry, entryIndex, song }] : [];
  });
  const selection = useEntrySelection(rows.map((row) => row.entry.id));
  const pickedRows = rows.filter((row) => selection.isPicked(row.entry.id));
  const positionOf = (entryId: string) => rows.findIndex((row) => row.entry.id === entryId);
  // New things go right after the last picked row, or at the end.
  const insertIndex = pickedRows.length > 0 ? pickedRows[pickedRows.length - 1].entryIndex + 1 : lineup.entries.length;

  // Remembers the copy once it shows, so its Undo is offered only until something else changes.
  if (copyMade && copyMade.entries === null && lineup.entries.length > 0) setCopyMade({ ...copyMade, entries: lineup.entries });
  const canUndoCopy = !!copyMade?.entries && copyMade.entries === lineup.entries;

  // Puts entries into the draft as one change; returns the last one's id.
  const insert = (entries: LineupEntry[], atIndex?: number) => {
    draft.edit((current) => insertEntries(current, entries, atIndex));
    return entries[entries.length - 1]?.id;
  };
  const add = (adder: LineupAdder, atIndex = insertIndex) => {
    const entryId = adder(atIndex);
    if (entryId) selection.selectOnly(entryId);
  };
  const addHeading: LineupAdder = (atIndex) => {
    const entryId = insert([headingEntry("New section")], atIndex);
    if (entryId) setEditingHeadingId(entryId);
    return entryId;
  };
  const otherNames = state.lineups.filter((other) => other.id !== lineup.id).map((other) => other.name);
  const commitName = () => {
    const name = nameDraft?.trim();
    if (name && name !== lineup.name) draft.edit((current) => ({ ...current, name }));
    setNameDraft(null);
  };
  const close = () => patch({ lineupBuilderId: null, viewingLineupId: lineup.id });
  const leave = () => {
    if (!draft.changed) { draft.discard(); close(); return; }
    askConfirm({
      title: "Discard changes to this lineup?",
      body: "You haven't saved " + lineup.name + ". Leaving throws the changes away; press Cancel to keep building, then Save.",
      confirmLabel: "Discard changes",
      danger: true,
      onConfirm: () => { draft.discard(); close(); },
    });
  };
  const discard = () => askConfirm({
    title: "Discard your changes to this lineup?",
    body: "The lineup goes back to how it was last saved.",
    confirmLabel: "Discard changes",
    danger: true,
    onConfirm: () => { draft.discard(); selection.clear(); setCopyMade(null); },
  });

  // Drops what's being dragged at the drop point: picked rows move together, library things are added there.
  const drop = (point: NonNullable<DropPoint>) => {
    if (dragged?.kind === "entries") {
      draft.edit((current) => moveEntries(current, dragged.entryIds, point.beforeEntryId));
    } else if (dragged?.kind === "library") {
      const beforeIndex = point.beforeEntryId ? lineup.entries.findIndex((entry) => entry.id === point.beforeEntryId) : -1;
      add(dragged.add, beforeIndex === -1 ? lineup.entries.length : beforeIndex);
    }
    setDragged(null);
    setDropPoint(null);
  };

  // Removes rows and picks the row that took their place.
  const removeRows = (entryIds: string[]) => {
    const removing = new Set(entryIds);
    const lastPosition = Math.max(...entryIds.map(positionOf));
    const neighbour = rows.slice(lastPosition + 1).find((row) => !removing.has(row.entry.id))
      ?? rows.slice(0, lastPosition).reverse().find((row) => !removing.has(row.entry.id));
    draft.edit((current) => removeEntries(current, entryIds));
    if (entryIds.some(selection.isPicked)) {
      if (neighbour) selection.selectOnly(neighbour.entry.id);
      else selection.clear();
    }
  };

  // Moves the picked rows one place up or down, together.
  const nudgePicked = (direction: 1 | -1) => {
    const ids = pickedRows.map((row) => row.entry.id);
    if (ids.length === 0) return;
    if (direction < 0) {
      const above = rows[positionOf(ids[0]) - 1];
      if (above) draft.edit((current) => moveEntries(current, ids, above.entry.id));
      return;
    }
    const bottom = positionOf(ids[ids.length - 1]);
    if (!rows[bottom + 1]) return;
    const after = rows.slice(bottom + 2).find((row) => !selection.isPicked(row.entry.id));
    draft.edit((current) => moveEntries(current, ids, after?.entry.id ?? null));
  };

  // Up/Down pick a row (Shift adds to the pick), Alt+Up/Down move the picked rows, Delete removes them,
  // Ctrl+A picks every row, Enter renames a heading and Esc drops the pick.
  const onListKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyEvent.target !== keyEvent.currentTarget || rows.length === 0) return;
    const { key, altKey, shiftKey, ctrlKey, metaKey } = keyEvent;
    if ((key === "ArrowDown" || key === "ArrowUp") && altKey) {
      nudgePicked(key === "ArrowDown" ? 1 : -1);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      selection.step(key === "ArrowDown" ? 1 : -1, shiftKey);
    } else if ((key === "Delete" || key === "Backspace") && pickedRows.length > 0) {
      removeRows(pickedRows.map((row) => row.entry.id));
    } else if (key.toLowerCase() === "a" && (ctrlKey || metaKey)) {
      selection.selectAll();
    } else if (key === "Enter" && pickedRows.length === 1 && isLineupHeading(pickedRows[0].entry)) {
      setEditingHeadingId(pickedRows[0].entry.id);
    } else if (key === "Escape" && pickedRows.length > 0) {
      selection.clear();
    } else {
      return;
    }
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
  };

  const rowDragProps = (row: OrderRow): RowDragProps => ({
    onDragStart: () => {
      // Dragging a picked row carries every picked row; any other row goes on its own.
      if (selection.isPicked(row.entry.id)) {
        setDragged({ kind: "entries", entryIds: pickedRows.map((picked) => picked.entry.id) });
      } else {
        selection.selectOnly(row.entry.id);
        setDragged({ kind: "entries", entryIds: [row.entry.id] });
      }
    },
    onDragOver: (dragEvent: DragEvent) => {
      if (!dragged) return;
      dragEvent.preventDefault();
      dragEvent.stopPropagation();
      if (dropPoint?.beforeEntryId !== row.entry.id) setDropPoint({ beforeEntryId: row.entry.id });
    },
    onDrop: (dropEvent: DragEvent) => { dropEvent.preventDefault(); dropEvent.stopPropagation(); drop({ beforeEntryId: row.entry.id }); },
    onDragEnd: () => { setDragged(null); setDropPoint(null); },
  });
  const isDragging = (entryId: string) => dragged?.kind === "entries" && dragged.entryIds.includes(entryId);

  const copySources = state.lineups.filter((other) => other.id !== lineup.id && other.entries.some((entry) => findSong(entry.songId)));
  const copyFrom = (source: Lineup) => {
    const copied = copiedEntries(source, state.lineupSongLooks[source.id] ?? {});
    draft.changeSnapshot((snapshot) => ({
      lineup: { ...snapshot.lineup, entries: [...snapshot.lineup.entries, ...copied.entries] },
      looks: { ...snapshot.looks, ...copied.looks },
    }));
    setCopyMade({ sourceName: source.name, entries: null });
  };
  // Songs, sermons and items are numbered; headings aren't.
  const numbers = new Map<string, number>();
  for (const row of rows) if (!isLineupHeading(row.entry)) numbers.set(row.entry.id, numbers.size + 1);
  const selectionHint = pickedRows.length > 1
    ? pickedRows.length + " rows picked: drag one to move them together, Alt+↑/↓ moves them, Delete removes them."
    : "Click something on the left to add it " + (pickedRows.length ? "after the selected row" : "at the end") + ", or drag it into place. "
      + "Shift+click or Ctrl+click picks several rows; Alt+↑/↓ moves them, Delete removes them.";

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-bg">
      <div className="flex-none flex items-center gap-3 p-[10px_16px] border-b border-border bg-panel">
        <button
          onClick={leave}
          title="Back to the lineup (Esc)"
          className="flex-none h-8 px-3 border border-border bg-panel2 text-[12.5px] text-text cursor-pointer hover:border-accent"
        >
          ← Done
        </button>
        <div className="flex-1 min-w-0">
          <input
            data-tour="lineup-name"
            aria-label="Lineup name"
            value={nameDraft ?? lineup.name}
            onChange={(changeEvent) => setNameDraft(changeEvent.target.value)}
            onBlur={commitName}
            onKeyDown={(keyEvent) => {
              if (keyEvent.key === "Enter") keyEvent.currentTarget.blur();
              if (keyEvent.key === "Escape") { keyEvent.stopPropagation(); setNameDraft(null); keyEvent.currentTarget.blur(); }
            }}
            className="w-full max-w-120 h-8 px-1.5 -ml-1.5 border border-transparent bg-transparent text-[17px] font-semibold tracking-[-0.02em] text-text outline-none hover:border-border focus:border-accent focus:bg-panel2"
          />
          <div className="text-[11.5px] text-faint">
            {lineupCountLabel(lineup.entries, (songId) => rows.some((row) => row.entry.songId === songId))}
            {" · "}
            {draft.changed ? <span className="text-warn">Unsaved changes</span> : "All changes saved"}
          </div>
        </div>
        <label className="flex-none flex items-center gap-2 text-[11.5px] text-muted">
          Service date
          <input
            type="date"
            value={lineup.date ?? ""}
            onChange={(changeEvent) => {
              const date = changeEvent.target.value;
              if (date) draft.edit((current) => withDate(current, date, otherNames));
            }}
            title="The day this lineup is for; songs in it then show as used on that day"
            className="h-8 px-2 border border-border bg-panel2 text-[12.5px] text-text outline-none [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light] focus:border-accent"
          />
        </label>
        <LineupStatusButtons
          onExport={() => patch({ lineupExportId: lineup.id })}
          onDelete={() => askConfirm({
            title: "Delete lineup?", body: lineup.name, danger: true,
            onConfirm: () => { deleteLineup(lineup.id); patch({ lineupBuilderId: null, viewingLineupId: null, lineupDraft: null }); },
          })}
        />
        <div className="flex-none flex items-center gap-2 pl-1">
          {draft.changed && <EditorSecondaryButton onClick={discard} title="Go back to the last saved lineup">Discard</EditorSecondaryButton>}
          <EditorSaveButton onClick={draft.save} saved={!draft.changed} />
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        <LineupLibraryPane
          lumen={lumen}
          lineup={lineup}
          onInsert={insert}
          onAdd={(adder) => add(adder)}
          onDragAdder={(adder) => setDragged(adder ? { kind: "library", add: adder } : null)}
          onAddHeading={addHeading}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex-none flex items-center gap-2 p-[12px_16px_8px]">
            <div className="flex-1 text-[11px] font-semibold tracking-[.06em] uppercase text-faint">Running order</div>
            <button
              onClick={() => add(addHeading)}
              title="Add a section heading after the selected row"
              className="h-7 px-2.5 border border-border bg-panel2 text-[12px] text-text cursor-pointer hover:border-accent"
            >
              + Heading
            </button>
          </div>

          {canUndoCopy && copyMade && (
            <div role="status" className="flex-none flex items-center gap-3 mx-4 mb-2 p-[8px_12px] border border-border bg-panel2 text-[12.5px] text-muted">
              <span className="flex-1 min-w-0 truncate">Copied from {copyMade.sourceName}.</span>
              <button
                onClick={() => { draft.undo(); setCopyMade(null); selection.clear(); }}
                className="flex-none h-7 px-3 border border-border bg-panel text-[12px] text-text cursor-pointer hover:border-accent"
              >
                Undo
              </button>
            </div>
          )}

          <div
            ref={orderListRef}
            tabIndex={0}
            role="listbox"
            aria-label="Running order"
            aria-multiselectable
            onKeyDown={onListKey}
            onDragOver={(dragEvent) => {
              if (!dragged) return;
              dragEvent.preventDefault();
              if (dropPoint?.beforeEntryId !== null) setDropPoint({ beforeEntryId: null });
            }}
            onDragLeave={(dragEvent) => { if (!dragEvent.currentTarget.contains(dragEvent.relatedTarget as Node)) setDropPoint(null); }}
            onDrop={(dropEvent) => { dropEvent.preventDefault(); drop({ beforeEntryId: null }); }}
            onClick={(clickEvent) => { if (clickEvent.target === clickEvent.currentTarget) selection.clear(); }}
            className="flex-1 min-h-0 overflow-y-auto p-[0_16px_24px] outline-none"
          >
            {rows.length === 0 ? (
              <EmptyOrder
                dragging={!!dragged}
                copySources={copySources.slice(0, COPY_CHOICES)}
                onCopy={copyFrom}
                countOf={(source) => lineupCountLabel(source.entries, (songId) => !!findSong(songId))}
              />
            ) : (
              <div className="flex flex-col gap-1">
                {rows.map((row) => {
                  const { entry, song } = row;
                  const dropLine = dropPoint?.beforeEntryId === entry.id && <div className="h-0.5 -my-0.75 bg-accent" />;
                  if (isLineupHeading(entry)) {
                    return (
                      <div key={entry.id} className="flex flex-col">
                        {dropLine}
                        <LineupHeadingRow
                          text={entry.heading}
                          editing={editingHeadingId === entry.id}
                          selected={selection.isPicked(entry.id)}
                          asOption
                          onSelect={(clickEvent) => selection.click(entry.id, clickEvent)}
                          onEdit={() => setEditingHeadingId(entry.id)}
                          onRename={(text) => draft.edit((current) => renameHeading(current, entry.id, text))}
                          onDoneEditing={() => { setEditingHeadingId(null); orderListRef.current?.focus(); }}
                          onRemove={() => removeRows([entry.id])}
                          dragProps={rowDragProps(row)}
                          className={cx("mt-2", isDragging(entry.id) && "opacity-40")}
                        />
                      </div>
                    );
                  }
                  return (
                    <div key={entry.id} className="flex flex-col">
                      {dropLine}
                      <OrderEntryRow
                        number={numbers.get(entry.id) ?? 0}
                        entry={entry}
                        song={song}
                        selected={selection.isPicked(entry.id)}
                        dragging={isDragging(entry.id)}
                        live={isPresenting && !!song && sameTarget(liveTarget, { kind: "song", songId: song.id, lineupId: lineup.id, entryId: entry.id })}
                        onSelect={(clickEvent) => selection.click(entry.id, clickEvent)}
                        onRemove={() => removeRows([entry.id])}
                        dragProps={rowDragProps(row)}
                      />
                    </div>
                  );
                })}
                {dropPoint && dropPoint.beforeEntryId === null && <div className="h-0.5 bg-accent" />}
                <div className="pt-3 text-[11.5px] text-faint">{selectionHint}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderEntryRow({
  number, entry, song, selected, dragging, live, onSelect, onRemove, dragProps,
}: {
  number: number;
  entry: LineupEntry;
  song: Song | undefined;
  selected: boolean;
  dragging: boolean;
  live: boolean;
  onSelect: (clickEvent: MouseEvent) => void;
  onRemove: () => void;
  dragProps: RowDragProps;
}) {
  const itemLabel = entry.item ? LINEUP_ITEM_TYPES.find((option) => option.type === entry.item?.type)?.label ?? "Standby" : "";
  return (
    <div
      {...dragProps}
      draggable
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      onMouseDown={(mouseEvent) => { if (mouseEvent.shiftKey) mouseEvent.preventDefault(); }}
      className={cx(
        "group flex items-center gap-2.5 p-[9px_10px] border cursor-pointer select-none",
        selected ? "border-accent bg-accent-soft" : "border-border bg-panel2 hover:border-border2",
        dragging && "opacity-40"
      )}
    >
      <span className="flex-none cursor-grab active:cursor-grabbing text-faint text-[13px] leading-none">⠿</span>
      <span className="flex-none w-5 text-right font-mono text-[11px] text-faint">{number}</span>
      <LineupEntryIcon entry={entry} className="w-4 h-4 flex-none text-accent" />
      <span className="flex-1 min-w-0 flex items-baseline gap-2">
        <span className="flex-none max-w-[70%] truncate text-[13.5px] font-semibold tracking-[-0.01em]">{song?.title}</span>
        <span className="min-w-0 truncate text-[12px] text-muted">{entry.item ? itemLabel : song?.artist}</span>
      </span>
      {live && <LiveBadge />}
      {song?.key && !entry.item && <span className="flex-none font-mono text-[10.5px] text-faint">{song.key}</span>}
      <button
        onClick={(clickEvent) => { clickEvent.stopPropagation(); onRemove(); }}
        title="Remove from lineup"
        aria-label="Remove from lineup"
        className="flex-none border-none bg-transparent cursor-pointer text-[12px] leading-none p-0.5 text-faint hover:text-danger"
      >
        ✕
      </button>
    </div>
  );
}

// An empty lineup: how to fill it, or start from a copy of another lineup.
function EmptyOrder({
  dragging, copySources, onCopy, countOf,
}: {
  dragging: boolean;
  copySources: Lineup[];
  onCopy: (source: Lineup) => void;
  countOf: (lineup: Lineup) => string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div
        className={cx(
          "flex flex-col items-center gap-1.5 text-center p-[36px_18px] border border-dashed",
          dragging ? "border-accent bg-accent-soft" : "border-border2"
        )}
      >
        <div className="text-[14px] font-semibold text-text">Nothing in this lineup yet</div>
        <div className="text-[12.5px] text-muted leading-normal max-w-90">
          Click songs, sermons or a Bible reading on the left to add them in order, or drag them here.
        </div>
      </div>
      {copySources.length > 0 && (
        <div>
          <div className="mb-2 text-[11px] font-semibold tracking-[.06em] uppercase text-faint">Or start from a copy of</div>
          <div className="flex flex-col gap-1">
            {copySources.map((source) => (
              <button
                key={source.id}
                onClick={() => onCopy(source)}
                className="flex items-center gap-2.5 w-full p-[9px_11px] border border-border bg-panel2 text-left text-text cursor-pointer hover:border-accent"
              >
                <span className="flex-1 min-w-0 truncate text-[13px] font-medium">{source.name}</span>
                <span className="flex-none text-[11.5px] text-muted">{countOf(source)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
