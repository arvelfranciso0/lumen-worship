"use client";

import { useState } from "react";
import { cx } from "../../cx";
import { ContextMenu, menuPositionOf, type MenuPosition } from "../../sermonWorkspace/ContextMenu";
import { songMenuEntries } from "../SongDetailsControls";
import { InteractiveButton } from "../../ui/Interactive";
import { LiveBadge } from "../../ui/LiveBadge";
import { previewPatch, sameTarget } from "../../song/liveView";
import { NewLineupIcon, UploadIcon } from "../../ui/icons";
import type { UseLumen } from "../../useLumen";

const HEADER_ICON_BUTTON_CLASS =
  "w-7 h-7 flex items-center justify-center border-none bg-transparent p-0 cursor-pointer text-accent transition-colors hover:text-text";

// Song library list with search results and a favorite marker; right-click a song for its commands.
export function SongList({ lumen }: { lumen: UseLumen }) {
  const { patch, list, song, bible, lineupScope, isPresenting, liveTarget } = lumen;
  const [menu, setMenu] = useState<{ songId: string; title: string; position: MenuPosition } | null>(null);

  return (
    <div className="flex-1 overflow-y-auto p-[10px_10px_20px]">
      <div className="flex items-center justify-between p-[8px_6px_6px]">
        <div className="text-[11px] font-semibold tracking-[.06em] uppercase text-faint">
          Library
        </div>
        <div className="flex gap-1">
          <InteractiveButton
            onClick={() => patch({ lineupModalOpen: true, editingLineupId: null })}
            title="New lineup"
            aria-label="New lineup"
            className={HEADER_ICON_BUTTON_CLASS}
          >
            <NewLineupIcon className="w-4.5 h-4.5" />
          </InteractiveButton>
          <InteractiveButton
            data-tour="upload"
            onClick={() => patch({ songEditorOpen: true, songEditorMode: "create", songEditorTab: "templates" })}
            title="Upload song"
            aria-label="Upload song"
            className={HEADER_ICON_BUTTON_CLASS}
          >
            <UploadIcon className="w-4.5 h-4.5" />
          </InteractiveButton>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center p-[40px_18px] text-muted">
          <span className="text-[22px] text-faint">⌕</span>
          <div className="text-[13px] font-semibold text-text">No songs found</div>
          <div className="text-[12px] leading-normal">Try a different search term or filter.</div>
          <InteractiveButton
            onClick={() => patch({ query: "", chip: "All" })}
            className="mt-1 h-7.5 px-3 rounded-2 border border-border bg-panel2 text-[12px] text-muted cursor-pointer hover:text-text hover:bg-raise"
          >
            Clear filters
          </InteractiveButton>
        </div>
      ) : (
      <div className="flex flex-col gap-1.5">
        {list.map((songEntry) => {
          // Marks the song the slides show, and the one on screen; a lineup's copy is marked in the lineup.
          const target = { kind: "song" as const, songId: songEntry.id };
          const on = !bible && !lineupScope && songEntry.id === song.id;
          const live = isPresenting && sameTarget(liveTarget, target);
          return (
            <div
              key={songEntry.id}
              onClick={() => patch((previousState) => previewPatch(previousState, "songs", target))}
              onContextMenu={(mouseEvent) => {
                mouseEvent.preventDefault();
                setMenu({ songId: songEntry.id, title: songEntry.title, position: menuPositionOf(mouseEvent) });
              }}
              title={[songEntry.title, songEntry.artist, songEntry.bpm, songEntry.tags.join(", ")].filter(Boolean).join(" · ")}
              className={cx(
                "p-[8px_10px] rounded-xl cursor-pointer border select-none",
                on
                  ? "border-accent bg-accent-soft shadow-[0_0_0_3px_var(--accent-soft)]"
                  : "border-border bg-panel2 shadow-none"
              )}
            >
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-baseline gap-2">
                  <span className="flex-none max-w-[70%] text-[13.5px] font-semibold tracking-[-0.01em] truncate">
                    {songEntry.title}
                  </span>
                  <span className="min-w-0 text-[12px] text-muted truncate">
                    {songEntry.artist}
                  </span>
                </div>
                {live && <LiveBadge />}
              </div>
            </div>
          );
        })}
      </div>
      )}
      {menu && (
        <ContextMenu
          position={menu.position}
          entries={songMenuEntries(lumen, menu.songId)}
          label={"Actions for " + menu.title}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
