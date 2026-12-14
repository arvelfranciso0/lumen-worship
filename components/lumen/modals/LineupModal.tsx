"use client";

import { useEffect, useState } from "react";
import { cx } from "../cx";
import { InteractiveButton, InteractiveInput } from "../ui/Interactive";
import { ResizeHandle } from "../layout/ResizeHandle";
import { UploadIcon } from "../ui/icons";
import type { UseLumen } from "../useLumen";

// Docked side panel for creating/editing a lineup; closes via Cancel or ✕, and Esc while nothing has been changed.
export function LineupModal({ lumen }: { lumen: UseLumen }) {
  const { state, patch, allSongs, createLineup, updateLineup } = lumen;
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  const editingLineup = state.lineups.find((lineup) => lineup.id === state.editingLineupId) || null;

  useEffect(() => {
    if (!state.lineupModalOpen) return;
    const editing = state.lineups.find((lineup) => lineup.id === state.editingLineupId);
    if (editing) {
      setName(editing.name);
      setSelected(Object.fromEntries(editing.entries.map((entry) => [entry.songId, true])));
    } else {
      setName("");
      setSelected({});
    }
    setQuery("");
    setError("");
  }, [state.lineupModalOpen, state.editingLineupId]);

  const close = () => patch({ lineupModalOpen: false, editingLineupId: null });

  if (!state.lineupModalOpen) return null;

  const toggleSong = (songId: string) => setSelected((previous) => ({ ...previous, [songId]: !previous[songId] }));
  const selectedCount = Object.values(selected).filter(Boolean).length;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredSongs = normalizedQuery
    ? allSongs.filter((song) => (song.title + " " + song.artist + " " + song.tags.join(" ")).toLowerCase().includes(normalizedQuery))
    : allSongs;

  const songIds = Object.keys(selected).filter((songId) => selected[songId]);
  const savedSongIds = editingLineup ? editingLineup.entries.map((entry) => entry.songId) : [];
  const changed = name !== (editingLineup?.name ?? "")
    || songIds.length !== new Set(savedSongIds).size || songIds.some((songId) => !savedSongIds.includes(songId));

  const submit = () => {
    if (!name.trim()) { setError("Give this lineup a name."); return; }
    if (editingLineup) updateLineup(editingLineup.id, name.trim(), songIds);
    else createLineup(name.trim(), songIds);
  };

  return (
    <aside
      style={{ width: state.layoutSizes.lineupEditorWidth }}
      className="fixed top-0 right-0 bottom-0 z-110 max-w-full flex"
      onKeyDown={(keyEvent) => {
        if (keyEvent.key !== "Escape" || changed) return;
        keyEvent.stopPropagation();
        close();
      }}
    >
      <ResizeHandle
        axis="horizontal"
        onResizeDelta={(deltaPixels) => lumen.adjustLayoutSize("lineupEditorWidth", -deltaPixels)}
      />
      <div className="flex-1 min-w-0 flex flex-col bg-panel shadow-app overflow-hidden animate-[slideInRight_.18s_ease_both]">
        <div className="flex items-center justify-between p-[18px_20px_14px] border-b border-border">
          <div>
            <div className="text-[16px] font-semibold tracking-[-0.02em]">
              {editingLineup ? "Edit lineup" : "Create lineup"}
            </div>
            <div className="text-[12.5px] text-muted mt-0.75">Name it, then pick the songs that belong in it</div>
          </div>
          <InteractiveButton
            onClick={close}
            className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[15px] hover:text-text"
          >
            ✕
          </InteractiveButton>
        </div>

        <div className="p-[18px_20px] flex flex-col gap-3 flex-1 min-h-0">
          <input
            autoFocus
            data-tour="lineup-name"
            aria-label="Lineup name"
            value={name}
            onChange={(changeEvent) => { setName(changeEvent.target.value); setError(""); }}
            placeholder="Lineup name — e.g. Sunday AM"
            className="flex-none h-9 px-2.5 rounded-2 border border-border bg-panel2 text-text text-[13px] outline-none"
          />

          <InteractiveInput
            data-tour="lineup-search"
            value={query}
            onChange={(changeEvent) => setQuery(changeEvent.target.value)}
            placeholder="Search songs, artists, tags"
            className="flex-none h-8.5 px-2.5 rounded-2 border border-border bg-panel2 text-[13px] outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
          />

          <div className="flex-none flex items-center justify-between">
            <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">
              {selectedCount} of {allSongs.length} songs selected
            </div>
            <InteractiveButton
              data-tour="lineup-upload"
              onClick={() => patch({ songEditorOpen: true, songEditorMode: "create" })}
              title="Upload song"
              aria-label="Upload song"
              className="w-7 h-7 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent transition-colors hover:text-text"
            >
              <UploadIcon className="w-4.5 h-4.5" />
            </InteractiveButton>
          </div>

          <div data-tour="lineup-songs" className="flex-1 min-h-0 flex flex-col gap-1 border border-border rounded-xl bg-panel2 p-1.5 overflow-y-auto">
            {filteredSongs.length === 0 && (
              <div className="p-[20px_10px] text-center text-[12.5px] text-muted">
                No songs match “{query}”.
              </div>
            )}
            {filteredSongs.map((song) => {
              const isSelected = !!selected[song.id];
              return (
                <button
                  key={song.id}
                  onClick={() => toggleSong(song.id)}
                  className={cx(
                    "flex-none flex items-center gap-2.5 w-full p-[8px_9px] rounded-2 border text-text cursor-pointer text-left",
                    isSelected ? "border-accent bg-accent-soft" : "border-transparent bg-transparent"
                  )}
                >
                  <span className={cx(
                    "w-4 h-4 rounded-1 flex-none flex items-center justify-center text-[11px] text-white border",
                    isSelected ? "border-accent bg-accent" : "border-border2 bg-transparent"
                  )}>
                    {isSelected ? "✓" : ""}
                  </span>
                  <span className="flex-1 min-w-0 truncate text-[13px]">
                    {song.title}
                  </span>
                  <span className="text-[12px] text-muted truncate">
                    {song.artist}
                  </span>
                  <span className="font-mono text-[10px] text-faint flex-none">{song.key}</span>
                </button>
              );
            })}
          </div>

          {error && <div className="flex-none text-[12px] text-danger">{error}</div>}
        </div>

        <div className="flex justify-end gap-2.25 p-[14px_20px] border-t border-border bg-panel2">
          <InteractiveButton
            onClick={close}
            className="h-9 px-3.5 rounded-2.25 border border-border bg-panel text-[13px] text-muted cursor-pointer hover:text-text"
          >
            Cancel
          </InteractiveButton>
          <button data-tour="lineup-create" onClick={submit} className="h-9 px-4 rounded-2.25 border-none bg-accent text-white text-[13px] font-semibold cursor-pointer">
            {editingLineup ? "Save changes" : "Create lineup"}
          </button>
        </div>
      </div>
    </aside>
  );
}
